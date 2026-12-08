(() => {
  const root = document.documentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.querySelector('#interference-field');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const desktopWidth = matchMedia('(min-width: 901px)');
  const coarsePointer = matchMedia('(pointer: coarse)');
  let width = 0;
  let height = 0;
  let paths = [];
  let strands = [];
  let frame = 0;
  let last = 0;
  let phase = 0;
  let visible = true;
  let ink;
  let accent;
  const pointer = { x: 0, y: 0, previousX: 0, previousY: 0, active: false, strength: 1 };
  // Wide screens with a mouse get the ring field; phones, tablets and narrow windows get the band.
  let mode = 'ring';
  let bandThreads = 0;
  let bandPoints = 0;
  let bandTime = 0;
  let threads = [];
  let waveY = new Float64Array(0);
  // A mode change morphs the old shape into the new one; see the transition section below.
  let morph = null;
  const STRANDS = 46;
  const HOVER = .3;

  function canDraw() {
    return visible && width > 0 && height > 0;
  }
  // A transition runs to its end even if the canvas scrolls out of view meanwhile.
  function canAnimate() { return (visible || !!morph) && width > 0 && height > 0 && !reducedMotion.matches; }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }
  function settle() {
    pointer.active = false;
    for (const strand of [...strands, ...threads]) {
      for (const key of ['dx', 'dy', 'vx', 'vy']) strand[key]?.fill(0);
      strand.moving = false;
    }
    stop();
  }
  function resetForce() {
    endMorph();
    settle();
  }
  function palette() {
    const css = getComputedStyle(root);
    ink = css.getPropertyValue('--field-line').trim();
    accent = css.getPropertyValue('--field-accent').trim();
    paint();
  }
  function paint(dt = 0) {
    if (morph) drawMorph();
    else if (mode === 'band') drawBand(dt); else draw(dt);
  }
  function makeBand() {
    bandThreads = Math.max(9, Math.min(17, Math.round(height / 13)));
    bandPoints = Math.max(48, Math.min(128, Math.round(width / 5)));
    // Each thread is a string of vertical springs; only `dy` and `vy` are used.
    threads = Array.from({ length: bandThreads }, () => ({
      dy: new Float64Array(bandPoints + 1), vy: new Float64Array(bandPoints + 1), moving: false,
    }));
    waveY = new Float64Array(bandPoints + 1);
  }
  // The band: horizontal threads lifted by two coherent point sources just below it, so
  // the hyperbolic fringes of two-source interference drift through them as the sources
  // breathe. A picture of interference, not a solver.
  function bandWave() {
    const t = bandTime;
    const half = width * (.16 + .04 * Math.sin(t * .045));
    const centre = width * (.5 + .05 * Math.sin(t * .028));
    return {
      k: Math.PI * 2 / Math.max(36, Math.min(width, 560) * .13),
      wt: .45 * t,
      gap: height / (bandThreads + 1.5), // extra room below: the deepest threads swing furthest
      s1: centre - half, s2: centre + half, sy: height * 1.2,
    };
  }
  function threadY(wave, line, x) {
    const baseY = wave.gap * (line + 1);
    const dy = baseY - wave.sy, dy2 = dy * dy;
    // Threads nearer the sources swing further.
    const amplitude = wave.gap * (.26 + .28 * (line + 1) / bandThreads);
    const r1 = Math.sqrt((x - wave.s1) * (x - wave.s1) + dy2);
    const r2 = Math.sqrt((x - wave.s2) * (x - wave.s2) + dy2);
    return baseY + amplitude * (Math.sin(wave.k * r1 - wave.wt) + Math.sin(wave.k * r2 - wave.wt));
  }
  function drawBand(dt = 0) {
    if (!canDraw()) return;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = .85;
    const wave = bandWave();
    const spacing = width / bandPoints;
    const count = bandPoints + 1;
    // A soft contact about three thread gaps in radius, so a touch carries to its neighbours.
    const radius = Math.max(30, Math.min(52, height * .22));
    const contactLeft = Math.min(pointer.x, pointer.previousX) - radius;
    const contactRight = Math.max(pointer.x, pointer.previousX) + radius;
    const contactTop = Math.min(pointer.y, pointer.previousY) - radius;
    const contactBottom = Math.max(pointer.y, pointer.previousY) + radius;
    const sweepX = pointer.x - pointer.previousX;
    const sweepY = pointer.y - pointer.previousY;
    const sweepSquared = sweepX * sweepX + sweepY * sweepY;
    const speedScale = dt ? Math.min(1 / dt, 600 / (Math.sqrt(sweepSquared) || 1)) : 0;
    const first = Math.max(0, Math.floor(contactLeft / spacing));
    const lastPoint = Math.min(count - 1, Math.ceil(contactRight / spacing));
    for (let line = 0; line < bandThreads; line++) {
      const thread = threads[line];
      const { dy, vy } = thread;
      for (let i = 0; i < count; i++) waveY[i] = threadY(wave, line, i * spacing);
      // Reject whole threads whose swing cannot reach the contact.
      const baseY = wave.gap * (line + 1);
      const touched = pointer.active && first <= lastPoint &&
        baseY + wave.gap * 1.2 + 12 >= contactTop && baseY - wave.gap * 1.2 - 12 <= contactBottom;
      // The same damped springs as the rings, pinned at both ends; sleeping threads cost nothing.
      const steps = dt && (touched || thread.moving) ? Math.ceil(dt * 120) : 0;
      const h = steps ? dt / steps : 0;
      for (let step = 0; step < steps; step++) {
        for (let i = 0; i < count; i++) {
          const prev = i ? dy[i - 1] : 0, next = i < count - 1 ? dy[i + 1] : 0;
          let ay = -55 * dy[i] + 450 * (prev + next - 2 * dy[i]) - 10 * vy[i];
          if (touched && i >= first && i <= lastPoint) {
            const px = i * spacing, py = waveY[i] + dy[i];
            if (py >= contactTop && py <= contactBottom) {
              const along = sweepSquared ? Math.max(0, Math.min(1,
                ((px - pointer.previousX) * sweepX + (py - pointer.previousY) * sweepY) / sweepSquared)) : 1;
              const rx = px - pointer.previousX - along * sweepX;
              const ry = py - pointer.previousY - along * sweepY;
              const distanceSquared = rx * rx + ry * ry;
              if (distanceSquared < radius * radius) {
                // Smooth at the rim and with a soft sign at the centre, so threads part
                // around the contact in gentle bends rather than kinks. A hover only brushes.
                const contact = 1 - distanceSquared / (radius * radius);
                const side = ry / Math.sqrt(ry * ry + radius * radius * .09);
                ay += pointer.strength * (side * 85 * radius + sweepY * speedScale * 4) * contact * contact;
              }
            }
          }
          vy[i] += ay * h;
        }
        for (let i = 0; i < count; i++) dy[i] += vy[i] * h;
      }
      if (steps) {
        thread.moving = false;
        for (let i = 0; i < count; i++) {
          if (Math.abs(dy[i]) > .001 || Math.abs(vy[i]) > .01) {
            thread.moving = true;
            break;
          }
        }
        if (!thread.moving) { dy.fill(0); vy.fill(0); }
      }
      const isAccent = line >= bandThreads - 3;
      ctx.strokeStyle = isAccent ? accent : ink;
      ctx.globalAlpha = isAccent ? .8 : .72;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const y = waveY[i] + dy[i];
        if (i === 0) ctx.moveTo(0, y); else ctx.lineTo(i * spacing, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function makePaths() {
    const scale = Math.min(width, height) * .40;
    // Cache the base geometry and harmonics; animate the threads, not the frame.
    paths = Array.from({ length: STRANDS }, (_, line) => {
      const u = line / 45;
      const rotation = -.45 + u * .35;
      return Array.from({ length: 210 }, (_, point) => {
        const t = point / 210 * Math.PI * 2;
        const radius = .64 + u * .35;
        const x = Math.sin(t) * radius + .16 * Math.sin(t * 3 + u * 3);
        const y = Math.cos(t) * radius * .88 + .2 * Math.sin(t * 2 + u * 4);
        return [
          width * .5 + (x * Math.cos(rotation) - y * Math.sin(rotation)) * scale,
          height * .51 + (x * Math.sin(rotation) + y * Math.cos(rotation)) * scale,
          Math.sin(t * 3 + u * 3), Math.cos(t * 3 + u * 3),
          Math.sin(t * 2 + u * 4), Math.cos(t * 2 + u * 4),
        ];
      });
    });
    strands = paths.map(path => {
      // Leftmost and rightmost points: where a transition cuts the loop open.
      let left = 0, right = 0;
      path.forEach(([x], i) => {
        if (x < path[left][0]) left = i;
        if (x > path[right][0]) right = i;
      });
      return {
        ...Object.fromEntries(['x', 'y', 'dx', 'dy', 'vx', 'vy'].map(key => [key, new Float64Array(210)])),
        moving: false, left, right,
      };
    });
  }
  function placeStrand(line, scale, xSin, xCos, ySin, yCos) {
    const rotation = -.45 + line / 45 * .35;
    const cos = Math.cos(rotation), sin = Math.sin(rotation);
    const { x, y } = strands[line];
    paths[line].forEach(([baseX, baseY, sx, cx, sy, cy], point) => {
      const waveX = .16 * (sx * xCos + cx * xSin) * scale;
      const waveY = .2 * (sy * yCos + cy * ySin) * scale;
      x[point] = baseX + waveX * cos - waveY * sin;
      y[point] = baseY + waveX * sin + waveY * cos;
    });
  }
  function drift() {
    return [Math.min(width, height) * .40, Math.sin(phase), Math.cos(phase) - 1,
      Math.sin(-phase * .8), Math.cos(-phase * .8) - 1];
  }
  function draw(dt = 0) {
    if (!canDraw()) return;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = .85;
    const radius = Math.min(width, height) * .065;
    const radiusSquared = radius * radius;
    const contactLeft = Math.min(pointer.x, pointer.previousX) - radius;
    const contactRight = Math.max(pointer.x, pointer.previousX) + radius;
    const contactTop = Math.min(pointer.y, pointer.previousY) - radius;
    const contactBottom = Math.max(pointer.y, pointer.previousY) + radius;
    const ambient = drift();
    const sweepX = pointer.x - pointer.previousX;
    const sweepY = pointer.y - pointer.previousY;
    const sweepSquared = sweepX * sweepX + sweepY * sweepY;
    const speedScale = dt ? Math.min(1 / dt, 900 / (Math.sqrt(sweepSquared) || 1)) : 0;
    paths.forEach((path, line) => {
      const strand = strands[line];
      const { x, y, dx, dy, vx, vy } = strand;
      const count = path.length;
      placeStrand(line, ...ambient);
      // Damped springs hold the drifting shape; tension carries a touch along a strand.
      // Substeps keep the integration stable even when a frame arrives late.
      // Ambient drift never stops; sleeping springs need no integration until touched.
      const steps = pointer.active || strand.moving ? Math.ceil(dt * 120) : 0;
      const h = steps ? dt / steps : 0;
      for (let step = 0; step < steps; step++) {
        for (let i = 0; i < count; i++) {
          const prev = (i + count - 1) % count, next = (i + 1) % count;
          let ax = -55 * dx[i] + 450 * (dx[prev] + dx[next] - 2 * dx[i]) - 10 * vx[i];
          let ay = -55 * dy[i] + 450 * (dy[prev] + dy[next] - 2 * dy[i]) - 10 * vy[i];
          if (pointer.active) {
            const px = x[i] + dx[i], py = y[i] + dy[i];
            // Reject distant vertices before projection or square roots.
            if (px >= contactLeft && px <= contactRight && py >= contactTop && py <= contactBottom) {
              // Sweep the contact along the mouse's path so quick strokes cannot skip threads.
              const along = sweepSquared ? Math.max(0, Math.min(1,
                ((px - pointer.previousX) * sweepX + (py - pointer.previousY) * sweepY) / sweepSquared)) : 1;
              const rx = px - pointer.previousX - along * sweepX;
              const ry = py - pointer.previousY - along * sweepY;
              const distanceSquared = rx * rx + ry * ry;
              if (distanceSquared < radiusSquared) {
                const distance = Math.sqrt(distanceSquared);
                const tx = x[next] - x[prev], ty = y[next] - y[prev];
                const length = Math.hypot(tx, ty) || 1;
                const nx = -ty / length, ny = tx / length;
                const normalSpeed = (sweepX * nx + sweepY * ny) * speedScale;
                const side = Math.sign(rx * nx + ry * ny) || Math.sign(normalSpeed) || 1;
                const contact = 1 - distance / radius;
                // Push across the thread, not radially through an image-like lens.
                const force = side * 180 * radius * contact * contact + normalSpeed * 12 * contact;
                ax += nx * force;
                ay += ny * force;
              }
            }
          }
          vx[i] += ax * h;
          vy[i] += ay * h;
        }
        for (let i = 0; i < count; i++) { dx[i] += vx[i] * h; dy[i] += vy[i] * h; }
      }
      if (steps) {
        strand.moving = false;
        for (let i = 0; i < count; i++) {
          if (Math.abs(dx[i]) > .001 || Math.abs(dy[i]) > .001 || Math.abs(vx[i]) > .01 || Math.abs(vy[i]) > .01) {
            strand.moving = true;
            break;
          }
        }
        if (!strand.moving) { dx.fill(0); dy.fill(0); vx.fill(0); vy.fill(0); }
      }
      ctx.strokeStyle = line > 36 ? accent : ink;
      ctx.globalAlpha = line > 36 ? .8 : .72;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const px = x[i] + dx[i], py = y[i] + dy[i];
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    });
  }

  // Transition between ring and band. Either shape is written as 46 closed loops of
  // 2 × LOOP points: a ring strand cut at its leftmost and rightmost points, or a band
  // thread traced out and back. Strands share band threads (46 onto 9–17); the extras
  // fade. The canvas moves and resizes at the breakpoint, so loops interpolate in page
  // space on a fixed overlay, staggered from the inner strand outward: the rings travel
  // and stretch open into threads, or the threads gather back into rings where the
  // square now sits. Crossing back mid-way starts from the shape on screen.
  const LOOP = 128;
  const STAGGER = .45;
  const SPAN = .95;
  let overlay = null;
  let overlayContext = null;
  let place = null; // the canvas's page position at the last frame
  function locate() {
    const box = canvas.getBoundingClientRect();
    place = { left: box.left + scrollX, top: box.top + scrollY };
    return box;
  }
  function threadOf(strand) { return Math.min(bandThreads - 1, Math.floor(strand * bandThreads / STRANDS)); }
  function blankShape() {
    return Array.from({ length: STRANDS }, () => ({ points: new Float64Array(LOOP * 4), ink: 0, accent: 0, band: 0 }));
  }
  // The live shape in page coordinates, given the canvas's page offset.
  function fillShape(shape, left, top) {
    if (mode === 'ring') {
      const ambient = drift();
      shape.forEach((loop, line) => {
        placeStrand(line, ...ambient);
        const { x, y, dx, dy, left: first, right } = strands[line];
        const n = x.length;
        const forward = (right - first + n) % n;
        let o = 0;
        for (const [start, span] of [[first, forward], [right, n - forward]]) {
          for (let s = 0; s < LOOP; s++) {
            const f = start + s / (LOOP - 1) * span, i = Math.floor(f) % n, j = (i + 1) % n, a = f % 1;
            loop.points[o++] = left + (x[i] + dx[i]) * (1 - a) + (x[j] + dx[j]) * a;
            loop.points[o++] = top + (y[i] + dy[i]) * (1 - a) + (y[j] + dy[j]) * a;
          }
        }
        loop.ink = line > 36 ? 0 : .72;
        loop.accent = line > 36 ? .8 : 0;
        loop.band = 0;
      });
      return shape;
    }
    const wave = bandWave();
    shape.forEach((loop, strand) => {
      const line = threadOf(strand);
      for (let s = 0; s < LOOP; s++) {
        const x = s / (LOOP - 1) * width, back = (LOOP * 2 - 1 - s) * 2;
        loop.points[s * 2] = loop.points[back] = left + x;
        loop.points[s * 2 + 1] = loop.points[back + 1] = top + threadY(wave, line, x);
      }
      // One strand per thread stays visible; the others fade onto it.
      const keep = !strand || threadOf(strand - 1) !== line;
      const isAccent = line >= bandThreads - 3;
      loop.ink = keep && !isAccent ? .72 : 0;
      loop.accent = keep && isAccent ? .8 : 0;
      loop.band = 1;
    });
    return shape;
  }
  function blend() {
    const { from, to, now } = morph;
    locate();
    fillShape(to, place.left, place.top);
    now.forEach((loop, strand) => {
      let e = Math.max(0, Math.min(1, (morph.time - strand / (STRANDS - 1) * STAGGER) / SPAN));
      e = e < .5 ? 4 * e * e * e : 1 - (2 - 2 * e) ** 3 / 2;
      const a = from[strand], b = to[strand], out = loop.points;
      for (let i = 0; i < out.length; i++) out[i] = a.points[i] * (1 - e) + b.points[i] * e;
      for (const key of ['ink', 'accent', 'band']) loop[key] = a[key] * (1 - e) + b[key] * e;
    });
  }
  function rgb(color) {
    ctx.fillStyle = color;
    const value = ctx.fillStyle;
    return value[0] === '#' ? [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)).join(',') :
      value.slice(value.indexOf('(') + 1, value.lastIndexOf(')')).split(',').slice(0, 3).join(',');
  }
  function drawMorph() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    blend();
    if (!overlay) {
      overlay = document.createElement('canvas');
      overlay.className = 'field-transition';
      overlay.setAttribute('aria-hidden', 'true');
      overlayContext = overlay.getContext('2d');
      document.body.append(overlay);
    }
    const viewWidth = root.clientWidth, viewHeight = root.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, mode === 'band' ? 1.5 : 2);
    if (overlay.width !== Math.round(viewWidth * dpr) || overlay.height !== Math.round(viewHeight * dpr)) {
      overlay.width = Math.round(viewWidth * dpr);
      overlay.height = Math.round(viewHeight * dpr);
    }
    const c = overlayContext;
    // Page to viewport, read every frame so scrolling mid-transition stays aligned.
    c.setTransform(dpr, 0, 0, dpr, -scrollX * dpr, -scrollY * dpr);
    c.clearRect(scrollX, scrollY, viewWidth, viewHeight);
    c.lineWidth = .85;
    const tones = [[rgb(ink), 'ink'], [rgb(accent), 'accent']];
    for (const loop of morph.now) {
      const { points } = loop;
      // The band's CSS edge fade, applied along each loop's own ends, so a thread arrives
      // faded and a ring's cut ends stay hidden until they meet.
      const x0 = points[0], y0 = points[1], x1 = points[LOOP * 2 - 2], y1 = points[LOOP * 2 - 1];
      const fade = Math.hypot(x1 - x0, y1 - y0) > 1 && loop.band > .01;
      for (const [color, key] of tones) {
        if (loop[key] < .01) continue;
        if (fade) {
          const gradient = c.createLinearGradient(x0, y0, x1, y1);
          gradient.addColorStop(0, `rgba(${color},${1 - loop.band})`);
          gradient.addColorStop(.12, `rgb(${color})`);
          gradient.addColorStop(.88, `rgb(${color})`);
          gradient.addColorStop(1, `rgba(${color},${1 - loop.band})`);
          c.strokeStyle = gradient;
        } else c.strokeStyle = `rgb(${color})`;
        // Out and back are drawn apart: as a loop flattens into a thread its return arc
        // fades, since two antialiased strokes on one line would read darker than the band.
        for (const [from, to, alpha] of [[0, LOOP, 1], [LOOP - 1, LOOP * 2 + 1, 1 - loop.band]]) {
          if (alpha * loop[key] < .01) continue;
          c.beginPath();
          for (let p = from; p < to; p++) {
            const i = p % (LOOP * 2) * 2;
            if (p === from) c.moveTo(points[i], points[i + 1]); else c.lineTo(points[i], points[i + 1]);
          }
          c.globalAlpha = alpha * loop[key];
          c.stroke();
        }
      }
    }
    c.globalAlpha = 1;
  }
  function endMorph() {
    morph = null;
    overlay?.remove();
    overlay = overlayContext = null;
  }

  function resize() {
    const next = desktopWidth.matches && !coarsePointer.matches ? 'ring' : 'band';
    // The shape as last drawn, in page coordinates: mid-transition, the blend on screen.
    const from = next !== mode && !reducedMotion.matches && place && width && (paths.length || threads.length) ?
      morph ? morph.now.map(loop => ({ ...loop, points: loop.points.slice() })) :
        fillShape(blankShape(), place.left, place.top) : null;
    const wasVisible = visible;
    const running = next === mode ? morph : null;
    mode = next;
    settle();
    const box = locate();
    width = box.width;
    height = box.height;
    if (!width || !height) {
      endMorph();
      width = height = 0;
      paths = [];
      strands = [];
      threads = [];
      // Release the backing surface when the artwork is hidden.
      canvas.width = canvas.height = 0;
      return;
    }
    // Phones have dense screens and small batteries: a thin band needs less resolution.
    const dpr = Math.min(devicePixelRatio || 1, mode === 'band' ? 1.5 : 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === 'ring') {
      makePaths();
      threads = [];
    } else {
      paths = [];
      strands = [];
      makeBand();
    }
    // Not on first load or under reduced motion, nor when both places are out of view.
    const inView = box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
    if (from && (wasVisible || inView)) morph = { from, to: blankShape(), now: blankShape(), time: 0 };
    else if (running) morph = running;
    else endMorph();
    paint();
    wake();
  }
  function animate(time) {
    frame = 0;
    if (!canAnimate()) return;
    // The band's ambient motion is slow: 30 frames a second is enough until it is touched.
    const busy = morph || pointer.active || threads.some(thread => thread.moving);
    if (mode === 'band' && !busy && last && time - last < 30) {
      frame = requestAnimationFrame(animate);
      return;
    }
    const elapsed = last ? time - last : 16.7;
    const dt = Math.min(elapsed, 50) / 1000;
    last = time;
    if (mode === 'band') bandTime += Math.min(elapsed, 100) / 1000;
    else phase = (phase + elapsed * .00016) % (Math.PI * 10);
    if (morph) {
      morph.time += dt;
      if (morph.time > STAGGER + SPAN) endMorph();
    } else locate(); // remember where the shape is, should the next frame cross the breakpoint
    paint(dt);
    pointer.previousX = pointer.x;
    pointer.previousY = pointer.y;
    frame = requestAnimationFrame(animate);
  }
  function wake() {
    if (!frame && canAnimate()) frame = requestAnimationFrame(animate);
  }
  function touch(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    if (!pointer.active) {
      pointer.previousX = pointer.x;
      pointer.previousY = pointer.y;
    }
    pointer.active = true;
    wake();
  }
  // In the band a press or a finger parts the threads; a hovering mouse only brushes them.
  canvas.addEventListener('pointerdown', (event) => {
    if (mode !== 'band' || !canAnimate()) return;
    pointer.strength = 1;
    touch(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!canAnimate()) return;
    if (mode === 'band') {
      pointer.strength = event.buttons || event.pointerType === 'touch' ? 1 : HOVER;
      touch(event);
      return;
    }
    if (event.pointerType === 'touch') return;
    touch(event);
  });
  function release() { pointer.active = false; wake(); }
  canvas.addEventListener('pointerup', (event) => {
    if (mode !== 'band') return;
    if (event.pointerType === 'mouse') pointer.strength = HOVER; else release();
  });
  canvas.addEventListener('pointerleave', release);
  canvas.addEventListener('pointercancel', release);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible && !morph) resetForce();
    else { paint(); wake(); }
  }).observe(canvas);
  document.addEventListener('visibilitychange', release);
  addEventListener('blur', release);
  addEventListener('focus', wake);
  addEventListener('pagehide', resetForce);
  addEventListener('pageshow', () => { resetForce(); paint(); wake(); });
  document.addEventListener('themechange', palette);
  reducedMotion.addEventListener('change', () => { resetForce(); paint(); wake(); });
  desktopWidth.addEventListener('change', resize);
  coarsePointer.addEventListener('change', resize);
  palette();
  resize();
})();
