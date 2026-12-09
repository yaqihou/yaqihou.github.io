(() => {
  const root = document.documentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.querySelector('#interference-field');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const desktopWidth = matchMedia('(min-width: 901px)');
  const coarsePointer = matchMedia('(pointer: coarse)');
  // Home page features, each switchable on its own. Switched off, a feature adds no class,
  // listener or per-frame work; its code stays for later.
  const FEATURES = {
    scrollHero: false, // scrolling re-lays out the hero: ring to band, text as threads ("Scroll" below)
    nameDock: true, // scrolling docks the name into the header wordmark ("Name dock" below)
  };
  // On the home page the hero can re-lay out as the visitor scrolls; see "Scroll" below.
  const hero = canvas.closest('.home-hero');
  const art = canvas.parentElement;
  const heading = hero?.querySelector('.hero-copy h1');
  const moving = ['.hero-intro', '.hero-links', '.hero-resources'].map(selector => hero?.querySelector(selector));
  const scroll = { on: false, progress: -1, velocity: 0, range: 1, focused: false, shift: { x: 0, y: 0 }, lower: 0, ring: null, band: null };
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
  // Where the ring's square and the band's box sit in the canvas. On the desktop home page
  // one canvas covers both; elsewhere each fills the canvas.
  let ring = { x: 0, y: 0, size: 0 };
  let band = { x: 0, y: 0, width: 0, height: 0 };
  let dirty = null; // the region the last frame drew, so a large canvas clears only that
  // A mode change morphs the old shape into the new one; see the transition section below.
  let morph = null;
  const STRANDS = 46;
  const HOVER = .3;
  const ease = e => e < .5 ? 4 * e * e * e : 1 - (2 - 2 * e) ** 3 / 2;
  const clamp = value => Math.max(0, Math.min(1, value));
  const soft = e => (1 - Math.cos(Math.PI * e)) / 2; // gentler than `ease`: peak speed 1.6× the mean

  function canDraw() {
    return visible && width > 0 && height > 0;
  }
  // A transition runs to its end even if the canvas scrolls out of view meanwhile.
  // The name dock (below) also keeps the loop awake until it settles, even off-screen.
  function canAnimate() { return (visible || !!morph || dockPending()) && width > 0 && height > 0 && !reducedMotion.matches; }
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
    if (morph) return drawMorph();
    if (mode === 'band') return drawBand(dt);
    // Text threads can be anywhere in the hero: clear all of it while they show, and once after.
    const a = textAt(), threading = a > 0 && a < 1;
    if (threading || text.drawn) dirty = null;
    text.drawn = threading;
    const p = progress();
    if (p <= 0) draw(dt); else if (p >= 1) drawBand(dt); else drawScroll(dt);
    drawText();
  }
  function wipe(box) {
    const d = dirty || { x: 0, y: 0, w: width, h: height };
    const x = Math.min(d.x, box.x), y = Math.min(d.y, box.y);
    ctx.clearRect(x, y, Math.max(d.x + d.w, box.x + box.w) - x, Math.max(d.y + d.h, box.y + box.h) - y);
    dirty = box;
  }
  function whole() { return { x: 0, y: 0, w: width, h: height }; }
  function makeBand() {
    bandThreads = Math.max(9, Math.min(17, Math.round(band.height / 13)));
    bandPoints = Math.max(48, Math.min(128, Math.round(band.width / 5)));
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
    const half = band.width * (.16 + .04 * Math.sin(t * .045));
    const centre = band.width * (.5 + .05 * Math.sin(t * .028));
    return {
      k: Math.PI * 2 / Math.max(36, Math.min(band.width, 560) * .13),
      wt: .45 * t,
      gap: band.height / (bandThreads + 1.5), // extra room below: the deepest threads swing furthest
      s1: centre - half, s2: centre + half, sy: band.height * 1.2,
    };
  }
  function threadY(wave, line, x) {
    const baseY = wave.gap * (line + 1);
    const dy = baseY - wave.sy, dy2 = dy * dy;
    // Threads nearer the sources swing further.
    const amplitude = wave.gap * (.26 + .28 * (line + 1) / bandThreads);
    const r1 = Math.sqrt((x - wave.s1) * (x - wave.s1) + dy2);
    const r2 = Math.sqrt((x - wave.s2) * (x - wave.s2) + dy2);
    return band.y + baseY + amplitude * (Math.sin(wave.k * r1 - wave.wt) + Math.sin(wave.k * r2 - wave.wt));
  }
  // With `stroke` false the threads only move; the scroll blend draws them.
  function drawBand(dt = 0, stroke = true) {
    if (!canDraw()) return;
    const area = scroll.on ? { x: 0, y: band.y - 24, w: width, h: band.height + 48 } : whole();
    if (stroke) {
      wipe(area);
      ctx.lineWidth = .85;
    }
    const wave = bandWave();
    const spacing = band.width / bandPoints;
    const count = bandPoints + 1;
    // A soft contact about three thread gaps in radius, so a touch carries to its neighbours.
    const radius = Math.max(30, Math.min(52, band.height * .22));
    const contactLeft = Math.min(pointer.x, pointer.previousX) - radius;
    const contactRight = Math.max(pointer.x, pointer.previousX) + radius;
    const contactTop = Math.min(pointer.y, pointer.previousY) - radius;
    const contactBottom = Math.max(pointer.y, pointer.previousY) + radius;
    const sweepX = pointer.x - pointer.previousX;
    const sweepY = pointer.y - pointer.previousY;
    const sweepSquared = sweepX * sweepX + sweepY * sweepY;
    const speedScale = dt ? Math.min(1 / dt, 600 / (Math.sqrt(sweepSquared) || 1)) : 0;
    const first = Math.max(0, Math.floor((contactLeft - band.x) / spacing));
    const lastPoint = Math.min(count - 1, Math.ceil((contactRight - band.x) / spacing));
    for (let line = 0; line < bandThreads; line++) {
      const thread = threads[line];
      const { dy, vy } = thread;
      for (let i = 0; i < count; i++) waveY[i] = threadY(wave, line, i * spacing);
      // Reject whole threads whose swing cannot reach the contact.
      const baseY = band.y + wave.gap * (line + 1);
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
            const px = band.x + i * spacing, py = waveY[i] + dy[i];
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
      if (!stroke) continue;
      const isAccent = line >= bandThreads - 3;
      ctx.strokeStyle = isAccent ? accent : ink;
      ctx.globalAlpha = isAccent ? .8 : .72;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const y = waveY[i] + dy[i];
        if (i === 0) ctx.moveTo(band.x, y); else ctx.lineTo(band.x + i * spacing, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // The separator fades out at its ends, as the phone band does through its CSS mask.
    if (stroke && scroll.on) {
      const fade = ctx.createLinearGradient(band.x, 0, band.x + band.width, 0);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(.12, '#000');
      fade.addColorStop(.88, '#000');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = fade;
      ctx.fillRect(area.x, area.y, area.w, area.h);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  function makePaths() {
    const scale = ring.size * .40;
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
          ring.x + ring.size * .5 + (x * Math.cos(rotation) - y * Math.sin(rotation)) * scale,
          ring.y + ring.size * .51 + (x * Math.sin(rotation) + y * Math.cos(rotation)) * scale,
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
    return [ring.size * .40, Math.sin(phase), Math.cos(phase) - 1,
      Math.sin(-phase * .8), Math.cos(-phase * .8) - 1];
  }
  // With `stroke` false the strands only move; the scroll blend draws them.
  function draw(dt = 0, stroke = true) {
    if (!canDraw()) return;
    if (stroke) {
      wipe(scroll.on ? { x: ring.x - 48, y: ring.y - 48, w: ring.size + 96, h: ring.size + 96 } : whole());
      ctx.lineWidth = .85;
    }
    const radius = ring.size * .065;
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
      if (!stroke) return;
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

  // Shapes in common. Either shape is written as 46 closed loops of 2 × LOOP points: a
  // ring strand cut at its leftmost and rightmost points, or a band thread traced out and
  // back. Strands share band threads (46 onto 9–17); the extras fade. Loops interpolate
  // point by point, staggered from the inner strand outward, so the rings stretch open
  // into threads or gather back into rings. Both the desktop scroll and the breakpoint
  // transition below are built on this.
  const LOOP = 128;
  function threadOf(strand) { return Math.min(bandThreads - 1, Math.floor(strand * bandThreads / STRANDS)); }
  function blankShape() {
    return Array.from({ length: STRANDS }, () => ({ points: new Float64Array(LOOP * 4), ink: 0, accent: 0, band: 0 }));
  }
  // One pure shape, offset by (left, top); `placed` skips re-placing strands drawn this frame.
  function fillShape(shape, kind, left, top, placed) {
    if (kind === 'ring') {
      if (!placed) {
        const ambient = drift();
        strands.forEach((_, line) => placeStrand(line, ...ambient));
      }
      shape.forEach((loop, line) => {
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
    const spacing = band.width / bandPoints;
    shape.forEach((loop, strand) => {
      const line = threadOf(strand);
      const { dy } = threads[line];
      for (let s = 0; s < LOOP; s++) {
        const x = s / (LOOP - 1) * band.width, back = (LOOP * 2 - 1 - s) * 2;
        const f = Math.min(bandPoints, x / spacing), i = Math.min(bandPoints - 1, Math.floor(f)), a = f - i;
        loop.points[s * 2] = loop.points[back] = left + band.x + x;
        loop.points[s * 2 + 1] = loop.points[back + 1] =
          top + threadY(wave, line, x) + dy[i] * (1 - a) + dy[i + 1] * a;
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
  // Interpolate shape a into b; `weights(strand)` gives the horizontal and vertical progress.
  function mix(out, a, b, weights) {
    out.forEach((loop, strand) => {
      const [ex, ey] = weights(strand), from = a[strand], to = b[strand], p = loop.points;
      for (let i = 0; i < p.length; i += 2) {
        p[i] = from.points[i] * (1 - ex) + to.points[i] * ex;
        p[i + 1] = from.points[i + 1] * (1 - ey) + to.points[i + 1] * ey;
      }
      const e = (ex + ey) / 2;
      for (const key of ['ink', 'accent', 'band']) loop[key] = from[key] * (1 - e) + to[key] * e;
    });
    return out;
  }
  function rgb(color) {
    ctx.fillStyle = color;
    const value = ctx.fillStyle;
    return value[0] === '#' ? [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)).join(',') :
      value.slice(value.indexOf('(') + 1, value.lastIndexOf(')')).split(',').slice(0, 3).join(',');
  }
  function strokeLoops(c, loops) {
    c.lineWidth = .85;
    const tones = [[rgb(ink), 'ink'], [rgb(accent), 'accent']];
    for (const loop of loops) {
      const { points } = loop;
      // The band's edge fade, applied along each loop's own ends, so a thread arrives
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

  // Scroll. On wide screens with a mouse, the home page's hero re-lays out as the visitor
  // scrolls through about its own height. Two movements share one progress value, in a
  // fixed order, so they never meet. The shape (B): the ring falls and flattens into a short
  // strip below the text row (progress 0–0.38), clearing the right column; the strip opens
  // rightwards (0.3–0.9), then leftwards under the text's old place (0.74–1) into a
  // full-width band. The text (A, 0.4–0.8): the intro, links and resources travel into the
  // right column as threads (see "Text as threads"). At the end the name, the moved text
  // and the band sit as one group, centred in the hero. Both layouts are measured once
  // (load, resize, font load), so nothing reflows. Progress follows the scroll position
  // through a critically damped spring, so a fling plays every stage in order and a
  // reversal retraces the same path.
  const A_START = .4, A_END = .8;
  const FOLLOW = 14; // spring rate, 1/s: within 2% of the scroll position in about 0.4 s
  const GAP = 48; // between the text row and the band, at the end
  let scrollShape = null;
  let parts = null;
  const named = [heading, hero?.querySelector('.hero-role')].filter(Boolean);
  function progress() { return scroll.on ? clamp(scroll.progress) : 0; }
  function textAt() { return scroll.on ? clamp((progress() - A_START) / (A_END - A_START)) : 0; }
  // A strand's fall, then the opening of its right part, then of its left part.
  function stages(strand, p) {
    const order = strand / (STRANDS - 1); // inner strands lead
    return [
      soft(clamp((p - order * .12) / .26)),
      soft(clamp((p - .3 - order * .15) / .45)),
      soft(clamp((p - .74 - order * .06) / .2)),
    ];
  }
  // The shape the current mode and scroll position show, without a breakpoint transition.
  function current(shape, left, top, placed) {
    if (mode === 'band') return fillShape(shape, 'band', left, top);
    const p = progress();
    if (p <= 0) return fillShape(shape, 'ring', left, top, placed);
    if (p >= 1) return fillShape(shape, 'band', left, top);
    parts ||= [blankShape(), blankShape()];
    const [from, to] = parts;
    fillShape(from, 'ring', left, top, placed);
    fillShape(to, 'band', left, top);
    // Points bound for the left of the ring's square wait for the last stage; a 160px
    // seam keeps each loop smooth where the two stages meet.
    const seam = left + ring.x + 40;
    shape.forEach((loop, strand) => {
      const [fall, right, later] = stages(strand, p);
      const a = from[strand].points, b = to[strand].points, out = loop.points;
      for (let i = 0; i < out.length; i += 2) {
        const open = right + (later - right) * clamp((seam - b[i]) / 160);
        out[i] = a[i] + (b[i] - a[i]) * open;
        out[i + 1] = a[i + 1] + (b[i + 1] - a[i + 1]) * fall;
      }
      // Once fallen, strands sharing a thread lie on one line: show one of them.
      for (const key of ['ink', 'accent', 'band']) loop[key] = from[strand][key] + (to[strand][key] - from[strand][key]) * fall;
    });
    return shape;
  }
  function drawScroll(dt) {
    if (!canDraw()) return;
    // Springs keep moving under both shapes, so a touch carries through the blend.
    draw(dt, false);
    drawBand(dt, false);
    scrollShape ||= blankShape();
    current(scrollShape, 0, 0, true);
    wipe(whole());
    strokeLoops(ctx, scrollShape);
  }
  function measure() {
    const on = FEATURES.scrollHero && !!hero && !!heading && moving.every(Boolean) && mode === 'ring' && !reducedMotion.matches;
    hero?.classList.toggle('field-scroll', on);
    scroll.on = on;
    scroll.progress = -1;
    scroll.velocity = 0;
    text.shown = null;
    text.pieces = [];
    if (!on) {
      applyText();
      measureDock();
      return;
    }
    // Offsets ignore transforms, so these read the same at any scroll position; the text's
    // line boxes do not, so its transforms come off while it is measured.
    for (const block of [...moving, ...named]) block.style.transform = '';
    hero.style.setProperty('--field-reserve', '0px');
    const [intro, , resources] = moving;
    const style = getComputedStyle(hero);
    const contentTop = parseFloat(style.paddingTop) || 0;
    const contentHeight = hero.clientHeight - contentTop - (parseFloat(style.paddingBottom) || 0);
    const heroLeft = Math.round(hero.getBoundingClientRect().left);
    // The end: the name with the moved text beside it, the band below, centred as a group.
    const nameTop = heading.offsetTop, role = named.at(-1);
    const row = Math.max(role.offsetTop + role.offsetHeight - nameTop,
      resources.offsetTop + resources.offsetHeight - intro.offsetTop);
    const bandHeight = Math.round(Math.max(100, Math.min(130, root.clientWidth * .08)));
    const group = row + GAP + bandHeight;
    hero.style.setProperty('--field-reserve', `${Math.max(0, Math.ceil(group - contentHeight))}px`);
    const groupTop = Math.round(contentTop + Math.max(0, contentHeight - group) / 2);
    const bandTop = groupTop + row + GAP;
    const top = Math.min(art.offsetTop, groupTop) - 24;
    const bottom = Math.max(art.offsetTop + art.offsetHeight, bandTop + bandHeight) + 24;
    const box = { x: -heroLeft, y: top, width: root.clientWidth, height: bottom - top };
    for (const key of ['x', 'y', 'width', 'height']) hero.style.setProperty(`--field-${key}`, `${box[key]}px`);
    scroll.ring = { x: art.offsetLeft + heroLeft, y: art.offsetTop - top, size: art.offsetWidth };
    scroll.band = { x: 0, y: bandTop - top, width: box.width, height: bandHeight };
    scroll.shift = { x: art.offsetLeft - intro.offsetLeft, y: groupTop - intro.offsetTop };
    scroll.lower = groupTop - nameTop;
    scroll.range = Math.max(600, hero.offsetHeight * 1.05);
    measureText();
    measureDock();
  }
  // Where progress is heading: the scroll position, except that while a moved link has
  // focus the text stays readable, at the nearer end of its movement.
  function goal() {
    const raw = clamp(scrollY / scroll.range);
    const a = (raw - A_START) / (A_END - A_START);
    if (scroll.focused && a > 0 && a < 1) return a < .5 ? A_START : A_END;
    return raw;
  }
  // Step progress toward the goal: exact for a critically damped spring, so any frame
  // time is stable. Snaps on load and while nobody can see it. True if anything moved.
  function follow(dt) {
    if (!scroll.on) return false;
    const target = goal();
    const e = scroll.progress - target, v = scroll.velocity;
    if (scroll.progress < 0 || !visible || (Math.abs(e) < 2e-4 && Math.abs(v) < 2e-3)) {
      if (!e && !v) return false;
      scroll.progress = target;
      scroll.velocity = 0;
    } else {
      const c = v + FOLLOW * e, decay = Math.exp(-FOLLOW * dt);
      scroll.progress = target + (e + c * dt) * decay;
      scroll.velocity = (v - FOLLOW * c * dt) * decay;
    }
    applyText();
    return true;
  }

  // Name dock. As the name scrolls up under the sticky header, "Yaqi Hou." folds into the
  // header's "yh." wordmark: the letters other than Y and H fade and shrink into their
  // neighbours, closing the gaps; Y, H and the period then glide on a gentle arc (Y first)
  // to the wordmark's glyphs, shrinking from the heading's size to the wordmark's and
  // cross-fading from capitals to lowercase, and hand off to the real wordmark. Scrolling
  // up lifts them back out. Dock progress runs from 0 at the top of the page to 1 as the
  // name's bottom edge passes under the header, but over at least DOCK_MIN of scrolling
  // (small screens reach the header sooner), through the same spring as the scroll
  // progress. The copies lead the real heading where needed: they never start above the
  // header's bottom edge, so they always rise from open space. The moving letters are fixed-position copies (aria-hidden, transparent to
  // the pointer); the real heading only turns transparent meanwhile, and the wordmark
  // stays a link throughout. On the home page the wordmark is faint while the name is
  // in view, since the name is the logo there. All glyph boxes are measured with the
  // layout; the frame loop only writes transforms and opacities.
  const wordmark = hero ? document.querySelector('.site-header .wordmark') : null;
  const LOGO_FAINT = .25; // the wordmark's opacity while the name is in view
  const DOCK_MIN = () => Math.max(150, Math.min(180, innerHeight * .25)); // px of scrolling, at least
  const dock = { on: false, value: -1, velocity: 0, length: 1, letters: [], layer: null, shown: null, arrive: null, restoring: 0 };
  // Each character of an element: text, box (viewport), whether it is in an accent span.
  function glyphs(element) {
    const out = [], range = document.createRange();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      for (let i = 0; i < node.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        out.push({ ch: node.data[i], rect: range.getBoundingClientRect(), accent: !!node.parentElement.closest('span') && node.parentElement !== element });
      }
    }
    return out;
  }
  function typeface(element) {
    const css = getComputedStyle(element);
    return { size: parseFloat(css.fontSize), font: `${css.fontWeight} ${css.fontSize}/1 ${css.fontFamily}`, spacing: css.letterSpacing };
  }
  function undock() {
    dock.on = false;
    dock.layer?.remove();
    dock.layer = null;
    dock.letters = [];
    dock.shown = null;
    if (heading) heading.style.opacity = '';
    if (wordmark) wordmark.style.opacity = '';
  }
  function measureDock() {
    // The dock is an extra: should it ever fail, the name simply stays put and the
    // artwork still draws.
    try { buildDock(); } catch (error) {
      undock();
      dock.arrive = null;
      console.error(error);
    }
  }
  function buildDock() {
    // A new layout (resize, breakpoint, fonts) continues from the current progress.
    const was = dock.on ? { value: dock.value, velocity: dock.velocity } : null;
    undock();
    if (!FEATURES.nameDock || !heading || !wordmark || reducedMotion.matches) {
      dock.arrive = null;
      return;
    }
    const name = glyphs(heading), logo = glyphs(wordmark);
    // Match the wordmark's characters, in order, to the name's (case aside).
    let at = 0;
    const kept = logo.map(target => {
      while (at < name.length && name[at].ch.toLowerCase() !== target.ch.toLowerCase()) at++;
      return at < name.length ? { index: at++, target } : null;
    });
    const headerBottom = wordmark.closest('.site-header')?.getBoundingClientRect().bottom ?? 0;
    const nameBottom = Math.max(...name.map(glyph => glyph.rect.bottom));
    dock.length = Math.max(nameBottom + scrollY - headerBottom, DOCK_MIN());
    dock.top = headerBottom;
    if (kept.includes(null)) return;
    const big = typeface(heading), small = typeface(wordmark);
    const layer = document.createElement('div');
    layer.className = 'name-dock';
    layer.setAttribute('aria-hidden', 'true');
    const make = (ch, face, accent) => {
      const span = document.createElement('span');
      span.textContent = ch;
      span.style.font = face.font;
      span.style.letterSpacing = face.spacing;
      if (accent) span.className = 'name-dock-accent';
      layer.append(span);
      return span;
    };
    // Page coordinates for the name (it scrolls); viewport coordinates for the wordmark
    // (its header is sticky).
    const letters = name.map((glyph, index) => ({
      index, x: glyph.rect.left + scrollX, y: glyph.rect.top + scrollY, w: glyph.rect.width, h: glyph.rect.height,
      big: make(glyph.ch, big, glyph.accent), keep: -1,
    }));
    kept.forEach(({ index, target }, k) => {
      const letter = letters[index];
      letter.keep = k;
      letter.small = make(target.ch, small, target.accent);
      letter.to = { x: target.rect.left, y: target.rect.top };
    });
    document.body.append(layer);
    // Where each copy's glyph box sits inside its own span, to place glyph boxes exactly.
    const range = document.createRange();
    const offset = span => {
      const box = span.getBoundingClientRect();
      range.selectNodeContents(span);
      const glyph = range.getBoundingClientRect();
      return { x: glyph.left - box.left, y: glyph.top - box.top };
    };
    for (const letter of letters) {
      letter.bigOffset = offset(letter.big);
      if (letter.small) letter.smallOffset = offset(letter.small);
    }
    // Closed up: the kept letters side by side on the first one's line at the name's size
    // (the name may wrap); each folding letter closes onto the kept letter before it.
    let x = 0, anchor = null, line = 0;
    for (const letter of letters) {
      if (letter.keep >= 0) {
        if (!anchor) line = letter.y;
        letter.closed = anchor ? x : letter.x;
        letter.closedY = line;
        x = letter.closed + letter.w;
        anchor = letter;
      } else letter.anchor = anchor;
    }
    Object.assign(dock, { on: true, letters, layer, big: big.size, small: small.size });
    if (was) Object.assign(dock, was);
  }
  function dockGoal() { return clamp(scrollY / dock.length); }
  function dockPending() { return dock.on && (!!dock.arrive || dock.value < 0 || dock.velocity !== 0 || dock.value !== dockGoal()); }
  // Arriving from another page of the site, the name lifts out of the wordmark once, on a
  // clock rather than the scroll: after the page's cross-fade, over about a second.
  // An entrance from another page of the site waits for the page's 220ms cross-fade; a
  // direct visit or a reload has none and starts soon after the first paint.
  const ARRIVE_AT = 260, ARRIVE_SOON = 120, ARRIVE_TIME = 680; // ms
  function arrive(dt) {
    const t = (performance.now() - dock.arrive.start) / ARRIVE_TIME;
    if (dockGoal() > 0) {
      // The visitor scrolls: the spring takes over at the current position and speed.
      if (t > 0 && t < 1) dock.velocity = -Math.PI / 2 * Math.sin(Math.PI * t) / (ARRIVE_TIME / 1000);
      dock.arrive = null;
      return false;
    }
    if (!dt && t > 0) return false;
    dock.value = 1 - soft(clamp(t));
    if (t >= 1) dock.arrive = null;
    return true;
  }
  // The same spring as the scroll progress; snaps on load.
  function followDock(dt) {
    if (!dock.on) return false;
    if (dock.arrive && arrive(dt)) return true;
    const target = dockGoal();
    const e = dock.value - target, v = dock.velocity;
    if (dock.value >= 0 && !dt) return false;
    if (dock.value < 0 || (Math.abs(e) < 2e-4 && Math.abs(v) < 2e-3)) {
      if (!e && !v) return false;
      dock.value = target;
      dock.velocity = 0;
    } else {
      const c = v + FOLLOW * e, decay = Math.exp(-FOLLOW * dt);
      dock.value = target + (e + c * dt) * decay;
      dock.velocity = (v - FOLLOW * c * dt) * decay;
    }
    return true;
  }
  function applyDock() {
    if (!dock.on) return;
    const d = clamp(dock.value);
    const key = `${d.toFixed(4)}|${scrollX}|${scrollY}|${heading.style.transform}`;
    if (key === dock.shown) return;
    dock.shown = key;
    const flying = d > 0 && d < 1;
    heading.style.opacity = d > 0 ? '0' : '';
    // Faint while the name shows; gone as the letters land, then the real wordmark.
    wordmark.style.opacity = d >= 1 ? '' : (LOGO_FAINT * (1 - soft(clamp((d - .75) / .2)))).toFixed(3);
    dock.layer.style.visibility = flying ? '' : 'hidden';
    if (!flying) return;
    const lower = parseFloat(heading.style.transform.slice(11)) || 0; // translateY(…px)
    const fold = soft(clamp(d / .35)), fade = 1 - soft(clamp(d / .28));
    const place = (span, offset, x, y, scale, opacity) => {
      span.style.transform = `translate(${(x - offset.x * scale).toFixed(2)}px, ${(y - offset.y * scale).toFixed(2)}px) scale(${scale.toFixed(4)})`;
      span.style.opacity = opacity < 1 ? opacity.toFixed(3) : '';
    };
    const startX = letter => letter.x + ((letter.closed ?? letter.x) - letter.x) * fold - scrollX;
    // Never above the header's bottom edge.
    const startY = letter => Math.max(dock.top + 2, letter.y + ((letter.closedY ?? letter.y) - letter.y) * fold + lower - scrollY);
    for (const letter of dock.letters) {
      if (letter.keep < 0) {
        // Shrink onto the kept letter before it, along the baseline, and fade.
        const scale = 1 - .85 * fold;
        const own = startY(letter), toX = letter.anchor ? startX(letter.anchor) + letter.anchor.w : startX(letter);
        const x = letter.x - scrollX + (toX - letter.x + scrollX) * fold;
        const y = own + ((letter.anchor ? startY(letter.anchor) : own) - own) * fold;
        place(letter.big, letter.bigOffset, x, y + letter.h * .78 * (1 - scale), scale, fade);
        continue;
      }
      // Y leads, H and the period follow; a gentle arc to the right of the chord.
      const g = soft(clamp((d - .2 - letter.keep * .08) / .64));
      const sx = startX(letter), sy = startY(letter), { x: ex, y: ey } = letter.to;
      const distance = Math.hypot(ex - sx, ey - sy) || 1, bow = Math.sin(Math.PI * g) * .1;
      const x = sx + (ex - sx) * g + (sy - ey) * bow, y = sy + (ey - sy) * g + (ex - sx) * bow;
      const size = dock.big * (dock.small / dock.big) ** g;
      const lowercase = soft(clamp((g - .2) / .6));
      place(letter.big, letter.bigOffset, x, y, size / dock.big, 1 - lowercase);
      place(letter.small, letter.smallOffset, x, y, size / dock.small, lowercase);
    }
  }
  // Without a canvas to animate (none drawn), the dock follows the scroll position at once.
  function snapDock() {
    if (!dock.on) return;
    dock.value = -1;
    followDock(0);
    applyDock();
  }

  // Text as threads. Each line of the intro, and each link below it, becomes a thread on its
  // baseline as the text fades; the thread curls into a wobbling loop and travels with a
  // partner, the two circling each other (so their paths cross) as their shared centre
  // moves across, then opens along its new baseline as the text fades in there. A function
  // of progress alone: scrolling back plays it backwards. Positions are measured with the
  // layout; the frame loop only draws.
  const FADE = .15; // share of the text's progress spent fading out (and, at the end, in)
  const STEP = .04; // stagger between pairs
  const ORBIT = 22; // pair partners' distance from their shared centre, mid-flight
  const text = { pieces: [], gate: { x: 0, y: 0 }, shown: null, drawn: false };
  function measureText() {
    const box = canvas.getBoundingClientRect();
    const pieces = [];
    const add = (rect, tone, baseline) => {
      if (rect.width < 2) return;
      pieces.push({ x: rect.left - box.left + rect.width / 2, y: rect.top - box.top + rect.height * baseline, w: rect.width, tone });
    };
    const lines = document.createRange();
    lines.selectNodeContents(moving[0]);
    for (const rect of lines.getClientRects()) add(rect, 'ink', .78);
    for (const link of [...moving[1].querySelectorAll('a'), ...moving[2].querySelectorAll('a')]) {
      if (link.classList.contains('button-link')) {
        add(link.getBoundingClientRect(), 'accent', .5);
        continue;
      }
      const words = document.createRange();
      words.selectNodeContents(link);
      add(words.getBoundingClientRect(), 'ink', .82);
    }
    text.pieces = pieces;
    // The gate the threads pass: between the name's text and the right column, midway
    // between the name's final bottom and the strip.
    let right = 0, bottom = 0;
    for (const block of named) {
      lines.selectNodeContents(block);
      for (const rect of lines.getClientRects()) {
        right = Math.max(right, rect.right - box.left);
        bottom = Math.max(bottom, rect.bottom - box.top);
      }
    }
    text.gate = { x: (right + scroll.ring.x) / 2, y: (bottom + scroll.lower + scroll.band.y) / 2 };
  }
  // DOM side: the text shows only at the ends, in the layout it belongs to; the name moves
  // down to the group's top while the text is away.
  function applyText() {
    const a = textAt();
    const opacity = a < .5 ? 1 - soft(clamp(a / FADE)) : soft(clamp((a - 1 + FADE) / FADE));
    const moved = a < .5 ? '' : `translate(${scroll.shift.x}px, ${scroll.shift.y}px)`;
    const lower = a ? scroll.lower * soft(clamp((a - .5) / .45)) : 0;
    const name = lower ? `translateY(${lower.toFixed(2)}px)` : '';
    const key = `${moved}|${opacity.toFixed(3)}|${name}`;
    if (key === text.shown) return;
    text.shown = key;
    for (const block of moving) {
      if (!block) continue;
      block.style.transform = moved;
      block.style.opacity = opacity < 1 ? opacity.toFixed(3) : '';
    }
    for (const block of named) block.style.transform = name;
  }
  // Where piece k is drawn at text progress `a`: centre, loop radius and curl. Also used by
  // the overlap check in development.
  function piecePlace(k, a) {
    const { pieces } = text, piece = pieces[k], mate = pieces[k ^ 1];
    const pairs = Math.ceil(pieces.length / 2), m = k >> 1;
    const span = 1 - 2 * FADE - (pairs - 1) * STEP;
    const u = clamp((a - FADE - m * STEP) / span);
    const curl = u < .3 ? soft(u / .3) : u > .7 ? soft((1 - u) / .3) : 1;
    const travel = soft(clamp((u - .2) / .6));
    const { x: shiftX, y: shiftY } = scroll.shift;
    // The pair's centre runs level out of the old place, under the name and through a gate
    // between the name and the right column (above the strip), then level into the new
    // place: two Hermite arcs, at even speed. Alternate pairs pass the gate a little higher
    // or lower, so pairs cross too.
    const sx = mate ? (piece.x + mate.x) / 2 : piece.x, sy = mate ? (piece.y + mate.y) / 2 : piece.y;
    const ex = sx + shiftX, ey = sy + shiftY;
    const gx = text.gate.x + (m - pairs / 2) * 6, gy = text.gate.y + (m % 2 ? 8 : -8);
    const first = Math.hypot(gx - sx, gy - sy), f = first / (first + Math.hypot(ex - gx, ey - gy) || 1);
    const length = Math.hypot(ex - sx, ey - sy);
    const [s, x0, y0, x1, y1, t0x, t1x, t1y] = travel < f ?
      [travel / f, sx, sy, gx, gy, f * length, f * (ex - sx), f * (ey - sy)] :
      [(travel - f) / (1 - f), gx, gy, ex, ey, (1 - f) * (ex - sx), (1 - f) * length, 0];
    const t0y = travel < f ? 0 : (1 - f) * (ey - sy);
    const h00 = 2 * s ** 3 - 3 * s * s + 1, h10 = s ** 3 - 2 * s * s + s, h01 = 3 * s * s - 2 * s ** 3, h11 = s ** 3 - s * s;
    let cx = h00 * x0 + h10 * t0x + h01 * x1 + h11 * t1x;
    let cy = h00 * y0 + h10 * t0y + h01 * y1 + h11 * t1y;
    // Partners keep their offset from the centre at both ends and circle once around it
    // mid-flight, drawn in to ORBIT; a piece without a partner circles its own path.
    const ox = piece.x - sx, oy = piece.y - sy, bump = Math.sin(Math.PI * travel);
    const r = Math.hypot(ox, oy) * (1 - bump) + (mate ? ORBIT : ORBIT * .7) * bump;
    const turn = (mate ? Math.atan2(oy, ox) : k) + Math.PI * 2 * travel * (m % 2 ? 1 : -1);
    cx += r * Math.cos(turn);
    cy += r * Math.sin(turn);
    // A soft floor keeps every loop clear of the strip below.
    const radius = Math.max(16, Math.min(24, piece.w / 16));
    const floor = scroll.band.y - 10 - radius * 1.12;
    cy = floor - 12 * Math.log1p(Math.exp((floor - cy) / 12));
    return { x: cx, y: cy, radius, curl };
  }
  function drawText() {
    const a = textAt();
    if (a <= 0 || a >= 1 || !text.pieces.length) return;
    const alpha = soft(clamp(Math.min(a, 1 - a) / FADE));
    ctx.lineWidth = 1;
    text.pieces.forEach((piece, k) => {
      const { x: cx, y: cy, radius, curl } = piecePlace(k, a);
      ctx.beginPath();
      for (let i = 0; i < 48; i++) {
        const f = i / 47, angle = -Math.PI + f * Math.PI * 2;
        const r = radius * (1 + .12 * Math.sin(3 * angle + k + phase * 20));
        const x = cx + (f - .5) * piece.w * (1 - curl) + Math.cos(angle) * r * curl;
        const y = cy + Math.sin(angle) * r * curl;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = piece.tone === 'accent' ? accent : ink;
      ctx.globalAlpha = alpha * (piece.tone === 'accent' ? .9 : .8);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  // Transition between ring and band when the layout crosses the breakpoint. The canvas
  // moves and resizes, so loops interpolate in page space on a fixed overlay, staggered
  // from the inner strand outward: the shape travels from where it was to where it lands
  // while the real canvas stays blank. Crossing back mid-way starts from the shape on screen.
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
  function blend() {
    const { from, to, now } = morph;
    locate();
    current(to, place.left, place.top);
    return mix(now, from, to, strand => {
      const e = ease(clamp((morph.time - strand / (STRANDS - 1) * STAGGER) / SPAN));
      return [e, e];
    });
  }
  function drawMorph() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    dirty = null;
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
    strokeLoops(c, morph.now);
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
        current(blankShape(), place.left, place.top) : null;
    const wasVisible = visible;
    const running = next === mode ? morph : null;
    mode = next;
    settle();
    measure();
    const box = locate();
    width = box.width;
    height = box.height;
    dirty = null;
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
    // Phones have dense screens and small batteries: a thin band needs less resolution,
    // and so does the desktop home page's full-width canvas.
    const dpr = Math.min(devicePixelRatio || 1, mode === 'band' || scroll.on ? 1.5 : 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === 'ring') {
      ring = scroll.on ? scroll.ring : { x: 0, y: 0, size: Math.min(width, height) };
      makePaths();
      threads = [];
      if (scroll.on) {
        band = scroll.band;
        makeBand();
      }
    } else {
      band = { x: 0, y: 0, width, height };
      paths = [];
      strands = [];
      makeBand();
    }
    follow(0);
    followDock(0);
    applyDock();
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
    const elapsed = last ? time - last : 16.7;
    const scrolled = follow(Math.min(elapsed, 50) / 1000);
    const docking = followDock(Math.min(elapsed, 50) / 1000);
    applyDock();
    // The band's ambient motion is slow: 30 frames a second is enough until it is touched.
    const busy = scrolled || docking || morph || pointer.active || threads.some(thread => thread.moving);
    if ((mode === 'band' || progress() >= 1) && !busy && last && time - last < 30) {
      frame = requestAnimationFrame(animate);
      return;
    }
    const dt = Math.min(elapsed, 50) / 1000;
    last = time;
    bandTime += Math.min(elapsed, 100) / 1000;
    phase = (phase + elapsed * .00016) % (Math.PI * 10);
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
  // The desktop home page's canvas lies behind the text and lets pointer events through,
  // so contact is read from the whole hero. A press or a finger parts the band's threads;
  // a hovering mouse only brushes them. The rings respond to a hovering mouse, as before.
  const stage = hero || canvas;
  const banded = () => mode === 'band' || scroll.on;
  stage.addEventListener('pointerdown', (event) => {
    if (!banded() || !canAnimate() || (scroll.on && event.pointerType === 'touch')) return;
    pointer.strength = 1;
    touch(event);
  });
  stage.addEventListener('pointermove', (event) => {
    if (!canAnimate()) return;
    if (mode === 'band') {
      pointer.strength = event.buttons || event.pointerType === 'touch' ? 1 : HOVER;
      touch(event);
      return;
    }
    if (event.pointerType === 'touch') return;
    pointer.strength = event.buttons ? 1 : HOVER;
    touch(event);
  });
  function release() { pointer.active = false; wake(); }
  stage.addEventListener('pointerup', (event) => {
    if (!banded()) return;
    if (event.pointerType === 'mouse') pointer.strength = HOVER; else release();
  });
  stage.addEventListener('pointerleave', release);
  stage.addEventListener('pointercancel', release);
  // A moved link with focus holds the text readable; see goal().
  const inMoved = node => moving.some(block => block?.contains(node));
  if (FEATURES.scrollHero) {
    hero?.addEventListener('focusin', (event) => { scroll.focused = inMoved(event.target); wake(); });
    hero?.addEventListener('focusout', (event) => {
      if (inMoved(event.relatedTarget)) return;
      scroll.focused = false;
      wake();
    });
  }
  // The animation frame reads the position itself (the scroll progress and the dock).
  if (FEATURES.scrollHero || FEATURES.nameDock) addEventListener('scroll', () => {
    if (!scroll.on && !dock.on) return;
    // The browser restoring the scroll position (a reload, a history move) shows the
    // state for that position at once: no entrance, no flying letters.
    if (dock.on && dock.restoring) {
      if (performance.now() < dock.restoring) {
        dock.arrive = null;
        snapDock();
      }
      dock.restoring = 0;
    }
    if (canAnimate()) wake(); else snapDock();
  }, { passive: true });
  // Any input of the visitor's own ends that window.
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    addEventListener(type, () => { dock.restoring = 0; }, { passive: true, capture: true });
  }
  // Dock on leave: following a link to another page of the site while the name shows,
  // the name itself becomes the page transition's wordmark, so the browser carries it into
  // the next page's wordmark as that page appears (style.css times it). Navigation never
  // waits. Browsers without cross-document view transitions simply change pages.
  addEventListener('pageswap', (event) => {
    if (!event.viewTransition || !dock.on || clamp(dock.value) >= .5) return;
    // Letters barely moved: the name as it stands takes their place in the snapshot.
    dock.value = dock.velocity = 0;
    dock.arrive = null;
    applyDock();
    heading.style.width = 'fit-content'; // the box of the glyphs, not the column
    heading.style.viewTransitionName = 'site-wordmark';
    wordmark.style.viewTransitionName = 'none';
    try { sessionStorage.setItem('yaqihou-name-dock', String(Date.now())); } catch (_) { /* Plain morph then. */ }
  });
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);
  if (heading) resizer.observe(heading.parentElement); // text rewrapping moves the layout
  document.fonts?.ready.then(resize);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && scroll.on) scroll.progress = -1; // back in view: start from the scroll position
    if (!visible && !morph) { resetForce(); wake(); } // a moving dock keeps the loop awake
    else { follow(0); paint(); wake(); }
  }).observe(canvas);
  document.addEventListener('visibilitychange', release);
  addEventListener('blur', release);
  addEventListener('focus', wake);
  addEventListener('pagehide', resetForce);
  addEventListener('pageshow', (event) => {
    // Back from a page this one left for (kept in the back/forward cache): undo the leave's
    // hand-off and show the state for the current scroll position.
    if (event.persisted) {
      heading?.style.removeProperty('width');
      heading?.style.removeProperty('view-transition-name');
      wordmark?.style.removeProperty('view-transition-name');
      dock.arrive = null;
      snapDock();
    }
    resetForce();
    paint();
    wake();
  });
  document.addEventListener('themechange', palette);
  reducedMotion.addEventListener('change', () => { resetForce(); resize(); });
  desktopWidth.addEventListener('change', resize);
  coarsePointer.addEventListener('change', resize);
  // theme.js set the dock's first state before the first paint (the name still docked in
  // the wordmark, or a faint wordmark after a history move); from here inline styles carry
  // it, and the classes go whatever happens. The entrance plays only from the top.
  try {
    palette();
    resize();
    // Only soon after the first paint: a page that was slow to get here shows the name
    // rather than keep it hidden any longer.
    const painted = performance.getEntriesByName?.('first-contentful-paint')[0]?.startTime;
    const prompt = painted === undefined || performance.now() - painted < 600; // theme.js gives up at 700
    if (dock.on && prompt && root.classList.contains('dock-arrive') && dockGoal() === 0 && width > 0 && height > 0) {
      const start = root.classList.contains('dock-site') ? Math.max(performance.now() + 60, ARRIVE_AT) : performance.now() + ARRIVE_SOON;
      Object.assign(dock, { value: 1, velocity: 0, shown: null, arrive: { start } });
      applyDock();
      wake();
    }
    // For 1.5s, or until the visitor's first input, a scroll is the browser restoring one.
    dock.restoring = performance.now() + 1500;
  } finally {
    root.classList.remove('dock-arrive', 'dock-faint', 'dock-site');
  }
})();
