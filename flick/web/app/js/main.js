// Puts the screens together: which one is open, the rail of films, and what happens when a piece of work ends.
import { h, $, ask, store, listen, connect, redraw, icon, toast, sentence, clock, poster, bar, popover, time } from './base.js';
import { Pip } from './pip.js';
import home, { setDraft, setTrouble } from './home.js';
import making, { headline } from './making.js';
import film from './film.js';
import settings from './settings.js';
import { picker, brain } from './picker.js';

const main = $('#main'), rail = $('#rail'), top = $('#top');
let view = null, open = '', ended = null;

function route() {
  const [page, name] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), live = store.live, waiting = store.state.queue.some(j => j.kind === 'make' && !j.film);
  if (page === 'film' && name) return live?.kind === 'make' && live.film === name ? ['making', ''] : ['film', name];
  if (page === 'making') return live?.kind === 'make' ? ['making', ''] : live?.film && !waiting ? ['film', live.film] : waiting || live ? ['waiting', ''] : ['home', ''];
  return page === 'settings' ? ['settings', name || ''] : ['home', ''];
}
function go() {
  if (!store.state || !store.choices) return;
  const [page, name] = route(), key = `${page}/${name}`;
  if (key === open) return;
  view?.leave?.(); open = key; document.title = 'Flick'; document.body.classList.remove('rail-open');
  view = { home, making, film, settings, waiting }[page](main, name); if (page !== 'home') main.focus({ preventScroll: true }); main.scrollTop = 0;
  view.update?.('state'); draw();
}
function waiting(el) {
  const list = h('div'); el.replaceChildren(h('div.empty', new Pip('idle').el, h('h1', 'Your film is next'), h('p', 'It starts when the work before it is done.'), list));
  return { update() { redraw(list, store.state.queue.filter(j => j.kind === 'make'), () => store.state.queue.filter(j => j.kind === 'make').map(j => h('div.waiting', h('span', j.text), h('button.quiet', { onclick: () => import('./base.js').then(b => b.tap('forget', { job: j.id }, r => { setDraft(r.text); location.hash = '#/'; })) }, 'Take it back')))); } };
}

// ------------------------------------------------------------------ the rail

const films = h('div.list'), now = h('div'), foot = h('footer'), find = h('input', { type: 'search', placeholder: 'Find a film', 'aria-label': 'Find a film', hidden: true, oninput: () => draw() });
const model = h('button.foot', h('span', h('b'), h('small')), icon('down', 18)), usage = h('div.usage');
rail.append(h('a.logo', { href: '#/' }, 'Flick'), h('a.new', { href: '#/', onclick: () => requestAnimationFrame(() => $('#idea')?.focus()) }, icon('plus', 18), 'New film'), now, find, films, foot);
foot.append(usage, h('div.row', model, h('a.round', { href: '#/settings', 'aria-label': 'Settings', title: 'Settings' }, icon('gear'))));
top.append(h('button.round', { 'aria-label': 'Films', onclick: () => document.body.classList.toggle('rail-open') }, icon('menu')), h('a.logo', { href: '#/' }, 'Flick'));

function draw() {
  const s = store.state, live = store.live; if (!s) return;
  const root = document.documentElement; root.dataset.backdrop = s.prefs.backdrop; root.classList.toggle('alone', !s.prefs.pip); document.body.classList.toggle('offline', !store.online);
  const hash = location.hash, title = live?.title || s.films.find(f => f.name === live?.film)?.title || live?.script?.title || live?.text;
  redraw(now, live && [live.id, title, Math.round(live.progress?.percent || 0), live.progress?.active[0], live.doing, open], () => live && h('a.working', { href: live.kind === 'make' ? '#/making' : live.film ? `#/film/${live.film}` : '#/', 'aria-current': open === 'making/' ? 'page' : null }, h('b', title || 'A new film'), h('small', live.progress?.steps.filter(x => x.state === 'now').map(headline)[0] || live.doing || 'Starting'), live.progress ? bar(live.progress.percent) : h('div.bar.wait', h('i'))));
  find.hidden = s.films.length < 8; const want = find.value.trim().toLowerCase();
  redraw(films, [s.films.map(f => [f.name, f.title, f.video, f.seconds, f.pictured]), want, open, hash, live?.kind === 'make' && live.film], () => {
    const rows = s.films.filter(f => !(live?.kind === 'make' && live.film === f.name)).filter(f => `${f.title} ${f.logline}`.toLowerCase().includes(want));
    return rows.length ? rows.map(f => h('a.row', { href: `#/film/${encodeURIComponent(f.name)}`, 'aria-current': open === `film/${f.name}` ? 'page' : null }, poster(f), h('span', h('b', f.title), h('small', f.video ? clock(Math.round(f.seconds || 0)) : 'Not finished')))) : h('p.hint', want ? 'No film by that name.' : 'Your films will stand here.');
  });
  $('b', model).textContent = brain(); $('small', model).textContent = s.agent.label || 'No agent yet';
  redraw(usage, s.limits, () => s.limits.filter((l, i) => i === 0 || l.used >= 70).map(l => h('div', { title: `Starts again ${new Date(l.resets * 1000).toLocaleString()}` }, h('small', l.name), h('small', `${l.used}% used`))));
}

// ------------------------------------------------------------------ when work ends

export function chime() {
  const ctx = new AudioContext(), t = ctx.currentTime;
  [[523.25, 0], [783.99, .13]].forEach(([hz, at]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(.16, t + at + .02); g.gain.exponentialRampToValueAtTime(.0001, t + at + .9); o.connect(g).connect(ctx.destination); o.start(t + at); o.stop(t + at + 1); });
  setTimeout(() => ctx.close(), 1500);
}
function finish(last) {
  if (last.kind === 'study') { if (last.status === 'failed') toast(sentence(last.message), { bad: true, seconds: 12 }); else if (last.status === 'done') toast('Studied. Your next world stories take its pace.'); return; }
  if (last.kind === 'pitch') { if (last.status === 'failed') toast(sentence(last.message), { bad: true, seconds: 12 }); else if (last.status === 'done' && open !== 'home/') toast('Five stories are waiting for you.', { action: { label: 'Choose', go: () => { location.hash = '#/'; } } }); return; }
  const { prefs, films } = store.state, title = films.find(f => f.name === last.film)?.title, watching = open === `film/${last.film}`;
  if (last.kind === 'make' && !last.film && last.status !== 'done') {
    setDraft(last.text); setTrouble(last.status === 'failed' ? last : null); if (open === 'making/' || open === 'home/') { open = ''; location.hash = '#/'; go(); }
    if (last.status === 'stopped') return toast('Stopped. Your idea is back in the box.');
    return open === 'home/' || toast(sentence(last.message), { bad: true, seconds: 15, action: { label: 'See why', go: () => { location.hash = '#/'; } } });
  }
  const here = watching || (last.kind === 'make' && open === 'making/');
  if (last.kind === 'make') location.hash = open === 'making/' ? `#/film/${last.film}` : location.hash;
  if (last.status === 'failed' && !here) return toast(`${title ? `“${title}”: ` : ''}${sentence(last.message)}`, { bad: true });
  if (last.status !== 'done' || !last.message) return;
  if (prefs.sound && last.took > 20) try { chime(); } catch { /* the browser wants a click first */ }
  if (prefs.notify && document.hidden && Notification.permission === 'granted') new Notification(title || 'Flick', { body: last.message, icon: '/app/pip/done.webp' }).onclick = () => { focus(); location.hash = `#/film/${last.film}`; };
  const words = last.kind === 'make' && last.message.startsWith('The script');
  if (!here) toast(`${title ? `“${title}” is ready${words ? ' to read' : ''}` : 'Ready'}, in ${time(last.took)}.`, { action: { label: words ? 'Read it' : 'Watch', go: () => { location.hash = `#/film/${last.film}`; } } });
}

listen(kind => {
  if (!store.state || !store.choices) return;
  if (kind === 'online') { if (!store.online) toast('Flick has stopped. Start it again with: python -m flick web', { bad: true, seconds: 10 }); return draw(); }
  const last = store.state.last;
  if (kind === 'state') { if (ended === null) ended = last?.id ?? 0; else if (last && last.id !== ended) { ended = last.id; finish(last); } }
  go(); draw(); view?.update?.(kind);
});
addEventListener('hashchange', () => { go(); draw(); });
popover(model, tools => picker(tools), { label: 'Model and effort', size: 'wide' });
main.addEventListener('click', () => document.body.classList.remove('rail-open'));
ask('choices').then(c => { store.choices = c; if (store.state) { ended ??= store.state.last?.id ?? 0; go(); draw(); } }, e => toast(e.message, { bad: true, seconds: 60 }));
connect();
