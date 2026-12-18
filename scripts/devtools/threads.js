// Review threads on a post page: loaded by the dev bar (bar.js) in `preview.py --live --dev`,
// never written to disk. The site's own client of Redline's standard "review-threads/1": it reads
// and writes the endpoint the page declares (<link rel="review-threads">), highlights each passage
// between its milestones, opens the thread from its numbered badge, and lets Vimacs reply, resolve,
// reopen, or start a thread on a selected passage. When Redline takes over the page's threads
// (the review-threads:host event), this UI removes itself.
window.devThreads = (post, bar) => {
  const link = document.querySelector('link[rel="review-threads"]');
  if (!link) return;
  const endpoint = link.href;
  const article = document.querySelector('.post-body') || document.querySelector('main');
  const make = (tag, props = {}, kids = []) => { const node = Object.assign(document.createElement(tag), props); node.append(...kids); return node; };
  const style = document.createElement('style');
  style.textContent = `
    ::highlight(review-thread) { background-color: var(--highlight); color: var(--highlight-ink); }
    ::highlight(review-thread-active) { background-color: var(--accent); color: var(--bg); }
    /* Badge: a pill on the text line (not a superscript, so it doesn't read as a footnote).
       data-state: agent (waiting on the writer, tinted), human (waiting on you, filled + amber dot),
       resolved (muted). The open thread's badge is pressed (aria-expanded). */
    .thread-badge { --wait: #f5a524; display: inline-flex; align-items: center; gap: 4px; box-sizing: border-box;
      height: 20px; padding: 0 7px 0 6px; margin: 0 2px 0 4px; vertical-align: 0.12em;
      font: 600 12px/1 var(--font-body); font-variant-numeric: tabular-nums; letter-spacing: 0; text-indent: 0;
      color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--bg));
      border: 0; border-radius: 999px; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent);
      cursor: pointer; user-select: none;
      transition: color .15s, background-color .15s, box-shadow .15s, transform .15s var(--ease); }
    .thread-badge[hidden] { display: none; }
    .thread-badge-icon { flex: none; display: block; }
    .thread-badge[data-state="human"] { color: var(--bg); background: var(--accent); box-shadow: none; }
    .thread-badge[data-state="human"]::after { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--wait); }
    .thread-badge[data-state="resolved"] { color: var(--muted); background: color-mix(in srgb, var(--muted) 10%, var(--bg));
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--muted) 30%, transparent); }
    .thread-badge:hover { color: var(--bg); background: var(--accent); transform: translateY(-1px);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--accent) 35%, transparent); }
    .thread-badge[aria-expanded="true"] { color: var(--bg); background: var(--accent); transform: none;
      box-shadow: inset 0 1px 2px color-mix(in srgb, var(--ink) 35%, transparent); }
    .thread-badge:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { .thread-badge { transition: none; } .thread-badge:hover { transform: none; } }
    .thread-panel { position: fixed; top: 16px; right: 16px; bottom: 72px; z-index: 60; width: min(400px, calc(100vw - 32px));
      display: flex; flex-direction: column; background: var(--bg); color: var(--ink); border: 1px solid var(--line);
      font: 400 14px/1.5 var(--font-body); }
    .thread-panel[hidden] { display: none; }
    .thread-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
    .thread-head strong { font: 500 1.1rem/1.2 var(--font-display); }
    .thread-body { flex: 1; overflow: auto; padding: 12px 14px; }
    .thread-quote { margin: 0 0 12px; padding: 6px 10px; background: var(--highlight); color: var(--highlight-ink); }
    .thread-msg { margin: 0 0 12px; }
    .thread-msg b { font-weight: 600; }
    .thread-msg time { color: var(--muted); font-size: 12px; margin-left: 6px; }
    .thread-msg p { margin: 2px 0 0; white-space: pre-wrap; }
    .thread-list { list-style: none; margin: 0; padding: 0; }
    .thread-list li { border-bottom: 1px solid var(--line); padding: 8px 0; }
    .thread-list button { font: inherit; color: var(--ink); background: none; border: 0; padding: 0; text-align: left; cursor: pointer; }
    .thread-list button:hover { color: var(--accent); }
    .thread-list .meta { display: block; color: var(--muted); font-size: 12px; }
    .thread-foot { padding: 10px 14px; border-top: 1px solid var(--line); display: grid; gap: 8px; }
    .thread-foot textarea { font: inherit; color: var(--ink); background: var(--bg); border: 1px solid var(--line); padding: 6px 8px; min-height: 5em; resize: vertical; }
    .thread-foot textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .thread-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .thread-panel button.act, .thread-ask { font: 500 13px/1.4 var(--font-body); color: var(--bg); background: var(--accent); border: 0; padding: 4px 12px; cursor: pointer; }
    .thread-panel button.quiet { color: var(--accent); background: none; border: 1px solid var(--line); }
    .thread-panel button.x { font: inherit; background: none; border: 0; color: var(--muted); cursor: pointer; font-size: 18px; }
    .thread-panel button:disabled { opacity: .6; cursor: progress; }
    .thread-msg-error { color: var(--accent); font-weight: 600; font-size: 13px; }
    .thread-ask { position: absolute; z-index: 61; }
    @media (max-width: 720px) { .thread-panel { bottom: 120px; } }
    @media print { .thread-panel, .thread-ask, .thread-badge { display: none; } }
  `;
  document.head.append(style);

  let threads = [];
  let hosted = false;                           // Redline shows the threads instead (see below)
  let current = null;                           // the open thread id, 'list', or {quote} for a new one
  const panel = make('aside', { className: 'thread-panel', hidden: true });
  panel.setAttribute('aria-label', 'Review thread');
  document.body.append(panel);
  const count = make('button', { type: 'button', className: 'quiet' });
  count.onclick = () => (current === 'list' && !panel.hidden ? close() : open('list'));
  bar.insertBefore(count, bar.lastChild);

  // Highlights: the range between each start mark and its badge (works across tags).
  const ranges = {};
  document.querySelectorAll('[data-review-thread-start]').forEach((start) => {
    const id = start.dataset.reviewThreadStart;
    const end = document.querySelector(`[data-review-thread-end="${id}"]`);
    if (!end) return;
    const range = new Range();
    range.setStartAfter(start);
    range.setEndBefore(end);
    ranges[id] = range;
  });
  const paint = (active) => {
    document.querySelectorAll('.thread-badge').forEach((badge) => badge.setAttribute('aria-expanded', String(badge.dataset.thread === active)));
    if (!window.CSS || !CSS.highlights || hosted) return;
    CSS.highlights.set('review-thread', new Highlight(...Object.entries(ranges).filter(([id]) => id !== active).map(([, r]) => r)));
    if (ranges[active]) CSS.highlights.set('review-thread-active', new Highlight(ranges[active]));
    else CSS.highlights.delete('review-thread-active');
  };
  document.querySelectorAll('.thread-badge').forEach((badge) => { badge.onclick = () => open(badge.dataset.thread); });

  // Each badge shows its thread's state: waiting on the writer, waiting on you, or resolved.
  const states = { agent: 'waiting on the writer', human: 'waiting on you', resolved: 'resolved' };
  const badges = () => document.querySelectorAll('.thread-badge').forEach((badge) => {
    const t = threads.find((x) => x.id === badge.dataset.thread);
    const state = !t ? 'agent' : t.status !== 'open' ? 'resolved' : t.waiting === 'human' ? 'human' : 'agent';
    badge.dataset.state = state;
    badge.setAttribute('aria-label', `Review thread ${badge.dataset.thread.slice(1)}${t ? `, ${states[state]}` : ''}`);
  });

  const when = (iso) => iso.slice(0, 16).replace('T', ' ');
  // Unsent text holds the live reload (review-threads/1 rev 3): a change waits until it is sent.
  // Only the hold this panel set is lifted here: Redline may hold the page too.
  let holding = false;
  const busy = (on) => {
    if (on) document.documentElement.setAttribute('data-review-busy', 'site');
    else if (holding) document.documentElement.removeAttribute('data-review-busy');
    holding = on;
  };
  const typing = () => holding;
  const holdWhileTyping = (area) => { area.oninput = () => busy(!!area.value.trim()); };

  const send = async (body, button, note) => {
    button.disabled = true;
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({ error: response.statusText }));
      if (!response.ok) throw new Error(result.error || 'Failed');
      busy(false);
      // A change to the source rebuilds the page, which reloads by itself: come back to the thread.
      if (result.rebuild) sessionStorage.setItem('devOpenThread', result.thread.id);
      else { threads = threads.map((t) => (t.id === result.thread.id ? result.thread : t)); badges(); }
      return result;
    } catch (error) {
      note.textContent = error.message;
      button.disabled = false;
      return null;
    }
  };

  const foot = (kids) => make('div', { className: 'thread-foot' }, kids);
  const head = (title) => make('div', { className: 'thread-head' }, [
    make('strong', { textContent: title }),
    make('button', { type: 'button', className: 'x', textContent: '×', title: 'Close (Esc)', onclick: () => close() }),
  ]);

  const renderList = () => {
    const items = [...threads].sort((a, b) => (a.status === b.status ? 0 : a.status === 'open' ? -1 : 1)).map((t) => {
      const quote = t.quote || '(the whole post)';
      return make('li', {}, [make('button', { type: 'button', onclick: () => open(t.id) }, [
        `${t.id.slice(1)}. “${quote.slice(0, 90)}${quote.length > 90 ? '…' : ''}”`,
        make('span', { className: 'meta', textContent: t.status === 'open'
          ? `${t.messages.length} message(s) · ${t.waiting === 'agent' ? 'waiting on the writer' : 'waiting on you'}${t.anchored ? '' : ' · not on this page'}`
          : 'resolved' }),
      ])]);
    });
    panel.replaceChildren(head('Review threads'), make('div', { className: 'thread-body' }, [
      items.length ? make('ol', { className: 'thread-list' }, items)
        : make('p', { textContent: 'No threads yet. Select a passage in the post to start one.' }),
    ]));
  };

  const renderThread = (t) => {
    const note = make('span', { className: 'thread-msg-error', role: 'status' });
    const area = make('textarea', { placeholder: t.status === 'open' ? 'Reply…' : 'Reopen to reply', disabled: t.status !== 'open' });
    area.setAttribute('aria-label', 'Reply');
    holdWhileTyping(area);
    const reply = make('button', { type: 'button', className: 'act', textContent: 'Reply' });
    reply.onclick = async () => {
      if (!area.value.trim()) { note.textContent = 'Write a reply first.'; return; }
      if (await send({ op: 'reply', id: t.id, text: area.value }, reply, note) !== null) open(t.id);
    };
    const resolve = make('button', { type: 'button', className: 'quiet', textContent: area.value ? 'Reply and resolve' : 'Resolve' });
    resolve.onclick = async () => {
      // Resolving removes the anchor from the source: the page rebuilds and reloads by itself.
      const result = await send({ op: 'resolve', id: t.id, text: area.value }, resolve, note);
      if (result && result.rebuild) note.textContent = 'Resolved, rebuilding…';
      else if (result) open(t.id);
    };
    const reopen = make('button', { type: 'button', className: 'quiet', textContent: 'Reopen' });
    reopen.onclick = async () => {
      const result = await send({ op: 'reopen', id: t.id }, reopen, note);
      if (result && result.rebuild) note.textContent = 'Reopened, rebuilding…';
      else if (result) open(t.id);
    };
    panel.replaceChildren(
      head(`Thread ${t.id.slice(1)}${t.status === 'open' ? '' : ' · resolved'}`),
      make('div', { className: 'thread-body' }, [
        make('blockquote', { className: 'thread-quote', textContent: t.quote || '(the whole post)' }),
        ...(t.status === 'open' && !t.anchored ? [make('p', { className: 'thread-msg-error', textContent: 'Not on this page: the passage was edited away.' })] : []),
        ...t.messages.map((m) => make('div', { className: 'thread-msg' }, [
          make('b', { textContent: m.author }),
          make('time', { textContent: when(m.at) + (m.action ? ` · ${m.action === 'resolve' ? 'resolved' : 'reopened'}` : '') }),
          ...(m.text ? [make('p', { textContent: m.text })] : []),
        ])),
        make('button', { type: 'button', className: 'quiet', textContent: 'All threads', onclick: () => open('list') }),
      ]),
      foot(t.status === 'open'
        ? [area, make('div', { className: 'thread-row' }, [reply, resolve, note])]
        : [make('div', { className: 'thread-row' }, [reopen, note])]),
    );
    area.addEventListener('input', () => { resolve.textContent = area.value.trim() ? 'Reply and resolve' : 'Resolve'; });
    if (t.status === 'open') area.focus({ preventScroll: true });
  };

  const renderNew = ({ quote, prefix, suffix }) => {
    const note = make('span', { className: 'thread-msg-error', role: 'status' });
    const area = make('textarea', { placeholder: 'Your comment…' });
    area.setAttribute('aria-label', 'Comment');
    holdWhileTyping(area);
    const save = make('button', { type: 'button', className: 'act', textContent: 'Start thread' });
    save.onclick = async () => {
      if (!area.value.trim()) { note.textContent = 'Write a comment first.'; return; }
      const result = await send({ op: 'add', quote, prefix, suffix, text: area.value }, save, note);
      if (result) note.textContent = 'Saved, rebuilding…';   // the source changed: the page reloads
    };
    panel.replaceChildren(head('New thread'), make('div', { className: 'thread-body' }, [
      make('blockquote', { className: 'thread-quote', textContent: quote }),
    ]), foot([area, make('div', { className: 'thread-row' }, [save, note])]));
    area.focus();
  };

  const open = (what) => {
    if (hosted) return;
    current = what;
    panel.hidden = false;
    if (what === 'list') { paint(null); return renderList(); }
    if (typeof what === 'object') { paint(null); return renderNew(what); }
    const t = threads.find((x) => x.id === what);
    if (!t) return renderList();
    paint(what);
    const badge = document.querySelector(`.thread-badge[data-thread="${what}"]`);
    if (badge) badge.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return renderThread(t);
  };
  const close = () => {
    if (typing() && !confirmClose()) return;
    panel.hidden = true; current = null; busy(false); paint(null);
  };
  // A typed but unsent message: the first Esc or × only warns.
  const confirmClose = () => {
    const note = panel.querySelector('.thread-msg-error');
    if (note && note.dataset.warned !== '1') { note.textContent = 'Unsent text: close again to discard it.'; note.dataset.warned = '1'; return false; }
    return true;
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });

  const load = async (show) => {
    const data = await fetch(endpoint, { cache: 'no-store' }).then((r) => r.json());
    if (data.format !== 'review-threads/1') throw new Error('threads format not supported');
    threads = data.threads || [];
    badges();
    const open_ = threads.filter((t) => t.status === 'open');
    const mine = open_.filter((t) => t.waiting === 'human').length;
    count.textContent = open_.length ? `${open_.length} open thread${open_.length > 1 ? 's' : ''}${mine ? ` · ${mine} for you` : ''}` : 'Threads';
    if (show) open(show);
  };

  // Select a passage in the post: a Comment button appears next to it.
  const ask = make('button', { type: 'button', className: 'thread-ask', textContent: 'Comment', hidden: true });
  document.body.append(ask);
  let pending = null;
  // Reading text of a range, as the standard defines it: no [data-review-ui], whitespace collapsed.
  const reading = (range) => {
    const box = document.createElement('div');
    box.append(range.cloneContents());
    box.querySelectorAll('[data-review-ui]').forEach((node) => node.remove());
    return box.textContent.replace(/\s+/g, ' ');
  };
  const around = (range) => {
    const block = range.startContainer.parentElement.closest('p, li, h2, h3, figcaption, td, blockquote') || article;
    const before = new Range(); before.setStart(block, 0); before.setEnd(range.startContainer, range.startOffset);
    const after = new Range(); after.setStart(range.endContainer, range.endOffset); after.setEnd(block, block.childNodes.length);
    return { prefix: reading(before).trimStart().slice(-32), suffix: reading(after).trimEnd().slice(0, 32) };
  };
  ask.onmousedown = (e) => e.preventDefault();          // keep the selection
  ask.onclick = () => { ask.hidden = true; open(pending); };
  document.addEventListener('selectionchange', () => {
    if (hosted) return;
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !article || !article.contains(sel.anchorNode) || !article.contains(sel.focusNode)) {
      ask.hidden = true; return;
    }
    const range = sel.getRangeAt(0);
    const text = reading(range).trim();
    if (text.length < 3) { ask.hidden = true; return; }
    const context = around(range);
    pending = { quote: text, prefix: context.prefix.trim(), suffix: context.suffix.trim() };
    const rect = range.getBoundingClientRect();
    ask.style.top = `${rect.bottom + scrollY + 6}px`;
    ask.style.left = `${Math.min(rect.right + scrollX - 40, scrollX + innerWidth - 110)}px`;
    ask.hidden = false;
  });

  // Redline (or another client of the standard) shows this page's threads: step aside while it
  // does (review-threads:host), come back when it leaves (review-threads:release). Asking on start
  // (review-threads:query) covers a reload after Redline has already taken over. Only the event
  // names matter: detail is a plain string from an extension.
  const step = (aside) => {
    hosted = aside;
    if (aside) {
      panel.hidden = true; current = null; ask.hidden = true; busy(false);
      if (window.CSS && CSS.highlights) { CSS.highlights.delete('review-thread'); CSS.highlights.delete('review-thread-active'); }
    } else {
      paint(null);
    }
    count.hidden = aside;
    document.querySelectorAll('.thread-badge').forEach((badge) => { badge.hidden = aside; });
  };
  document.addEventListener('review-threads:host', () => step(true));
  document.addEventListener('review-threads:release', () => step(false));
  document.dispatchEvent(new Event('review-threads:query'));

  paint(null);
  const again = sessionStorage.getItem('devOpenThread');
  sessionStorage.removeItem('devOpenThread');
  load(again || (location.hash === '#threads' ? 'list' : (location.hash.match(/^#thread-(t\d+)$/) || [])[1])).catch(() => { count.textContent = 'Threads unavailable'; });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) load(!panel.hidden && typeof current === 'string' && !typing() ? current : null).catch(() => {});
  });
};
