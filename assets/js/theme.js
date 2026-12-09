(() => {
  const root = document.documentElement;
  root.classList.add('js');
  let theme = 'light';
  try {
    if (localStorage.getItem('yaqihou-theme') === 'dark') theme = 'dark';
  } catch (_) { /* Light remains usable when browser storage is unavailable. */ }
  root.dataset.theme = theme;
  // The home page's name docks into the header wordmark (field.js). Its first state is set
  // here, before the first paint, so nothing pops when field.js takes over. Any load or
  // reload starts with the name still docked (`dock-arrive`: the wordmark as other pages
  // show it, the heading hidden): from the top the name then lifts out of the wordmark, and
  // if the browser restores a scroll position instead, that docked state is already right
  // for most of the page and field.js snaps to it. History moves start faint
  // (`dock-faint`) and take the restored position without an entrance. `dock-site` marks
  // an arrival by a link from another page of the site (navigation.js), which has the
  // page cross-fade to wait for. CSS applies these on the home page only.
  try {
    const entry = performance.getEntriesByType?.('navigation')[0];
    // Older Safari has no navigation timing entries; the legacy API covers it.
    const type = entry ? entry.type : ['navigate', 'reload', 'back_forward'][performance.navigation?.type] || 'navigate';
    let site = false;
    try {
      site = Date.now() - Number(sessionStorage.getItem('yaqihou-internal') || 0) < 5000;
      sessionStorage.removeItem('yaqihou-internal');
    } catch (_) { /* Then every entrance starts soon after the first paint. */ }
    if (!location.hash && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (type === 'back_forward') root.classList.add('dock-faint');
      else root.classList.add('dock-arrive', ...(site ? ['dock-site'] : []));
    }
  } catch (_) { /* The wordmark simply shows as on other pages. */ }
  // field.js takes these over soon after the first paint. Should it be late (a slow or
  // stalled request), the page shows as usual 700ms after the first paint rather than keep
  // the name hidden, and field.js then skips the entrance; should it never run, the same
  // happens at the latest once the page has loaded. style.css has a last fallback too.
  const unclaimed = () => root.classList.remove('dock-arrive', 'dock-faint', 'dock-site');
  addEventListener('load', unclaimed);
  try {
    new PerformanceObserver((list, observer) => {
      if (!list.getEntriesByName('first-contentful-paint').length) return;
      observer.disconnect();
      setTimeout(unclaimed, 700);
    }).observe({ type: 'paint', buffered: true });
  } catch (_) { /* The load event and style.css cover it. */ }
  // The home page's name, handed to the page transition as it left (field.js), lands in
  // this page's wordmark: `name-docking` times that transition (style.css).
  addEventListener('pagereveal', (event) => {
    try {
      const fresh = Date.now() - Number(sessionStorage.getItem('yaqihou-name-dock') || 0) < 5000;
      sessionStorage.removeItem('yaqihou-name-dock');
      if (!fresh || !event.viewTransition) return;
      root.classList.add('name-docking');
      event.viewTransition.finished.finally(() => root.classList.remove('name-docking'));
    } catch (_) { /* The default wordmark transition then. */ }
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#211b28' : '#f8f7fb';
})();
