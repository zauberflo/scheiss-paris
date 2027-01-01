/* Eigene Zeichnungen im Stil der Vorarlberger Jasskarten, alles als SVG. Reihenfolge der Farben: Eichel, Schelle, Herz, Laub. */
import { rank, suit, rankName, WELI } from './engine.js';

export const SUITS = ['Eichel', 'Schelle', 'Herz', 'Laub'];
const PIPS = [
  '<path d="M20 1.5v4" stroke="#1f6b26" stroke-width="2" stroke-linecap="round"/><ellipse cx="20" cy="17" rx="12.5" ry="12" fill="#f5d21c" stroke="#5a1a0e" stroke-width="1"/><path d="M20 5A12.5 12 0 0 1 20 29Z" fill="#d8261c"/><path d="M16 9c-2 2-3 5-3 8" stroke="#fff6b0" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M6.5 21C6 34 34 34 33.5 21Q20 27 6.5 21Z" fill="#2f9a38" stroke="#14501a" stroke-width="1"/><path d="M11 24l3 5M15 25l3 6M20 26v6M25 25l-3 6M29 24l-3 5" stroke="#14501a" stroke-width="1"/><path d="M20 32v6" stroke="#1f6b26" stroke-width="2.2" stroke-linecap="round"/>',
  '<path d="M17 6a3 3 0 1 1 6 0" stroke="#2a1a04" stroke-width="2" fill="none"/><circle cx="20" cy="22" r="13" fill="#f5d21c" stroke="#5a3a04" stroke-width="1"/><path d="M8.6 15.5A13 13 0 0 1 31.4 15.5Q20 12 8.6 15.5Z" fill="#2f9a38"/><path d="M7.3 19.5Q20 24.5 32.7 19.5L32.9 24.5Q20 29.5 7.1 24.5Z" fill="#d8261c"/><path d="M11 23.5l2-1.5M16 24.8l2-1.6M22 24.8l2-1.6M27 23.5l2-1.5" stroke="#1d1a14" stroke-width="1.6" stroke-linecap="round"/><path d="M9.3 29.5Q20 35 30.7 29.5A13 13 0 0 1 9.3 29.5Z" fill="#2f9a38"/><path d="M20 29.5v5" stroke="#1d1a14" stroke-width="2" stroke-linecap="round"/><circle cx="14.5" cy="12.5" r="2.2" fill="#fff" opacity=".55"/>',
  '<path fill="#e8282c" d="M20 35C5.5 25 3.5 15.5 8.5 10.5 12.5 6.5 18 8.5 20 13 22 8.5 27.5 6.5 31.5 10.5 36.5 15.5 34.5 25 20 35Z"/><path fill="#a3141a" d="M20 13C22 8.5 27.5 6.5 31.5 10.5 36.5 15.5 34.5 25 20 35Z"/>',
  '<path d="M20 28v10" stroke="#2a6e22" stroke-width="2.4" stroke-linecap="round"/><path fill="#6cc94a" d="M20 3C26 10 35 14 34 23 33 30 26 32 20 29 14 32 7 30 6 23 5 14 14 10 20 3Z"/><path fill="#2e8f2f" d="M20 3C26 10 35 14 34 23 33 30 26 32 20 29Z"/><path fill="none" stroke="#14501a" stroke-width="1.2" d="M20 3C26 10 35 14 34 23 33 30 26 32 20 29 14 32 7 30 6 23 5 14 14 10 20 3Z"/><path d="M20 7v22" stroke="#14501a" stroke-width="1.3"/>'
];
/* Einmal in die Seite legen, die Karten verweisen darauf */
export const sprite = () => '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + PIPS.map((p, i) => '<symbol id="f' + i + '" viewBox="0 0 40 40">' + p + '</symbol>').join('') + '</svg>';
const pip = (s, x, y, w) => '<use href="#f' + s + '" x="' + (x - w / 2) + '" y="' + (y - w / 2) + '" width="' + w + '" height="' + w + '"/>';

/* Mitte der Farbzeichen je Rang (Sechser bis Zehner und Ass) */
const L = 39, R = 73, M = 56;
const AT = [
  [[L, 32], [R, 32], [L, 74], [R, 74], [L, 116], [R, 116]],
  [[L, 32], [R, 32], [M, 53], [L, 74], [R, 74], [L, 116], [R, 116]],
  [[L, 32], [R, 32], [M, 53], [L, 74], [R, 74], [M, 95], [L, 116], [R, 116]],
  [[L, 27], [R, 27], [L, 57], [R, 57], [M, 75], [L, 93], [R, 93], [L, 123], [R, 123]],
  [[L, 27], [R, 27], [M, 42], [L, 57], [R, 57], [L, 93], [R, 93], [M, 108], [L, 123], [R, 123]]
];
const INK = '#1d1a14', SKIN = '#f6cfa8', o = ' stroke="' + INK + '" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"';
/* Rock, Besatz, Haar je Farbe */
const COAT = [['#2f8a3a', '#f0c81e', '#7a4316'], ['#d8301f', '#f0c81e', '#2c2018'], ['#2b62ad', '#e8e0cc', '#c98a2b'], ['#7a3d8c', '#8fcf3a', '#8f8a80']];
const ground = '<path d="M7 140q22-9 43-3t43-3v9H7z" fill="#8fcf3a"/><path d="M7 142h86v3a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z" fill="#e2c13a"/>';

function face(hair, beard) {
  return '<path d="M44 52q-3 14 2 18h20q5-4 2-18z" fill="' + hair + '"' + o + '/><path d="M47 48h18v12q0 10-9 10t-9-10z" fill="' + SKIN + '"' + o + '/>' +
    (beard ? '<path d="M47 59q0 19 9 21 9-2 9-21-4 4-5 2-4-2-8 0-1 2-5-2z" fill="' + hair + '"' + o + '/>' : '<path d="M51 63q5-3 5 0 0-3 5 0" fill="none" stroke="' + hair + '" stroke-width="2.4" stroke-linecap="round"/>') +
    '<circle cx="52.500" cy="55" r="1.200" fill="' + INK + '"/><circle cx="59.500" cy="55" r="1.200" fill="' + INK + '"/><path d="M56 55v4" stroke="' + INK + '" fill="none"/><path d="M53.500 65.500h5" stroke="#b03a2e" stroke-width="1.300"/>';
}
/* König: Krone, langer Mantel, Zepter. Farbzeichen links und rechts oben. */
function king(s) {
  const [a, b, h] = COAT[s];
  return '<path d="M40 76q16-7 32 0l12 64H28z" fill="' + a + '"' + o + '/><path d="M51 74h10l4 66H47z" fill="' + b + '"' + o + '/><path d="M56 84v50" stroke="' + INK + '" stroke-width="2" stroke-dasharray=".1 9" stroke-linecap="round"/>' +
    '<path d="M36 80q20 14 40 0l2 9q-22 14-44 0z" fill="#fffdf7"' + o + '/><path d="M42 89v3M50 92v3M62 92v3M70 89v3" stroke="' + INK + '" stroke-width="1.600"/>' +
    '<path d="M36 90q-8 12 0 22l9 1" fill="none" stroke="' + INK + '" stroke-width="10.200" stroke-linecap="round"/><path d="M36 90q-8 12 0 22l9 1" fill="none" stroke="' + a + '" stroke-width="8" stroke-linecap="round"/><circle cx="47" cy="113" r="4.300" fill="' + SKIN + '"' + o + '/>' +
    '<path d="M81 74v58" stroke="#8a5a10" stroke-width="3"/><circle cx="81" cy="71" r="5" fill="#f0c81e"' + o + '/><path d="M76 90q8 10 5 18" fill="none" stroke="' + INK + '" stroke-width="10.200" stroke-linecap="round"/><path d="M76 90q8 10 5 18" fill="none" stroke="' + a + '" stroke-width="8" stroke-linecap="round"/><circle cx="81" cy="110" r="4.300" fill="' + SKIN + '"' + o + '/>' +
    face(h, true) + '<path d="M43 49l-3-17 8 7 8-11 8 11 8-7-3 17q-13-4-26 0z" fill="#f0c81e"' + o + '/><path d="M44 45q12-4 24 0" fill="none" stroke="#d8301f" stroke-width="2"/><circle cx="56" cy="37" r="2" fill="#d8301f"/>' +
    pip(s, 82, 23, 24);
}
/* Ober und Unter: Wams, Hose, Stiefel. Der Ober hält sein Farbzeichen oben, beim Unter hängt es unten. */
function man(s, ober) {
  const [a, b, h] = COAT[s], arm = p => '<path d="' + p + '" fill="none" stroke="' + INK + '" stroke-width="10.200" stroke-linecap="round" stroke-linejoin="round"/><path d="' + p + '" fill="none" stroke="' + a + '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>';
  const hand = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="4.300" fill="' + SKIN + '"' + o + '/>';
  const hat = ober
    ? '<path d="M37 49q19-8 38 0 2-5-7-6l-2-11q-10-5-20 0l-2 11q-9 1-7 6z" fill="' + a + '"' + o + '/><path d="M45 42q11-3 22 0" fill="none" stroke="' + b + '" stroke-width="3"/><path d="M66 40q12-6 11-20-11 5-13 18z" fill="#fffdf7"' + o + '/>'
    : '<path d="M43 49q-2-15 13-15t13 15q-13-5-26 0z" fill="' + b + '"' + o + '/><path d="M42 50q14-6 28 0" fill="none" stroke="' + a + '" stroke-width="4" stroke-linecap="round"/>';
  return '<path d="M46 108h9l-1 27h-9zM57 108h9l1 27h-9z" fill="' + b + '"' + o + '/><path d="M45 124h10v15H38q0-5 7-6zM57 124h10v9q7 1 7 6H57z" fill="#5a3616"' + o + '/>' +
    '<path d="M42 76q14-6 28 0l3 37q-17 6-34 0z" fill="' + a + '"' + o + '/><path d="M56 76v38" stroke="' + INK + '"/><path d="M52 82h8M52 89h8" stroke="' + b + '" stroke-width="2.200" stroke-linecap="round"/><path d="M41 100q15 5 30 0" fill="none" stroke="' + INK + '" stroke-width="5"/><path d="M41 100q15 5 30 0" fill="none" stroke="#e2c13a" stroke-width="3"/>' +
    face(h, false) + '<path d="M46 74q10 7 20 0l2 5q-12 8-24 0z" fill="#fffdf7"' + o + '/>' + hat +
    (ober
      ? '<path d="M33 66v72" stroke="#8a5a10" stroke-width="2.600"/><path d="M33 56l-5 10 5 5 5-5z" fill="#cfd4d6"' + o + '/>' + arm('M43 81L36 92l-3 5') + hand(33, 99) + arm('M69 81l11-9 2-12') + hand(82, 57) + pip(s, 82, 42, 27)
      : arm('M43 81L34 94l8 9') + hand(43, 104) + arm('M69 81l10 9 2 11') + hand(81, 104) + '<path d="M81 107v8" stroke="' + INK + '" stroke-width="1.300"/>' + pip(s, 81, 122, 27));
}
const PIG = '<g transform="translate(28 104) scale(.72)"><path d="M18 28v12M26 29v11M46 29v11M54 28v12" stroke="#9a5a52" stroke-width="5" stroke-linecap="round"/><ellipse cx="36" cy="20" rx="25" ry="14" fill="#f2b8b0" stroke="#9a5a52" stroke-width="1.500"/><path d="M58 6l2-8 6 8z" fill="#e89a90" stroke="#9a5a52" stroke-width="1.500"/><circle cx="64" cy="15" r="10.500" fill="#f2b8b0" stroke="#9a5a52" stroke-width="1.500"/><ellipse cx="73" cy="17" rx="4" ry="5" fill="#e89a90" stroke="#9a5a52" stroke-width="1.500"/><circle cx="64" cy="12" r="1.500" fill="#1d1a14"/><path d="M11 17c-7-3-7 6-2 5" stroke="#9a5a52" stroke-width="2" fill="none"/></g>';

const index = c => ['6', '7', '8', '9', '10', 'U', 'O', 'K', 'A'][rank(c)];
export const cardName = c => c === WELI ? 'Weli (Schellen-Sechser)' : ['Eichel', 'Schellen', 'Herz', 'Laub'][suit(c)] + '-' + rankName(rank(c));
/* In der großen Ansicht: nur Rang und Farbe, so groß, dass beides auch im Fächer ganz zu sehen ist */
const grossSvg = c => { const s = suit(c), weli = c === WELI;
  return '<svg viewBox="0 0 100 156" aria-hidden="true"><rect x=".7" y=".7" width="98.600" height="154.600" rx="9" fill="#fffef9" stroke="#5d5644" stroke-width="2"/>' +
    '<text x="25" y="43" text-anchor="middle" font-family="Alfa Slab One,Georgia,serif" font-size="46"' + (rank(c) === 4 ? ' textLength="42" lengthAdjust="spacingAndGlyphs"' : '') + ' fill="' + (s === 2 || s === 1 ? '#b3241f' : '#1d4a20') + '">' + index(c) + '</text>' + pip(s, 25, 69, 42) + pip(s, 62, 116, 62) +
    (weli ? '<text x="73" y="40" text-anchor="middle" font-family="Alfa Slab One,Georgia,serif" font-size="16" textLength="42" lengthAdjust="spacingAndGlyphs" fill="#b3241f">WELI</text>' : '') + '</svg>'; };
export function cardSvg(c) {
  if (document.documentElement.hasAttribute('data-gross')) return grossSvg(c);
  const s = suit(c), r = rank(c), weli = c === WELI;
  const art = r < 5 ? AT[r].map(([x, y]) => pip(s, x, y + 4, r === 0 ? 31 : 26)).join('')
    : r === 8 ? pip(s, 56, 38, 42) + pip(s, 56, 81, 42) + ground + (s === 1 ? PIG : '')
    : ground + (r === 7 ? king(s) : man(s, r === 6));
  return '<svg viewBox="0 0 100 156" aria-hidden="true"><rect x=".7" y=".7" width="98.600" height="154.600" rx="9" fill="#fffef9" stroke="#b9ae93" stroke-width="1.400"/><rect x="5.500" y="5.500" width="89" height="145" rx="5" fill="none" stroke="' + INK + '" stroke-opacity=".55"/>' + art +
    (weli ? '<path d="M27 50h58l-5 7 5 7H27l5-7z" fill="#fffdf7"' + o + '/><text x="56" y="62" text-anchor="middle" font-family="Alfa Slab One,Georgia,serif" font-size="13" letter-spacing="1" fill="#c8302c">WELI</text>' : '') +
    '<text x="17" y="27" text-anchor="middle" font-family="Alfa Slab One,Georgia,serif" font-size="' + (r === 4 ? 17 : 21) + '"' + (r === 4 ? ' textLength="19" lengthAdjust="spacingAndGlyphs"' : '') + ' fill="' + (s === 2 || s === 1 ? '#b3241f' : '#1d4a20') + '">' + index(c) + '</text>' + pip(s, 17, 40, 17) + '</svg>';
}
/* Kleine Karte, nur Rang und Farbe, damit man sie auch in Fingernagelgröße lesen kann */
export const miniSvg = c => '<svg viewBox="0 0 24 34" aria-hidden="true"><rect x=".6" y=".6" width="22.800" height="32.800" rx="3.500" fill="#fffef9" stroke="#8d8468" stroke-width="1.200"/><text x="12" y="15" text-anchor="middle" font-family="Alfa Slab One,Georgia,serif" font-size="13"' + (rank(c) === 4 ? ' textLength="17" lengthAdjust="spacingAndGlyphs"' : '') + ' fill="' + (suit(c) === 1 || suit(c) === 2 ? '#b3241f' : '#1d4a20') + '">' + index(c) + '</text>' + pip(suit(c), 12, 24.500, 15) + '</svg>';
/* Rückseite für verdeckte Karten */
export const backSvg = '<svg viewBox="0 0 100 156" aria-hidden="true"><defs><pattern id="rs" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#a8261f"/><path d="M0 7h14M7 0v14" stroke="#f0c81e" stroke-width="1.600"/></pattern></defs><rect x=".7" y=".7" width="98.600" height="154.600" rx="9" fill="#fffef9" stroke="#b9ae93" stroke-width="1.400"/><rect x="7" y="7" width="86" height="142" rx="5" fill="url(#rs)"/></svg>';
