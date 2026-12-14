// Motion graphics, drawn on the caption layer: crisp, on top of the picture, animated by time.
import { clamp, lerp, ease, TAU, THREE } from '../kit.js';

const FONT = '"Baloo 2", "Carlito", "Adwaita Sans", "Segoe UI", sans-serif', INK = 'rgba(14,10,26,.92)', PAPER = '#fffaf0';
const pop = u => ease.spring(clamp(u / .55)), inOut = (t, a, b, out = .22) => ({ u: t - a, show: t >= a && t < b, gone: clamp((t - (b - out)) / out) });
const group = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export const GRAPHICS = ['title', 'number', 'list', 'bars', 'line', 'versus', 'label', 'ring', 'bubble', 'stamp', 'source', 'icon'];

/** Draw every graphic that is on at time t. find(target) gives a screen point { x, y } in 0..1, or null. */
export function drawGraphics(pen, W, H, t, items, find, accent = '#ffd66b') {
  const tall = H > W, S = Math.min(W, H) / 1080;
  for (const g of items) {
    const { u, show, gone } = inOut(t, g.from, g.to); if (!show) continue;
    const color = g.color || accent, X = (g.x ?? .5) * W, Y = (g.y ?? (tall ? .17 : .20)) * H;
    pen.save(); pen.globalAlpha = 1 - gone; pen.lineJoin = pen.lineCap = 'round'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
    const text = (s, x, y, size, fill = PAPER, o = {}) => { pen.font = `${o.weight || 800} ${size}px ${FONT}`; if (o.max) while (pen.measureText(s).width > o.max && size > 8) pen.font = `${o.weight || 800} ${--size}px ${FONT}`; pen.textAlign = o.align || 'center'; if (o.line !== 0) { pen.lineWidth = size * (o.line ?? .2); pen.strokeStyle = INK; pen.strokeText(s, x, y); } pen.fillStyle = fill; pen.fillText(s, x, y); return pen.measureText(s).width; };
    const card = (x, y, w, h, r = 28 * S, fill = INK) => { pen.fillStyle = fill; pen.beginPath(); pen.roundRect(x, y, w, h, r); pen.fill(); };
    const at = (x, y, k, f, turn = 0) => { if (k <= .001) return; pen.save(); pen.translate(x, y); pen.rotate(turn); pen.scale(k, k); f(); pen.restore(); };
    ({
      title: () => {
        const size = (g.size || 1) * (tall ? 118 : 104) * S, words = String(g.text).split(/\s+/), rows = [[]]; pen.font = `800 ${size}px ${FONT}`; const max = W * .86;
        for (const w of words) { const row = rows.at(-1); if (row.length && pen.measureText([...row, w].join(' ')).width > max) rows.push([w]); else row.push(w); }
        let n = 0; rows.forEach((row, i) => { const k = Math.min(1, max / pen.measureText(row.join(' ')).width), wide = pen.measureText(row.join(' ')).width * k; let x = X - wide / 2; for (const w of row) { pen.font = `800 ${size}px ${FONT}`; const ww = pen.measureText(w).width * k, space = pen.measureText(' ').width * k, hot = (g.hot || []).some(h => w.toLowerCase().replace(/\W/g, '') === h.toLowerCase().replace(/\W/g, '')); at(x + ww / 2, Y + i * size * 1.0, pop(u - n++ * .07) * k, () => text(w, 0, 0, size, hot ? color : PAPER)); x += ww + space; } });
      },
      number: () => {
        const e = ease.out(clamp(u / (g.over ?? 1.2))), v = lerp(g.start ?? 0, g.value, e), places = g.places ?? (Number.isInteger(g.value) ? 0 : 1), s = `${g.prefix || ''}${places ? v.toFixed(places) : group(v)}${g.suffix || ''}`;
        at(X, Y, pop(u) * (1 + .05 * Math.sin(Math.min(1, Math.max(0, u - (g.over ?? 1.2)) * 5) * Math.PI)), () => text(s, 0, 0, 210 * S * (g.size || 1), color, { max: W * .88, line: .16 })); if (g.label) at(X, Y + 150 * S * (g.size || 1), pop(u - .2), () => text(g.label, 0, 0, 62 * S, PAPER, { max: W * .84 }));
      },
      list: () => {
        const n = g.items.length, size = 64 * S, gap = 108 * S, w = W * (tall ? .80 : .46), gapT = g.step ?? Math.min(1.1, Math.max(.35, (g.to - g.from - .8) / n)); if (g.text) at(X, Y - gap * .9, pop(u), () => text(g.text, 0, 0, 74 * S, color, { max: w }));
        g.items.forEach((item, i) => { const k = pop(u - .15 - i * gapT); at(X, Y + i * gap, k, () => { card(-w / 2, -gap * .42, w, gap * .84); pen.fillStyle = color; pen.beginPath(); pen.arc(-w / 2 + 52 * S, 0, 27 * S, 0, TAU); pen.fill(); text(String(i + 1), -w / 2 + 52 * S, 2 * S, 38 * S, '#1a1424', { line: 0 }); text(String(item), -w / 2 + 102 * S, 2 * S, size, PAPER, { align: 'left', line: 0, max: w - 132 * S, weight: 700 }); }); });
      },
      bars: () => {
        const top = Math.max(...g.items.map(i => i.value)), w = W * (tall ? .80 : .50), gap = 124 * S; if (g.text) at(X, Y - gap * .8, pop(u), () => text(g.text, 0, 0, 70 * S, PAPER, { max: w }));
        g.items.forEach((item, i) => { const e = ease.out(clamp((u - .15 - i * .18) / .8)), y = Y + i * gap, best = item.hot ?? item.value === top; if (u < .1 + i * .18) return; text(item.label, X - w / 2, y - 32 * S, 44 * S, PAPER, { align: 'left', max: w * .7 }); card(X - w / 2, y, w, 42 * S, 21 * S, 'rgba(14,10,26,.6)'); card(X - w / 2, y, Math.max(42 * S, w * e * item.value / top), 42 * S, 21 * S, best ? color : '#9db4d8'); text(`${g.prefix || ''}${group(item.value * e)}${g.suffix || ''}`, X + w / 2, y - 32 * S, 44 * S, best ? color : PAPER, { align: 'right' }); });
      },
      line: () => {
        const w = W * (tall ? .80 : .50), h = 340 * S, x0 = X - w / 2, y0 = Y + h, v = g.values, lo = Math.min(0, ...v), hi = Math.max(...v), e = ease.inOut(clamp((u - .2) / (g.over ?? 1.6))); if (g.text) at(X, Y - 60 * S, pop(u), () => text(g.text, 0, 0, 66 * S, PAPER, { max: w })); card(x0 - 26 * S, Y - 6 * S, w + 52 * S, h + 40 * S);
        const p = i => [x0 + w * i / (v.length - 1), y0 - (v[i] - lo) / (hi - lo || 1) * h * .88], end = e * (v.length - 1); pen.strokeStyle = color; pen.lineWidth = 13 * S; pen.beginPath(); pen.moveTo(...p(0)); let tip = p(0); for (let i = 1; i < v.length; i++) { if (i <= end) { tip = p(i); pen.lineTo(...tip); } else { const k = end - (i - 1); if (k > 0) { const a = p(i - 1), b = p(i); tip = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; pen.lineTo(...tip); } break; } } pen.stroke(); pen.fillStyle = PAPER; pen.beginPath(); pen.arc(...tip, 17 * S, 0, TAU); pen.fill();
      },
      versus: () => { const w = W * (tall ? .40 : .26), h = 190 * S; [[-1, g.left], [1, g.right]].forEach(([s, side], i) => at(X + s * w * .56, Y, pop(u - i * .18), () => { const hot = g.hot === (s < 0 ? 'left' : 'right'); card(-w / 2, -h / 2, w, h, 30 * S, hot ? color : INK); const [a, b] = String(side).split('|'); text(a, 0, b ? -34 * S : 0, 66 * S, hot ? '#1a1424' : PAPER, { line: 0, max: w * .86 }); if (b) text(b, 0, 40 * S, 48 * S, hot ? '#1a1424' : color, { line: 0, max: w * .86 }); })); at(X, Y, pop(u - .3), () => { pen.fillStyle = '#e0424f'; pen.beginPath(); pen.arc(0, 0, 50 * S, 0, TAU); pen.fill(); text('vs', 0, 0, 48 * S, PAPER, { line: 0 }); }); },
      label: () => { const p = find(g.on); if (!p) return; const px = p.x * W, py = (p.r ? p.top + p.r * .25 : p.y) * H, side = g.side ?? (p.x < .5 ? 'right' : 'left'), size = 58 * S, dy = (g.lift ?? -.10) * H, e = ease.out(clamp(u / .3)); pen.font = `800 ${size}px ${FONT}`; const w = pen.measureText(g.text).width + 56 * S, h = 92 * S, cx = clamp(px + (side === 'left' ? -1 : side === 'right' ? 1 : 0) * .17 * W, w / 2 + .04 * W, W * .96 - w / 2), cy = clamp(py + dy, .06 * H, .92 * H); pen.strokeStyle = color; pen.lineWidth = 8 * S; pen.beginPath(); pen.moveTo(px, py); pen.lineTo(lerp(px, cx, e), lerp(py, cy, e)); pen.stroke(); pen.fillStyle = color; pen.beginPath(); pen.arc(px, py, 14 * S, 0, TAU); pen.fill(); at(cx, cy, pop(u - .2), () => { card(-w / 2, -h / 2, w, h, 26 * S); text(g.text, 0, 2 * S, size, PAPER, { line: 0 }); }); },
      ring: () => { const p = find(g.on); if (!p) return; const r = (g.size || 1) * Math.max(150 * S, (p.r || 0) * 1.2 * H), e = ease.out(clamp(u / .45)); pen.strokeStyle = color; pen.lineWidth = 15 * S; pen.beginPath(); pen.ellipse(p.x * W, p.y * H, r * 1.12, r, -.1, -1.4, -1.4 + TAU * 1.04 * e); pen.stroke(); },
      bubble: () => { const p = find(g.on); if (!p) return; const size = 62 * S; pen.font = `800 ${size}px ${FONT}`; const w = Math.min(W * .8, pen.measureText(g.text).width + 80 * S), h = 124 * S, cx = clamp(p.x * W, w / 2 + .04 * W, W * .96 - w / 2), cy = Math.max(.085 * H, (p.r ? p.top - .065 : p.y - .13) * H); at(cx, cy, pop(u), () => { pen.fillStyle = PAPER; pen.strokeStyle = INK; pen.lineWidth = 7 * S; pen.beginPath(); pen.roundRect(-w / 2, -h / 2, w, h, 52 * S); pen.stroke(); pen.fill(); const d = p.x * W - cx; pen.beginPath(); pen.moveTo(d - 22 * S, h / 2 - 4 * S); pen.lineTo(d, h / 2 + 46 * S); pen.lineTo(d + 22 * S, h / 2 - 4 * S); pen.fill(); text(g.text, 0, 2 * S, size, '#1a1424', { line: 0, max: w * .88 }); }); },
      stamp: () => { const k = u < .16 ? lerp(2.4, 1, ease.in(u / .16)) : 1; at(X, Y, k, () => { const size = 120 * S * (g.size || 1); pen.font = `800 ${size}px ${FONT}`; const w = Math.min(W * .84, pen.measureText(g.text).width + 80 * S), h = size * 1.45, c = g.color || '#e0424f'; card(-w / 2, -h / 2, w, h, 20 * S, 'rgba(255,250,240,.94)'); pen.strokeStyle = c; pen.lineWidth = 13 * S; pen.beginPath(); pen.roundRect(-w / 2 + 16 * S, -h / 2 + 16 * S, w - 32 * S, h - 32 * S, 12 * S); pen.stroke(); text(g.text, 0, 4 * S, size, c, { line: 0, max: w * .84 }); }, g.turn ?? -.09); },
      source: () => { const size = 30 * S; pen.font = `600 ${size}px ${FONT}`; const s = /^source/i.test(g.text) ? g.text : `Source: ${g.text}`, w = Math.min(W * .9, pen.measureText(s).width + 34 * S), y = H * (g.y ?? .045); card(W * .035, y - size, w, size * 1.9, 12 * S, 'rgba(14,10,26,.62)'); text(s, W * .035 + 17 * S, y, size, 'rgba(255,250,240,.92)', { align: 'left', line: 0, weight: 600, max: w - 30 * S }); },
      icon: () => { const r = 130 * S * (g.size || 1), good = g.name !== 'cross'; at(X, Y, pop(u), () => { pen.fillStyle = { check: '#37b26c', cross: '#e0424f' }[g.name] || color; pen.beginPath(); pen.arc(0, 0, r, 0, TAU); pen.fill(); pen.strokeStyle = PAPER; pen.lineWidth = r * .2; const e = ease.out(clamp((u - .15) / .25)); pen.beginPath(); if (g.name === 'check') { pen.moveTo(-r * .45, 0); pen.lineTo(lerp(-r * .45, -r * .1, Math.min(1, e * 2)), lerp(0, r * .36, Math.min(1, e * 2))); if (e > .5) pen.lineTo(lerp(-r * .1, r * .48, e * 2 - 1), lerp(r * .36, -r * .34, e * 2 - 1)); } else if (!good) { pen.moveTo(-r * .38, -r * .38); pen.lineTo(lerp(-r * .38, r * .38, e), lerp(-r * .38, r * .38, e)); pen.moveTo(r * .38, -r * .38); pen.lineTo(lerp(r * .38, -r * .38, e), lerp(-r * .38, r * .38, e)); } pen.stroke(); if (good && g.name !== 'check') text(g.text ?? '!', 0, 0, r * 1.3, '#1a1424', { line: 0 }); }); },
    }[g.kind] || (() => { throw new Error(`unknown graphic "${g.kind}"; there are: ${GRAPHICS.join(', ')}`); }))();
    pen.restore();
  }
}
const _p = new THREE.Vector3();
/** World point to screen fractions, or null when it is behind the camera. */
export function onScreen(camera, point) { _p.set(...point).project(camera); return _p.z < 1 ? { x: (_p.x + 1) / 2, y: (1 - _p.y) / 2 } : null; }
