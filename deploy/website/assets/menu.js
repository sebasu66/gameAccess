// Menú hamburguesa del encabezado en teléfono vertical: muestra enlaces, descarga, sonido e idioma.
(() => {
  const header = document.querySelector('.site-header'), nav = header && header.querySelector('.site-nav');
  if (!nav) return;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'menu-toggle';
  button.setAttribute('aria-label', 'Menú'); button.setAttribute('aria-expanded', 'false');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  header.append(button);
  const set = (open) => { header.classList.toggle('nav-open', open); button.setAttribute('aria-expanded', String(open)); };
  button.addEventListener('click', (e) => { e.stopPropagation(); set(!header.classList.contains('nav-open')); });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  document.addEventListener('click', (e) => { if (!header.contains(e.target)) set(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
})();
