// The site's own counter, received by the panel app (apps/panel): a page view and the clicks on Download and Patreon.
// No cookies and nothing stored in the browser. Only the published site reports; a local copy stays quiet.
(() => {
  const url = 'https://gameaccess-panel.gameaccess.workers.dev/hook/web';
  if (!/(^|\.)(gameaccess\.site|here\.now)$/.test(location.hostname) || window.top !== window || !navigator.sendBeacon) return;
  const send = (e) => navigator.sendBeacon(url, JSON.stringify({ e, p: location.pathname, r: document.referrer }));
  send('view');
  document.addEventListener('click', (event) => {
    const target = event.target.closest && event.target.closest('a, button');
    if (!target) return;
    const href = target.getAttribute('href') || '';
    if (/patreon\.com/i.test(href)) send('patreon');
    else if (/\/releases(\/|$)|\.exe$/i.test(href)) send('download');
  }, true);
})();
