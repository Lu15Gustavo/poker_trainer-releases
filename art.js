// Desenhos do app no celular: naipes, fichas, ilustrações dos treinos e ícones.
// Tudo em SVG escrito aqui (sem emoji: cada aparelho desenha emoji de um jeito).
const Art = (() => {
  // Naipes numa caixa de 24 × 24
  const SUIT = {
    s: 'M12 3C9 6.6 5 8.6 5 12.4a3.7 3.7 0 0 0 6.2 2.8L10 20h4l-1.2-4.8A3.7 3.7 0 0 0 19 12.4C19 8.6 15 6.6 12 3z',
    h: 'M12 20C6.4 15.7 3.8 12.7 3.8 9.2A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 8.2 2.1c0 3.5-2.6 6.5-8.2 10.8z',
    d: 'M12 3l6.6 9-6.6 9-6.6-9z',
    c: 'M12 3.4a3.9 3.9 0 0 1 3.6 5.5 3.9 3.9 0 1 1-2.7 6L14 20h-4l1.1-5.1a3.9 3.9 0 1 1-2.7-6A3.9 3.9 0 0 1 12 3.4z',
  };
  const suit = (s, cls = '') => `<svg class="suit s-${s} ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${SUIT[s]}"/></svg>`;
  const suitAt = (s, x, y, size, fill) => `<path d="${SUIT[s]}" fill="${fill}" transform="translate(${x} ${y}) scale(${size / 24})"/>`;

  // Ficha: a cor diz o nível (1 branca, 2 vermelha, 3 azul, 4 verde, 5 preta), como no cassino.
  const CHIP_NAME = ['', 'branca', 'vermelha', 'azul', 'verde', 'preta'];
  function chip(lv, { text = lv, cls = '', label = '' } = {}) {
    return `<svg class="chip lv${lv} ${cls}" viewBox="0 0 40 40" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><circle class="cb" cx="20" cy="20" r="19"/><circle class="cs" cx="20" cy="20" r="16" fill="none" stroke-width="6" stroke-dasharray="8.38 8.38" transform="rotate(-15 20 20)"/><circle class="cf" cx="20" cy="20" r="12"/><circle class="cr" cx="20" cy="20" r="12" fill="none" stroke-width="1.2"/>${text === '' ? '' : `<text x="20" y="25.6" text-anchor="middle">${text}</text>`}</svg>`;
  }

  // ---------- ilustrações (64 × 64) ----------
  const INK = '#1d1a26', RED = '#d3303e', GREEN = '#16834d', BLUE = '#2456c7', GOLD = '#ffbf2e', PAPER = '#fffdf6', EDGE = '#cfc7b4';
  const card = (x, y, w, h, rot = 0, s = '', extra = '') => `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.max(2.5, w * 0.16)}" fill="${PAPER}" stroke="${EDGE}" stroke-width="1.2"/>${s ? suitAt(s, x + w * 0.16, y + h * 0.5 - w * 0.34, w * 0.68, s === 'h' || s === 'd' ? RED : INK) : ''}${extra}</g>`;
  const puck = (cx, cy, r, c, spots = PAPER) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.82}" fill="none" stroke="${spots}" stroke-width="${r * 0.3}" stroke-dasharray="${(r * 0.82 * 2 * Math.PI / 12).toFixed(2)}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="${c}"/>`;
  const stackOf = (x, base, n, w, c) => { let h = ''; for (let i = 0; i < n; i++) { const y = base - i * 5; h += `<rect x="${x}" y="${y - 5}" width="${w}" height="5" rx="1.8" fill="${c}"/><rect x="${x + w * 0.18}" y="${y - 5}" width="${w * 0.14}" height="5" fill="${PAPER}"/><rect x="${x + w * 0.68}" y="${y - 5}" width="${w * 0.14}" height="5" fill="${PAPER}"/><rect x="${x}" y="${y - 0.9}" width="${w}" height=".9" fill="${INK}" opacity=".35"/>`; } return h; };
  const T = (x, y, s, size, fill = PAPER, anchor = 'middle') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" class="at">${s}</text>`;

  const PIC = {
    potodds: `<circle cx="31" cy="34" r="23" fill="${BLUE}"/><circle cx="31" cy="34" r="19" fill="none" stroke="${PAPER}" stroke-width="5" stroke-dasharray="9.9"/><circle cx="31" cy="34" r="14.5" fill="${BLUE}"/><path d="M35 30V5a25 25 0 0 1 25 25z" fill="${GOLD}" stroke="${PAPER}" stroke-width="2.4" stroke-linejoin="round"/>${T(44, 25, '%', 15, INK)}`,
    preflop: `${card(9, 13, 27, 38, -10, 's')}${card(28, 13, 27, 38, 10, 'h')}`,
    abrir: `${card(8, 16, 26, 37, -7, 'c')}<path d="M46 56V26" stroke="${GREEN}" stroke-width="9" stroke-linecap="round"/><path d="M46 8l14 18H32z" fill="${GREEN}" stroke="${GREEN}" stroke-width="4" stroke-linejoin="round"/>`,
    postflop: `${card(3, 19, 19, 28, -6, 'd')}${card(22.5, 15, 19, 28, 0, 's')}${card(42, 19, 19, 28, 6, 'h')}<rect x="14" y="52" width="36" height="5" rx="2.5" fill="${GOLD}"/>`,
    leitura: `<g>${[0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => `<rect x="${6 + c * 11}" y="${6 + r * 11}" width="9.4" height="9.4" rx="2" fill="${c >= r && c + r < 5 ? RED : EDGE}"/>`).join('')).join('')}</g><circle cx="39" cy="38" r="13" fill="${PAPER}" fill-opacity=".72" stroke="${INK}" stroke-width="5"/><path d="M49 48l9 10" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`,
    spr: `${stackOf(8, 56, 9, 20, RED)}${stackOf(37, 56, 4, 20, BLUE)}<path d="M39 25h16" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="47" cy="17" r="3" fill="${INK}"/><circle cx="47" cy="33" r="3" fill="${INK}"/>`,
    ev: `<path d="M8 50l15-16 11 9 20-25" fill="none" stroke="${GREEN}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M41 13h17v17z" fill="${GREEN}" stroke="${GREEN}" stroke-width="3" stroke-linejoin="round"/>${puck(18, 17, 11, GOLD)}<path d="M18 12.6v8.8M13.6 17h8.8" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>`,
    acao: `${puck(18, 23, 15, RED)}${T(18, 28.4, 'D', 15)}${puck(46, 23, 15, GREEN)}${T(46, 28.4, 'P', 15)}${puck(32, 44, 15.5, GOLD, INK)}${T(32, 49.6, 'A', 16, INK)}`,
    mao: `${[0, 1, 2, 3, 4].map(i => card(3 + i * 11.8, 7, 10.8, 16, 0, 'dshcs'[i])).join('')}${card(17, 28, 17, 26, -8, 's')}${card(31, 28, 17, 26, 8, 'h')}`,
    mix: `${card(17, 9, 30, 44, -12)}${card(17, 9, 30, 44, 6, '', `${suitAt('s', 19.5, 15, 12.5, INK)}${suitAt('h', 32.5, 15, 12.5, RED)}${suitAt('c', 19.5, 33, 12.5, INK)}${suitAt('d', 32.5, 33, 12.5, RED)}`)}`,
    daily: `<path d="M4 58h11V47h11V36h11V25h11V14h12v44z" fill="${GOLD}" stroke="#c27c00" stroke-width="2" stroke-linejoin="round"/><path d="M53 14V1" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M52 2L36 7l16 5z" fill="${RED}"/>`,
    review: `${card(20, 14, 25, 36, 0, 'h')}<path d="M52 21a24 24 0 1 0 3 16" fill="none" stroke="${BLUE}" stroke-width="5.5" stroke-linecap="round"/><path d="M57 8v16H41z" fill="${BLUE}"/>`,
    hands: `<path d="M13 5h26l13 13v36a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z" fill="${PAPER}" stroke="${EDGE}" stroke-width="1.4"/><path d="M39 5v13h13z" fill="${EDGE}"/>${suitAt('s', 14, 14, 20, INK)}<path d="M16 42h28M16 50h19" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>`,
    ranges: [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => `<rect x="${5 + c * 11}" y="${5 + r * 11}" width="9.6" height="9.6" rx="2.2" fill="${c === r ? GOLD : c > r && c + r < 6 ? GREEN : c < r && c + r < 3 ? BLUE : EDGE}"/>`).join('')).join(''),
    calc: `<rect x="10" y="4" width="44" height="56" rx="8" fill="${BLUE}"/><rect x="16" y="10" width="32" height="13" rx="3" fill="${PAPER}"/>${T(45, 20.6, '25%', 11, INK, 'end')}${[0, 1, 2].map(r => [0, 1, 2].map(c => `<rect x="${16 + c * 11.4}" y="${28 + r * 9.4}" width="9.2" height="7" rx="2" fill="${r === 2 && c === 2 ? GOLD : PAPER}"/>`).join('')).join('')}`,
    termos: `<path d="M8 10c8-4 17-3 24 2 7-5 16-6 24-2v42c-8-4-17-3-24 2-7-5-16-6-24-2z" fill="${PAPER}" stroke="${EDGE}" stroke-width="1.5"/><path d="M32 12v42" stroke="${EDGE}" stroke-width="2"/>${T(20, 38, 'A', 20, RED)}${T(44, 38, 'Z', 20, BLUE)}`,
    regras: `${card(9, 12, 28, 41, -8, 's')}<circle cx="44" cy="26" r="16" fill="${GOLD}"/>${T(44, 33.5, '?', 22, INK)}`,
    mesa: `<rect x="3" y="14" width="58" height="37" rx="18.5" fill="${INK}"/><rect x="7.5" y="18.5" width="49" height="28" rx="14" fill="${GREEN}"/>${[0, 1, 2].map(i => card(21 + i * 7.6, 24, 6.8, 10, 0)).join('')}${puck(32, 41, 3.6, GOLD, INK)}`,
    aula: `<rect x="4" y="9" width="56" height="42" rx="8" fill="${INK}"/><rect x="8.5" y="13.5" width="47" height="33" rx="5" fill="${GREEN}"/><path d="M26 20l17 10-17 10z" fill="${PAPER}"/>`,
    icm: `<path d="M17 8h30v13a15 15 0 0 1-30 0z" fill="${GOLD}"/><path d="M17 12H7c0 10 4 15 12 16M47 12h10c0 10-4 15-12 16" fill="none" stroke="${GOLD}" stroke-width="4.5"/><path d="M29 35h6v10h-6z" fill="#c27c00"/><rect x="18" y="45" width="28" height="9" rx="3" fill="${INK}"/>${suitAt('s', 22.5, 9, 19, INK)}`,
    variancia: `<path d="M5 34l8-9 7 12 8-22 8 30 8-19 6 9 9-14" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 55L59 41" stroke="${GREEN}" stroke-width="4" stroke-linecap="round" stroke-dasharray="7 7"/>`,
    senha: `<path d="M21 30v-7a11 11 0 0 1 22 0v7" fill="none" stroke="${EDGE}" stroke-width="6.5" stroke-linecap="round"/><rect x="12" y="28" width="40" height="29" rx="7" fill="${GOLD}"/><circle cx="32" cy="40" r="4.6" fill="${INK}"/><path d="M32 41v7.500" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/>`,
    nota: `<circle cx="32" cy="32" r="26" fill="${GREEN}"/><path d="M19 33l9 9 18-20" fill="none" stroke="${PAPER}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
    cloud: `<path d="M18 48h28a12 12 0 0 0 1.5-23.9A17 17 0 0 0 14.6 22 13.2 13.2 0 0 0 18 48z" fill="${PAPER}" stroke="${EDGE}" stroke-width="1.5"/><path d="M32 42V28m-6.5 6L32 27l6.5 7" fill="none" stroke="${BLUE}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    phone: `<rect x="17" y="3" width="30" height="58" rx="7" fill="${INK}"/><rect x="20.5" y="9" width="23" height="43" rx="2.5" fill="${GREEN}"/>${suitAt('s', 22.5, 19, 19, PAPER)}<rect x="28" y="55" width="8" height="2.4" rx="1.2" fill="${PAPER}"/>`,
  };
  PIC.comojoga = PIC.regras;
  const pic = (id, cls = '') => `<svg class="pic ${cls}" viewBox="0 0 64 64" aria-hidden="true">${PIC[id] || PIC.mix}</svg>`;

  // ---------- ícones da barra de baixo (64 × 64) ----------
  const NAV = {
    aprender: `<path d="M5 14c9-5 19-4 27 2 8-6 18-7 27-2v38c-9-4-19-3-27 3-8-6-18-7-27-3z" fill="#7b4bd1"/><path d="M9 11c8-3.5 16-2.5 23 2.5 7-5 15-6 23-2.500v35c-8-3-16-2-23 3-7-5-15-6-23-3z" fill="${PAPER}"/><path d="M32 14v34" stroke="${EDGE}" stroke-width="2.4"/>${suitAt('c', 12.5, 17, 15, INK)}${suitAt('d', 36.5, 17, 15, RED)}`,
    rotina: `<rect x="7" y="11" width="50" height="46" rx="9" fill="${PAPER}"/><path d="M7 25v-5a9 9 0 0 1 9-9h32a9 9 0 0 1 9 9v5z" fill="${RED}"/><path d="M20 6v10M44 6v10" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M20 41l8.5 8.500L45 33" fill="none" stroke="${GREEN}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
    treinar: `${card(7, 7, 30, 43, -14, 's')}${card(27, 7, 30, 43, 14, 'h')}${puck(32, 47, 14.5, GOLD, INK)}`,
    jornada: `<path d="M12 57C40 60 60 50 44 41S6 34 20 22 40 17 41 8" fill="none" stroke="#7b5140" stroke-width="11" stroke-linecap="round"/><path d="M12 57C40 60 60 50 44 41S6 34 20 22 40 17 41 8" fill="none" stroke="${GOLD}" stroke-width="2.4" stroke-dasharray="4.5 4.5"/>${puck(13, 53, 9.5, BLUE)}${puck(48, 42, 10, RED)}${puck(17, 27, 9, GREEN)}<path d="M42 1.500l4.3 8.9 9.7 1.2-7.1 6.7 1.8 9.7-8.7-4.8-8.7 4.8 1.8-9.7-7.1-6.7 9.7-1.200z" fill="${GOLD}" stroke="#8a5200" stroke-width="1.8" stroke-linejoin="round"/>`,
    evolucao: `${stackOf(6, 57, 3, 15, BLUE)}${stackOf(24.5, 57, 6, 15, RED)}${stackOf(43, 57, 9, 15, GOLD)}`,
    perfil: `<rect x="11" y="3" width="42" height="58" rx="7" fill="${PAPER}"/><rect x="15" y="7" width="34" height="50" rx="4" fill="none" stroke="${GOLD}" stroke-width="2"/><path d="M20 21l5.5 5L32 16l6.5 10 5.5-5-2.5 12h-19z" fill="${GOLD}" stroke="#c27c00" stroke-width="1.6" stroke-linejoin="round"/><path d="M19 52c0-9 6-13 13-13s13 4 13 13z" fill="${BLUE}"/><circle cx="32" cy="37" r="7" fill="#f0b98d"/>`,
  };
  const nav = (id) => `<svg class="navpic" viewBox="0 0 64 64" aria-hidden="true">${NAV[id]}</svg>`;

  // ---------- ícones de traço (24 × 24) ----------
  const I = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.500l4.5 4.500L19 7.5"/>', alert: '<path d="M12 6v7M12 17.500h.01"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.500V12l3 2"/>', chev: '<path d="M9 5l7 7-7 7"/>', back: '<path d="M15 5l-7 7 7 7"/>', down: '<path d="M5 9l7 7 7-7"/>',
    dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.6"/>', edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
    book: '<path d="M4 5c3-1.5 6-1 8 1 2-2 5-2.5 8-1v14c-3-1.5-6-1-8 1-2-2-5-2.5-8-1zM12 6v14"/>', target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>',
    cadeado: '<rect x="5" y="11" width="14" height="9.5" rx="2.5" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    coroa: '<path d="M4 18h16M4.5 15L3.5 7l5 4L12 5l3.5 6 5-4-1 8z" fill="currentColor" stroke-width="1.8"/>',
    save: '<path d="M7 4h10v16l-5-4-5 4z"/>', share: '<path d="M12 15V4M8 7.500L12 3.500l4 4M5 12v7h14v-7"/>', swap: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  };
  const icon = (id, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${I[id]}</svg>`;
  const flame = (cls = '') => `<svg class="flame ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 1.500c.8 4.2 6.8 6.7 6.8 13a7.3 7.3 0 0 1-14.6 0c0-3 1.4-5 3-6.5.3 2 1 3.2 2.2 3.900C9.6 7.6 10.5 4 12.5 1.500z" fill="#ff8a1f"/><path d="M12 12.500c2 1.5 3.3 2.9 3.3 5a3.3 3.3 0 0 1-6.6 0c0-2.1 1.6-3 3.3-5z" fill="#ffd84a"/></svg>`;

  // Emoji de naipe em texto: força a forma de texto (no iPhone ♥ e ♦ podem virar emoji colorido).
  const textSuits = (html) => String(html).replace(/([♠♥♦♣])\uFE0E?/g, '$1\uFE0E');

  return { SUIT, suit, suitAt, chip, CHIP_NAME, pic, PIC, nav, icon, flame, card, puck, stackOf, textSuits, C: { INK, RED, GREEN, BLUE, GOLD, PAPER, EDGE } };
})();
if (typeof module !== 'undefined') module.exports = Art;
