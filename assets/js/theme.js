(() => {
  const root = document.documentElement;
  root.classList.add('js');
  let theme = 'light';
  try {
    if (localStorage.getItem('yaqihou-theme') === 'dark') theme = 'dark';
  } catch (_) { /* Light remains usable when browser storage is unavailable. */ }
  root.dataset.theme = theme;
  // The home page's name docks into the header wordmark (field.js). Its first state is set
  // here, before the first paint, so the wordmark never pops when field.js takes over:
  // faint while the name shows, or, on the first view of the home page in this browser
  // session or arriving from another page of the site (a fresh flag from navigation.js),
  // still docked, so the name can lift out of it. CSS applies the
  // classes on the home page only; reloads, history moves and links to a fragment keep
  // today's look until field.js sets the state for the restored position.
  try {
    const type = performance.getEntriesByType('navigation')[0]?.type ?? 'navigate';
    const internal = Date.now() - Number(sessionStorage.getItem('yaqihou-internal') || 0) < 5000;
    sessionStorage.removeItem('yaqihou-internal');
    const firstVisit = !sessionStorage.getItem('yaqihou-home-seen'); // set by field.js
    if (type === 'navigate' && !location.hash && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add(internal || firstVisit ? 'dock-arrive' : 'dock-faint');
    }
  } catch (_) { /* Without storage or timing, the wordmark simply shows as on other pages. */ }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#211b28' : '#f8f7fb';
})();
