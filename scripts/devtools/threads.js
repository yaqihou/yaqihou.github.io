// Review threads on a post page: loaded by the dev bar (bar.js) in `preview.py --live --dev`,
// never written to disk. Highlights each passage a thread is anchored to, opens the thread from
// its numbered badge, and lets Vimacs reply, resolve, reopen, or start a thread on a selected
// passage. Every change goes through `writing.py review` (scripts/review_threads.py).
window.devThreads = (post, bar) => {
  const article = document.querySelector('.post-body') || document.querySelector('main');
  const make = (tag, props = {}, kids = []) => { const node = Object.assign(document.createElement(tag), props); node.append(...kids); return node; };
  const style = document.createElement('style');
  style.textContent = `
    ::highlight(review-thread) { background-color: var(--highlight); color: var(--highlight-ink); }
    ::highlight(review-thread-active) { background-color: var(--accent); color: var(--bg); }
    .thread-badge { font: 600 11px/1 var(--font-body); color: var(--bg); background: var(--accent); border: 0;
      padding: 2px 5px; margin-left: 3px; vertical-align: super; cursor: pointer; }
    .thread-badge:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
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
  let current = null;                           // the open thread id, 'list', or {quote} for a new one
  const panel = make('aside', { className: 'thread-panel', hidden: true });
  panel.setAttribute('aria-label', 'Review thread');
  document.body.append(panel);
  const count = make('button', { type: 'button', className: 'quiet' });
  count.onclick = () => (current === 'list' && !panel.hidden ? close() : open('list'));
  bar.insertBefore(count, bar.lastChild);

  // Highlights: the range between each start mark and its badge (works across tags).
  const ranges = {};
  document.querySelectorAll('.thread-start').forEach((start) => {
    const badge = document.querySelector(`.thread-badge[data-thread="${start.dataset.thread}"]`);
    if (!badge) return;
    const range = new Range();
    range.setStartAfter(start);
    range.setEndBefore(badge);
    ranges[start.dataset.thread] = range;
  });
  const paint = (active) => {
    if (!window.CSS || !CSS.highlights) return;
    CSS.highlights.set('review-thread', new Highlight(...Object.entries(ranges).filter(([id]) => id !== active).map(([, r]) => r)));
    if (ranges[active]) CSS.highlights.set('review-thread-active', new Highlight(ranges[active]));
    else CSS.highlights.delete('review-thread-active');
  };
  document.querySelectorAll('.thread-badge').forEach((badge) => { badge.onclick = () => open(badge.dataset.thread); });

  const when = (iso) => iso.replace('T', ' ');
  const holdWhileTyping = (area) => { area.oninput = () => { window.devHoldReload = !!area.value.trim(); }; };

  const send = async (body, button, note) => {
    button.disabled = true;
    try {
      const response = await fetch('/__dev/api/thread', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: post.slug, ...body }),
      });
      const result = await response.json().catch(() => ({ error: response.statusText }));
      if (!response.ok) throw new Error(result.error || 'Failed');
      window.devHoldReload = false;
      return result.message || '';
    } catch (error) {
      note.textContent = error.message.replace(/^[a-z0-9-]+: /, '');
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
      const last = t.messages[t.messages.length - 1];
      return make('li', {}, [make('button', { type: 'button', onclick: () => open(t.id) }, [
        `${t.id.slice(1)}. “${t.quote.slice(0, 90)}${t.quote.length > 90 ? '…' : ''}”`,
        make('span', { className: 'meta', textContent: t.status === 'open'
          ? `${t.messages.length} message(s) · ${last.author === 'Vimacs' ? 'waiting on the writer' : 'waiting on you'}`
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
      if (await send({ action: 'reply', id: t.id, text: area.value }, reply, note) !== null) await load(t.id);
    };
    const resolve = make('button', { type: 'button', className: 'quiet', textContent: area.value ? 'Reply and resolve' : 'Resolve' });
    resolve.onclick = async () => {
      // Resolving removes the anchor from the source: the page rebuilds and reloads by itself.
      if (await send({ action: 'resolve', id: t.id, text: area.value }, resolve, note) !== null) note.textContent = 'Resolved, rebuilding…';
    };
    const reopen = make('button', { type: 'button', className: 'quiet', textContent: 'Reopen' });
    reopen.onclick = async () => {
      sessionStorage.setItem('devOpenThread', t.id);
      if (await send({ action: 'reopen', id: t.id }, reopen, note) !== null) note.textContent = 'Reopened, rebuilding…';
    };
    panel.replaceChildren(
      head(`Thread ${t.id.slice(1)}${t.status === 'open' ? '' : ' · resolved'}`),
      make('div', { className: 'thread-body' }, [
        make('blockquote', { className: 'thread-quote', textContent: t.quote }),
        ...t.messages.map((m) => make('div', { className: 'thread-msg' }, [
          make('b', { textContent: m.author }), make('time', { textContent: when(m.at) }), make('p', { textContent: m.text }),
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

  const renderNew = (quote) => {
    const note = make('span', { className: 'thread-msg-error', role: 'status' });
    const area = make('textarea', { placeholder: 'Your comment…' });
    area.setAttribute('aria-label', 'Comment');
    holdWhileTyping(area);
    const save = make('button', { type: 'button', className: 'act', textContent: 'Start thread' });
    save.onclick = async () => {
      if (!area.value.trim()) { note.textContent = 'Write a comment first.'; return; }
      const message = await send({ action: 'add', quote, text: area.value }, save, note);
      if (message === null) return;
      const id = (message.match(/opened (t\d+)/) || [])[1];
      if (id) sessionStorage.setItem('devOpenThread', id);
      note.textContent = 'Saved, rebuilding…';             // the source changed: the page reloads
    };
    panel.replaceChildren(head('New thread'), make('div', { className: 'thread-body' }, [
      make('blockquote', { className: 'thread-quote', textContent: quote }),
    ]), foot([area, make('div', { className: 'thread-row' }, [save, note])]));
    area.focus();
  };

  const open = (what) => {
    current = what;
    panel.hidden = false;
    if (what === 'list') { paint(null); return renderList(); }
    if (typeof what === 'object') { paint(null); return renderNew(what.quote); }
    const t = threads.find((x) => x.id === what);
    if (!t) return renderList();
    paint(what);
    const badge = document.querySelector(`.thread-badge[data-thread="${what}"]`);
    if (badge) badge.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return renderThread(t);
  };
  const close = () => {
    if (window.devHoldReload && !confirmClose()) return;
    panel.hidden = true; current = null; window.devHoldReload = false; paint(null);
  };
  // A typed but unsent message: the first Esc or × only warns.
  const confirmClose = () => {
    const note = panel.querySelector('.thread-msg-error');
    if (note && note.dataset.warned !== '1') { note.textContent = 'Unsent text: close again to discard it.'; note.dataset.warned = '1'; return false; }
    return true;
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });

  const load = async (show) => {
    const data = await fetch(`/__dev/api/threads?slug=${post.slug}`, { cache: 'no-store' }).then((r) => r.json());
    threads = data.threads || [];
    const open_ = threads.filter((t) => t.status === 'open');
    const mine = open_.filter((t) => t.messages[t.messages.length - 1].author !== 'Vimacs').length;
    count.textContent = open_.length ? `${open_.length} open thread${open_.length > 1 ? 's' : ''}${mine ? ` · ${mine} for you` : ''}` : 'Threads';
    if (show) open(show);
  };

  // Select a passage in the post: a Comment button appears next to it.
  const ask = make('button', { type: 'button', className: 'thread-ask', textContent: 'Comment', hidden: true });
  document.body.append(ask);
  let pending = '';
  ask.onmousedown = (e) => e.preventDefault();          // keep the selection
  ask.onclick = () => { ask.hidden = true; open({ quote: pending }); };
  document.addEventListener('selectionchange', () => {
    const sel = getSelection();
    const text = sel && !sel.isCollapsed ? sel.toString().trim() : '';
    if (!text || text.length < 3 || !article || !article.contains(sel.anchorNode) || !article.contains(sel.focusNode)) {
      ask.hidden = true; return;
    }
    pending = text;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    ask.style.top = `${rect.bottom + scrollY + 6}px`;
    ask.style.left = `${Math.min(rect.right + scrollX - 40, scrollX + innerWidth - 110)}px`;
    ask.hidden = false;
  });

  paint(null);
  const again = sessionStorage.getItem('devOpenThread');
  sessionStorage.removeItem('devOpenThread');
  load(again || (location.hash === '#threads' ? 'list' : (location.hash.match(/^#thread-(t\d+)$/) || [])[1])).catch(() => { count.textContent = 'Threads unavailable'; });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) load(!panel.hidden && typeof current === 'string' && !window.devHoldReload ? current : null).catch(() => {});
  });
};
