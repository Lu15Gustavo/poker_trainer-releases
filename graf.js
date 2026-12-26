// Gráfico de linha da Evolução: um ponto por dia de treino e a média de 7 dias por cima.
// Arrastar o dedo mostra o dia; a leitura fica escrita acima do gráfico, onde o dedo não tampa.
const Graf = (() => {
  const L = Logic, W = 340, H = 170, X0 = 40, X1 = W - 8, Y0 = 12, Y1 = H - 24;
  const t = (d) => new Date(d + 'T12:00:00').getTime();
  const dm = (d) => d.slice(5).split('-').reverse().join('/');
  let data = null;
  const niceMax = (v) => { const p = 10 ** Math.floor(Math.log10(v)); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p; return 10 * p; };
  const val = (v, key) => key === 'acc' ? Math.round(v * 100) + '%' : L.num(v, 1) + ' BB a cada 100 decisões com valor em BB';
  function line(series, key) {
    data = null;
    if (!series.length) return '<p class="muted small gempty">Sem decisões avaliadas por EV neste filtro.</p>';
    const max = key === 'acc' ? 1 : niceMax(Math.max(1, ...series.map(d => d[key]))), min = key === 'acc' ? Math.min(0.5, Math.floor(Math.min(...series.map(d => d.acc)) * 4) / 4) : 0, a = t(series[0].day), b = t(series[series.length - 1].day);
    const x = (d) => b > a ? X0 + 6 + (t(d) - a) / (b - a) * (X1 - X0 - 12) : (X0 + X1) / 2, y = (v) => Y1 - Math.max(0, Math.min(1, (v - min) / (max - min))) * (Y1 - Y0);
    const avg = Stats.movingAvg(series, key, 7).filter(p => p.v !== null).map(p => ({ day: p.day, v: p.v, x: x(p.day), y: y(p.v) }));
    const pts = series.map((d, i) => ({ day: d.day, n: key === 'ev100' && d.nEv !== undefined ? d.nEv : d.n, tot: d.n, v: d[key], x: x(d.day), y: y(d[key]), avg: (avg.find(p => p.day === d.day) || {}).v, ay: (avg.find(p => p.day === d.day) || {}).y }));
    data = { pts, key };
    const ticks = [min, (min + max) / 2, max].map(v => `<line x1="${X0}" x2="${X1}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${X0 - 6}" y="${y(v) + 4}" text-anchor="end">${key === 'acc' ? Math.round(v * 100) + '%' : L.num(v, 1)}</text>`).join('');
    const lab = pts.length === 1 ? [pts[0]] : pts.length < 5 ? [pts[0], pts[pts.length - 1]] : [pts[0], pts.find(p => Math.abs(p.x - (X0 + X1) / 2) < 60), pts[pts.length - 1]].filter(Boolean); // a do meio só entra se couber
    const path = avg.length > 1 ? `<path class="ga" d="M${avg.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}"/>` : '';
    const last = avg[avg.length - 1];
    return `<div class="graf k-${key}"><p class="gread small num" aria-live="polite">${pts.length > 1 ? 'Passe pelo gráfico para ver cada dia' : 'Com mais dias de treino a linha aparece'}</p><svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${key === 'acc' ? 'Acerto' : 'BB perdidos a cada 100 decisões com valor em BB'} por dia, de ${dm(pts[0].day)} a ${dm(pts[pts.length - 1].day)}. Último dia: ${val(pts[pts.length - 1].v, key)}. Use as setas para ver cada dia.">${ticks}${lab.map((p, i) => `<text x="${p.x}" y="${H - 6}" text-anchor="${lab.length === 1 ? 'middle' : i === 0 ? 'start' : i === lab.length - 1 ? 'end' : 'middle'}">${dm(p.day)}</text>`).join('')}<line class="gc" y1="${Y0}" y2="${Y1}" x1="0" x2="0"/>${pts.map(p => `<circle class="gd" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6"/>`).join('')}${path}${last ? `<circle class="ge" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="5"/>` : ''}</svg><ul class="gleg two"><li><i class="ld"></i>Cada dia</li><li><i class="la"></i>Média de 7 dias</li></ul></div>`;
  }
  function bind(root) {
    const g = root.querySelector('.graf'); if (!g || !data || data.pts.length < 2) return;
    const D = data, svg = g.querySelector('svg'), read = g.querySelector('.gread'), cur = g.querySelector('.gc'), end = g.querySelector('.ge');
    let at = D.pts.length;
    const near = (e) => { const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W; return D.pts.reduce((a, q, i) => Math.abs(q.x - px) < Math.abs(D.pts[a].x - px) ? i : a, 0); };
    const show = (i) => { at = i; const p = D.pts[i]; cur.setAttribute('x1', p.x); cur.setAttribute('x2', p.x); cur.style.opacity = 1; if (end && p.ay !== undefined) { end.setAttribute('cx', p.x); end.setAttribute('cy', p.ay); }
      read.innerHTML = `<b>${dm(p.day)}</b> ${D.key === 'acc' ? `${val(p.v, D.key)} em ${L.pl(p.n, 'mão', 'mãos')}` : `${L.num(p.v, 1)} BB a cada 100, em ${p.n} de ${L.pl(p.tot, 'mão', 'mãos')}`} · média ${D.key === 'acc' ? val(p.avg, D.key) : L.num(p.avg, 1)}`; };
    svg.onpointerdown = (e) => { try { svg.setPointerCapture(e.pointerId); } catch (_) {} show(near(e)); }; svg.onpointermove = (e) => show(near(e));
    svg.onkeydown = (e) => { const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!k) return; e.preventDefault(); show(Math.max(0, Math.min(D.pts.length - 1, at + k))); };
  }
  return { line, bind };
})();
