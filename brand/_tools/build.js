// Builds the zeroed logo files and app icons from one geometry.
// node build.js  ->  writes into ../logo and ../icons
const fs = require('fs');
const path = require('path');
const opentype = require('opentype.js');
const { Resvg } = require('@resvg/resvg-js');

const C = { ink: '#0B0B0F', paper: '#F5F4EF', cobalt: '#2B4BFF' };
const OUT_LOGO = path.join(__dirname, '..', 'logo');
const OUT_ICONS = path.join(__dirname, '..', 'icons');
fs.mkdirSync(OUT_LOGO, { recursive: true });
fs.mkdirSync(OUT_ICONS, { recursive: true });

// Mark: two half rings, 6 units apart, in a 100 unit box.
// Outer radius 37.5, inner 22.5 (a 15 unit stroke). Extent x 9.5..90.5, y 12.5..87.5.
const R1 = 37.5, R2 = 22.5, CY = 50;
const left = (cx) => `M${cx} ${CY - R1}A${R1} ${R1} 0 0 0 ${cx} ${CY + R1}L${cx} ${CY + R2}A${R2} ${R2} 0 0 1 ${cx} ${CY - R2}Z`;
const right = (cx) => `M${cx} ${CY - R1}A${R1} ${R1} 0 0 1 ${cx} ${CY + R1}L${cx} ${CY + R2}A${R2} ${R2} 0 0 0 ${cx} ${CY - R2}Z`;
const MARK = { x: 9.5, y: 12.5, w: 81, h: 75 };
const markPaths = (a, b, t = '') =>
  `<g${t ? ` transform="${t}"` : ''}><path d="${left(47)}" fill="${a}"/><path d="${right(53)}" fill="${b}"/></g>`;

// Wordmark: Inter Tight ExtraBold, lowercase, tracked -0.01em, as outlines.
const fontBuf = fs.readFileSync(require.resolve('@fontsource/inter-tight/files/inter-tight-latin-800-normal.woff'));
const font = opentype.parse(fontBuf.buffer.slice(fontBuf.byteOffset, fontBuf.byteOffset + fontBuf.length));
function wordPath(text, size, tracking) {
  let x = 0, d = '';
  const glyphs = font.stringToGlyphs(text);
  glyphs.forEach((g, i) => {
    d += g.getPath(x, 0, size).toPathData(2);
    const kern = i < glyphs.length - 1 ? font.getKerningValue(g, glyphs[i + 1]) : 0;
    x += (g.advanceWidth + kern) * size / font.unitsPerEm + tracking * size;
  });
  const tmp = font.getPath(text, 0, 0, size, { kerning: true, letterSpacing: tracking });
  return { d, bbox: tmp.getBoundingBox() };
}
const W = wordPath('zeroed', 100, -0.01);
// opentype letterSpacing and our tracking match, so the bbox is valid for our path.
const wb = W.bbox; // y is negative above the baseline
const textH = -wb.y1; // top of the "d" to the baseline

function svg(w, h, body, bg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    (bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : '') + body + '</svg>\n';
}
function write(name, s) { fs.writeFileSync(path.join(OUT_LOGO, name), s); }

// Mark alone, cropped to its extent with a small margin.
const pad = 4;
const markOnly = (a, b) => svg(MARK.w + pad * 2, MARK.h + pad * 2,
  markPaths(a, b, `translate(${pad - MARK.x} ${pad - MARK.y})`));
write('zeroed-mark.svg', markOnly(C.ink, C.cobalt));
write('zeroed-mark-reversed.svg', markOnly(C.paper, C.cobalt));
write('zeroed-mark-black.svg', markOnly(C.ink, C.ink));
write('zeroed-mark-white.svg', markOnly('#FFFFFF', '#FFFFFF'));

// Lockup: mark height matches the wordmark's full height, gap 0.32 of that.
function lockup(markA, markB, textFill, bg) {
  const s = textH / MARK.h;
  const gap = textH * 0.32;
  const textX = MARK.w * s + gap - wb.x1;
  const m = 24;
  const w = MARK.w * s + gap + (wb.x2 - wb.x1) + m * 2;
  const h = textH + m * 2;
  const body =
    markPaths(markA, markB, `translate(${m} ${m}) scale(${s}) translate(${-MARK.x} ${-MARK.y})`) +
    `<path transform="translate(${m + textX} ${m + textH})" d="${W.d}" fill="${textFill}"/>`;
  return svg(Math.ceil(w), Math.ceil(h), body, bg);
}
write('zeroed-lockup.svg', lockup(C.ink, C.cobalt, C.ink));
write('zeroed-lockup-reversed.svg', lockup(C.paper, C.cobalt, C.paper));
write('zeroed-lockup-on-cobalt.svg', lockup(C.paper, C.ink, C.paper));
write('zeroed-lockup-black.svg', lockup(C.ink, C.ink, C.ink));
write('zeroed-lockup-white.svg', lockup('#FFFFFF', '#FFFFFF', '#FFFFFF'));
const wm = (fill) => svg(Math.ceil(wb.x2 - wb.x1 + 48), Math.ceil(textH + 48),
  `<path transform="translate(${24 - wb.x1} ${24 + textH})" d="${W.d}" fill="${fill}"/>`);
write('zeroed-wordmark.svg', wm(C.ink));
write('zeroed-wordmark-reversed.svg', wm(C.paper));

// Icons. `fill` is the share of the canvas the mark's width takes.
function icon(size, { bg, a = C.paper, b = C.cobalt, fill = 0.6, radius = 0 }) {
  const s = (size * fill) / MARK.w;
  const tx = (size - MARK.w * s) / 2, ty = (size - MARK.h * s) / 2;
  const back = bg ? `<rect width="${size}" height="${size}" rx="${radius * size}" fill="${bg}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${back}` +
    markPaths(a, b, `translate(${tx} ${ty}) scale(${s}) translate(${-MARK.x} ${-MARK.y})`) + '</svg>\n';
}
function png(name, s, size) {
  const out = new Resvg(s, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.writeFileSync(path.join(OUT_ICONS, name), out);
}
const squareInk = (n, fill = 0.6) => icon(n, { bg: C.ink, fill });

// iOS: one 1024 square, no transparency, no rounding (iOS rounds it).
png('ios-app-icon-1024.png', squareInk(1024), 1024);
// Android adaptive icon: 108dp canvas, keep the mark inside the 66dp safe circle.
png('android-adaptive-foreground-432.png', icon(432, { fill: 0.42 }), 432);
png('android-adaptive-background-432.png', svg(432, 432, '', C.ink), 432);
png('android-adaptive-monochrome-432.png', icon(432, { a: '#FFFFFF', b: '#FFFFFF', fill: 0.42 }), 432);
// Google Play listing icon: 512 square, Play applies the mask.
png('play-store-512.png', squareInk(512), 512);
// Web.
png('favicon-16.png', squareInk(16, 0.78), 16);
png('favicon-32.png', squareInk(32, 0.74), 32);
png('apple-touch-icon-180.png', squareInk(180), 180);
png('pwa-192.png', squareInk(192), 192);
png('pwa-512.png', squareInk(512), 512);
png('pwa-maskable-512.png', squareInk(512, 0.46), 512);
fs.writeFileSync(path.join(OUT_ICONS, 'favicon.svg'), icon(64, { bg: C.ink, fill: 0.74, radius: 0.22 }));
// Social share image 1200x630: lockup on ink.
const lock = lockup(C.paper, C.cobalt, C.paper);
const lw = +lock.match(/width="(\d+)"/)[1], lh = +lock.match(/height="(\d+)"/)[1];
const sc = 760 / lw;
const inner = lock.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
png('og-1200x630.png', svg(1200, 630,
  `<g transform="translate(${(1200 - lw * sc) / 2} ${(630 - lh * sc) / 2}) scale(${sc})">${inner}</g>`, C.ink), 1200);
// Lockup previews as PNG too, for slides and docs.
png('lockup-2000.png', lock.replace('<svg ', '<svg style="background:#0B0B0F" '), 2000);
png('lockup-light-2000.png', lockup(C.ink, C.cobalt, C.ink, '#FFFFFF'), 2000);

console.log('text height', textH.toFixed(1), 'files:', fs.readdirSync(OUT_LOGO).length, 'svg,', fs.readdirSync(OUT_ICONS).length, 'icons');
