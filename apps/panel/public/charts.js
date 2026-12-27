// Three small line charts on one time axis (never two scales on one chart), with a shared crosshair.
(() => {
  const CHARTS = [
    { title: 'Web', series: [{ key: 'visits', name: 'Visitas', color: '#338ced', flow: true }, { key: 'downloads', name: 'Clics en Descargar', color: '#e76624', flow: true }] },
    { title: 'Conectados', series: [{ key: 'base', name: 'Base', color: '#00a888' }, { key: 'trial', name: 'Prueba', color: '#d28e05' }, { key: 'plus', name: 'PLUS', color: '#e24d8b' }, { key: 'downloading', name: 'Bajando', color: '#9887ef' }] },
    { title: 'Patreon', series: [{ key: 'paid', name: 'Pagos actuales', color: '#338ced' }, { key: 'newPaid', name: 'Pagos nuevos', color: '#e76624', flow: true }] },
  ];
  const W = 460, H = 110, PAD = { top: 8, right: 8, bottom: 6, left: 30 };
  const svg = (tag, attributes, text) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes || {})) node.setAttribute(name, value);
    if (text != null) node.textContent = text;
    return node;
  };
  const html = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const label = (t, range) => (range === 'month'
    ? t.slice(8) + '/' + t.slice(5, 7)
    : new Date(t * 1000).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }));

  /** The number that matters now: a flow adds up over the range; a level is its last reading and how much it moved. */
  function headline(series, points) {
    if (series.flow) return { value: points.reduce((sum, p) => sum + p[series.key], 0), change: null };
    const known = points.map((p) => p[series.key]).filter((v) => v != null);
    if (!known.length) return { value: '–', change: null };
    return { value: known[known.length - 1], change: known[known.length - 1] - known[0] };
  }

  function chart(spec, points, range, hover) {
    const box = html('div', 'chart');
    box.append(html('h3', null, spec.title));
    const legend = html('div', 'legend');
    for (const s of spec.series) {
      const { value, change } = headline(s, points);
      const item = html('div', 'item');
      const swatch = html('i'); swatch.style.background = s.color;
      const moved = s.flow ? (range === 'month' ? 'en 30 días' : 'en 24 h') : change == null ? 'sin datos' : change === 0 ? 'sin cambios' : (change > 0 ? '▲ ' : '▼ ') + Math.abs(change);
      item.append(swatch, html('span', null, s.name), html('b', null, value), html('small', null, moved));
      item.dataset.key = s.key;
      legend.append(item);
    }
    const max = Math.max(1, ...points.flatMap((p) => spec.series.map((s) => p[s.key] ?? 0)));
    const x = (i) => PAD.left + (i / (points.length - 1)) * (W - PAD.left - PAD.right);
    const y = (v) => H - PAD.bottom - (v / max) * (H - PAD.top - PAD.bottom);
    const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${spec.title}: ${spec.series.map((s) => s.name).join(', ')}` });
    for (const v of [0, max]) plot.append(svg('line', { x1: PAD.left, x2: W - PAD.right, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: PAD.left - 6, y: y(v) + 4, class: 'tick' }, v));
    for (const s of spec.series) {
      let path = '', pen = 'M';
      points.forEach((p, i) => {
        if (p[s.key] == null) { pen = 'M'; return; }
        path += `${pen}${x(i).toFixed(1)} ${y(p[s.key]).toFixed(1)}`;
        pen = 'L';
      });
      plot.append(svg('path', { d: path, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      const last = points.length - 1;
      if (points[last][s.key] != null) plot.append(svg('circle', { cx: x(last), cy: y(points[last][s.key]), r: 4, fill: s.color, class: 'end' }));
    }
    const cross = svg('line', { y1: PAD.top, y2: H - PAD.bottom, class: 'cross', visibility: 'hidden' });
    plot.append(cross);
    plot.addEventListener('pointermove', (e) => {
      const r = plot.getBoundingClientRect();
      const at = ((e.clientX - r.left) / r.width) * W;
      hover(Math.max(0, Math.min(points.length - 1, Math.round(((at - PAD.left) / (W - PAD.left - PAD.right)) * (points.length - 1)))));
    });
    plot.addEventListener('pointerdown', (e) => plot.dispatchEvent(new PointerEvent('pointermove', e)));
    box.append(legend, plot);
    return { box, move: (i) => { cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible'); } };
  }

  window.drawCharts = (target, readout, { points, range }) => {
    const hover = (i) => {
      charts.forEach((c) => c.move(i));
      const p = points[i];
      const parts = CHARTS.flatMap((c) => c.series.map((s) => `${s.name} ${p[s.key] ?? '–'}`));
      readout.textContent = `${label(p.t, range)} · ${parts.join(' · ')}`;
    };
    const charts = CHARTS.map((spec) => chart(spec, points, range, hover));
    const axis = html('div', 'axis');
    axis.append(html('span', null, label(points[0].t, range)), html('span', null, label(points[Math.floor(points.length / 2)].t, range)), html('span', null, label(points[points.length - 1].t, range)));
    readout.textContent = 'Tocá un gráfico para ver los valores de ese momento.';
    target.replaceChildren(...charts.map((c) => c.box), axis);
  };
})();
