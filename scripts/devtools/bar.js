// The dev bar: added to every page by `scripts/preview.py --live --dev`, never written to disk.
// It links to the control panel and, on a post page, shows the post's stage with a button to
// publish it (or take it back to draft), plus the post's review threads (threads.js). Publishing only marks the post in posts.json: the
// production build, checks, commit and push stay the next release step.
(() => {
  const STAGES = {
    draft: 'Draft',
    approved: 'Approved · build pending',
    built: 'Built · not committed',
    committed: 'Committed · not pushed',
    live: 'Live',
  };
  const style = document.createElement('style');
  style.textContent = `
    .dev-bar { position: fixed; left: 16px; bottom: 16px; z-index: 50; display: flex; align-items: center; gap: 10px;
      padding: 6px 8px 6px 12px; background: var(--bg); color: var(--ink); border: 1px solid var(--line);
      font: 500 13px/1.4 var(--font-body); max-width: calc(100vw - 32px); flex-wrap: wrap; }
    .dev-bar a { color: var(--accent); }
    .dev-bar .dev-stage { padding: 1px 8px; background: var(--surface); }
    .dev-bar .dev-stage[data-stage='draft'] { background: var(--highlight); color: var(--highlight-ink); }
    .dev-bar button { font: inherit; color: var(--bg); background: var(--accent); border: 0; padding: 3px 10px; cursor: pointer; }
    .dev-bar button.quiet { color: var(--accent); background: none; border: 1px solid var(--line); }
    .dev-bar button:disabled { opacity: .6; cursor: progress; }
    .dev-bar .dev-hide { background: none; color: var(--muted); padding: 0 4px; }
    @media print { .dev-bar { display: none; } }
  `;
  const bar = document.createElement('aside');
  bar.className = 'dev-bar';
  bar.setAttribute('aria-label', 'Development tools');
  bar.innerHTML = '<a href="/__dev/">Writer dashboard</a>';
  const hide = document.createElement('button');
  hide.className = 'dev-hide';
  hide.type = 'button';
  hide.textContent = '×';
  hide.title = 'Hide the dev bar until the next page';
  hide.onclick = () => bar.remove();

  // Publishing re-dates the post, so its URL changes: hold the live reload (it would land on the
  // old, removed page) and go to the new URL once the rebuilt page is there.
  const arrive = async (url) => {
    for (let i = 0; i < 40; i += 1) {
      const head = await fetch(url, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
      if (head && head.ok) { location.href = url; return; }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    location.href = url;
  };

  const act = async (post, body, button) => {
    button.disabled = true;
    const moves = body.date && `/posts/${body.date}-${post.slug}.html` !== post.url;
    if (moves) window.devHoldReload = true;
    const response = await fetch('/__dev/api/publish', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: post.slug, ...body }),
    });
    const result = await response.json().catch(() => ({ error: response.statusText }));
    if (!response.ok) {
      window.devHoldReload = false;
      button.disabled = false;
      button.textContent = result.error || 'Failed';
      return;
    }
    button.textContent = 'Saved, rebuilding…';
    // Otherwise posts.json changed in place: the preview rebuilds and this page reloads by itself.
    if (moves) arrive(`/posts/${body.date}-${post.slug}.html`);
  };

  const show = ({ today, posts }) => {
    const post = posts.find((p) => p.url === location.pathname);
    if (post) {
      const stage = document.createElement('span');
      stage.className = 'dev-stage';
      stage.dataset.stage = post.stage;
      stage.textContent = STAGES[post.stage] || post.stage;
      bar.append(stage);
      const button = document.createElement('button');
      button.type = 'button';
      if (post.stage === 'draft') {
        button.textContent = `Publish, dated ${today}`;
        button.onclick = () => act(post, { date: today }, button);
      } else {
        button.className = 'quiet';
        button.textContent = 'Back to draft';
        button.onclick = () => {
          if (button.dataset.armed) return act(post, { undo: true }, button);
          button.dataset.armed = '1';
          button.textContent = post.stage === 'live' ? 'Confirm: it will 404 after the next push' : 'Confirm back to draft';
        };
      }
      bar.append(button);
    }
    bar.append(hide);
    if (post) {
      // Review threads on this post: highlights, badges, the thread panel (threads.js).
      const script = Object.assign(document.createElement('script'), { src: '/__dev/threads.js' });
      script.onload = () => window.devThreads(post, bar);
      document.head.append(script);
    }
  };

  document.head.append(style);
  document.body.append(bar);
  fetch('/__dev/api/posts', { cache: 'no-store' }).then((r) => r.json()).then(show).catch(() => bar.append(hide));
})();
