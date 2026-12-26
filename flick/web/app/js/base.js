// The few small tools every screen uses. No framework: the server sends whole states, and each screen updates what differs.

export const $ = (s, at = document) => at.querySelector(s);

/** h('button.main', { onclick }, 'Make film') */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.'), el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (props && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k in el && !['list', 'form', 'role'].includes(k) && !k.includes('-')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false));
  return el;
}

/** Redraw a part of the page only when what it shows has changed, so focus, scroll and typing survive. */
export function redraw(el, key, draw) {
  key = JSON.stringify(key) ?? '';
  if (el.drawn === key) return false;
  el.drawn = key;
  el.replaceChildren(...[draw()].flat(9).filter(Boolean));
  return true;
}

const PATHS = {
  plus: 'M12 5v14M5 12h14', gear: 'M4 7.5h8M18 7.5h2M15 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM4 16.5h2M12 16.5h8M9 14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z', down: 'm6 9.5 6 6 6-6', check: 'm5 12.5 4.5 4.5L19 7.5',
  close: 'm6 6 12 12M18 6 6 18', play: 'M8 5.2v13.6L19 12 8 5.2Z', pause: 'M8.5 5.5v13M15.5 5.5v13', sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM16 9.5l5 5M21 9.5l-5 5',
  full: 'M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15', save: 'M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14', undo: 'M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3', more: 'M5.5 12h.01M12 12h.01M18.5 12h.01', stop: 'M7 7h10v10H7z',
  send: 'M12 19V5M6 11l6-6 6 6', pen: 'm14.5 5.5 4 4L8 20H4v-4L14.5 5.5Z', trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5', shuffle: 'M3.5 7H7c5 0 5 10 10 10h3.5M3.5 17H7c1.8 0 3-1.3 3.9-3M13.2 10c.9-1.7 2-3 3.8-3h3.5M18 4.5 20.5 7 18 9.5M18 14.5 20.5 17 18 19.5',
  copy: 'M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9', search: 'M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM15 15l5 5', menu: 'M4.5 7h15M4.5 12h15M4.5 17h15', out: 'M14 4.5h5.5V10M19 5l-8.5 8.5M10 5.5H4.5v14h14V14', wand: 'm5 19 9.5-9.5M16.5 4v3M15 5.5h3M19.5 11v3M18 12.5h3M9 4.5v2M8 5.5h2',
  clock: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM12 8v4.3l3 1.8', bulb: 'M9 18.5h6M10 21h4M8.7 15.5a6 6 0 1 1 6.6 0c-.5.4-.8.9-.8 1.5h-5c0-.6-.3-1.1-.8-1.5Z', film: 'M4.5 5h15v14h-15zM8.5 5v14M15.5 5v14M4.5 9.7h4M4.5 14.3h4M15.5 9.7h4M15.5 14.3h4', key: 'M8 11.5a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4ZM10.7 12.6 19 4.5M15.5 8l3 3', tall: 'M8.5 4h7v16h-7z', wide: 'M4 8h16v8H4z', square: 'M6 6h12v12H6z',
};
export function icon(name, size = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: name === 'play' || name === 'stop' ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': name === 'more' ? 3 : 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATHS[name]); s.append(p);
  return s;
}

// ------------------------------------------------------------------ the server

const token = $('meta[name=flick]').content;
async function read(reply) {
  const body = await reply.json().catch(() => ({ error: 'Flick sent something that could not be read' }));
  if (!reply.ok) throw new Error(body.error || 'that did not work');
  return body;
}
const lost = () => { throw new Error('Flick is not running. Start it again with: python -m flick web'); };
export const ask = (what, query = {}) => fetch(`/api/${what}?${new URLSearchParams(query)}`).catch(lost).then(read);
export const act = (what, body = {}) => fetch(`/api/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Flick': token }, body: JSON.stringify(body) }).catch(lost).then(read);
/** The same, for a click: a problem becomes a message instead of an exception. */
export const tap = (what, body, then) => act(what, body).then(r => { then?.(r); return r; }, e => { toast(sentence(e.message), { bad: true }); });

export const store = { state: null, live: null, signIn: null, choices: null, online: true };
const ears = new Set();
export const listen = f => { ears.add(f); return () => ears.delete(f); };
const tell = kind => { for (const f of [...ears]) f(kind); };
export function connect() {
  const source = new EventSource('/api/events'), hear = (name, go) => source.addEventListener(name, e => { go(JSON.parse(e.data)); tell(name); });
  hear('state', x => { store.state = x; }); hear('live', x => { store.live = x; }); hear('film', () => {}); hear('sign_in', x => { store.signIn = x; });
  source.onopen = () => { if (!store.online) { store.online = true; tell('online'); } };
  source.onerror = () => { if (store.online) { store.online = false; tell('online'); } if (source.readyState === 2) setTimeout(() => location.reload(), 4000); };
}

// ------------------------------------------------------------------ words

export const sentence = s => { s = String(s || '').trim(); return s && s[0].toUpperCase() + s.slice(1) + (/[.!?…”:)]$/.test(s) ? '' : '.'); };
/** Rounded the way people say it. */
export function time(s) {
  s = Math.max(0, Math.round(s)); if (s < 60) return `${s} s`;
  if (s > 120) s = 5 * Math.round(s / 5);
  return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
}
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function ago(t) {
  const m = (Date.now() / 1000 - t) / 60;
  return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 24 * 60 ? `${Math.floor(m / 60)} h ago` : new Date(t * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
/** Bold, code, lists and paragraphs: what an agent's answer uses. Built as nodes, so nothing in it can run. */
export function prose(text) {
  const inline = s => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map(x => x.startsWith('**') && x.length > 4 ? h('strong', x.slice(2, -2)) : x.startsWith('`') && x.length > 2 ? h('code', x.slice(1, -1)) : x);
  const out = []; let list = null;
  for (const line of text.split('\n')) {
    const item = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (item) { if (!list) out.push(list = h('ul')); list.append(h('li', inline(item[1]))); } else { list = null; if (line.trim()) out.push(h('p', inline(line.replace(/^#+\s*/, '')))); }
  }
  return out;
}

// ------------------------------------------------------------------ small parts

export function toast(text, { bad = false, action = null, seconds = 7 } = {}) {
  const el = h(`div.toast${bad ? '.bad' : ''}`, h('span', text), action && h('button.quiet', { onclick: () => { action.go(); el.remove(); } }, action.label), h('button.round', { 'aria-label': 'Close', onclick: () => el.remove() }, icon('close', 16)));
  $('#toasts').append(el); setTimeout(() => el.remove(), seconds * 1000 + (bad ? 5000 : 0));
}

/** A panel that opens from a button. The browser closes it on Escape or a click elsewhere, and gives the focus back. */
export function popover(button, draw, { label, size = '' } = {}) {
  const panel = h(`div.panel${size && '.' + size}`, { popover: 'auto', role: 'dialog', 'aria-label': label });
  button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false'); button.popoverTargetElement = panel;
  // On the side of the button with room for it, never over the button; what does not fit scrolls inside.
  const place = () => {
    panel.style.maxHeight = ''; const b = button.getBoundingClientRect(), p = panel.getBoundingClientRect(), gap = 8, under = innerHeight - b.bottom - gap * 2, over = b.top - gap * 2, up = p.height > under && over > under;
    panel.style.maxHeight = `${up ? over : under}px`; panel.style.left = `${Math.max(gap, Math.min(b.left, innerWidth - p.width - gap))}px`;
    panel.style.top = up ? 'auto' : `${b.bottom + gap}px`; panel.style.bottom = up ? `${innerHeight - b.top + gap}px` : 'auto';
  };
  panel.addEventListener('focusout', e => { if (e.relatedTarget && e.relatedTarget !== button && !panel.contains(e.relatedTarget)) panel.hidePopover(); });
  panel.addEventListener('beforetoggle', e => { if (e.newState === 'open') panel.replaceChildren(...[draw({ close: () => panel.hidePopover() })].flat(9).filter(Boolean)); });
  panel.addEventListener('toggle', e => { const open = e.newState === 'open'; button.setAttribute('aria-expanded', String(open)); if (open) { place(); (panel.querySelector('[autofocus], :checked') || panel.querySelector('button, input'))?.focus({ preventScroll: true }); addEventListener('resize', place); } else removeEventListener('resize', place); });
  button.after(panel);
  return panel;
}

let names = 0;
/** One choice out of a few, always visible. */
export function segments(label, rows, now, change, { column = false } = {}) {
  const name = `s${++names}`;
  return h(`fieldset.segments${column ? '.column' : ''}`, h('legend', label), h('div', rows.map(r => h('label', h('input', { type: 'radio', name, value: r.id ?? '', checked: (r.id ?? null) === (now ?? null), onchange: () => change(r.id) }), r.icon && icon(r.icon), r.picture && h('img', { src: r.picture, alt: '', width: 90, height: 68 }), h('span', h('b', r.label), r.about && h('small', r.about)), icon('check', 16)))));
}
export const toggle = (label, about, on, change) => h('label.toggle', h('span', h('b', label), about && h('small', about)), h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: e => change(e.target.checked) }));
export const fold = (label, ...kids) => h('details', h('summary', label, icon('down', 16)), kids);
export const bar = percent => h('div.bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(percent), 'aria-label': 'Progress' }, h('i', { style: { width: `${percent}%` } }));
/** Grows with what is typed in it. */
export function field(props, send) {
  const el = h('textarea', { rows: 1, ...props, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } } });
  el.fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
  el.addEventListener('input', el.fit); requestAnimationFrame(el.fit);
  return el;
}
export const picture = (f, at) => `/film/${f.name}/picture?v=${f.video}${at === undefined ? '' : `&at=${at.toFixed(2)}`}`;
export const poster = f => !f.pictured ? h('img.none', { src: '/app/pip/idle.webp', alt: '' }) : h('img', { src: picture(f), alt: '', loading: 'lazy', onerror: e => { e.target.src = '/app/pip/idle.webp'; e.target.className = 'none'; } });
