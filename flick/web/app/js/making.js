// While a film is being made: Pip acts the step, and the script and the frames appear as they come.
import { h, store, icon, fold, redraw, time, tap, bar } from './base.js';
import { Pip, actFor } from './pip.js';

const SAYS = { write: 'Writing the script', edit: 'Reading it as a stranger would', voices: 'Recording the voices', block: 'Staging the shots', check: 'Checking the last changes', render: 'Drawing every frame' };
export const headline = s => s.kind === 'draft' || s.kind === 'line' ? s.label : SAYS[s.name] || (s.name.startsWith('stills') ? 'Setting up the cameras' : s.name.startsWith('look') ? 'Watching it back' : s.label);

export default function making(main) {
  const pip = new Pip(actFor(store.live)), head = h('h1'), about = h('p.about'), doing = h('p.live', { role: 'status' }), meter = h('div.meter'), steps = h('ol.steps'), sheet = h('div.sheet'), feed = fold('Everything it did', h('ol'));
  const stop = h('button.pill', { onclick: () => { tap('stop'); stop.disabled = true; } }, icon('stop', 14), 'Stop');
  const page = h('div.making', h('div.act', pip.el), h('div.now', head, about, doing, h('div.row', meter, stop)), h('div.split', h('div', h('h2', 'The plan'), steps, feed), h('div', sheet)));
  feed.classList.add('feed'); feed.open = innerWidth > 860; main.replaceChildren(page);
  const timer = setInterval(() => store.live && pip.play(actFor(store.live)), 3000);

  return {
    update() {
      const live = store.live; if (!live) return;
      const p = live.progress, now = (p?.steps || []).filter(s => s.state === 'now');
      pip.play(actFor(live));
      head.textContent = live.stopping ? 'Stopping' : now.length ? now.map((s, i) => i ? headline(s)[0].toLowerCase() + headline(s).slice(1) : headline(s)).join(' and ') : 'Getting ready';
      about.textContent = live.title || live.script?.title || live.text;
      stop.disabled = live.stopping; doing.textContent = live.doing || live.feed.at(-1)?.text || 'Starting';
      redraw(meter, [Math.round((p?.percent || 0) * 2), p && time(p.left)], () => [bar(p?.percent || 0), h('div.row', h('b', `${Math.round(p?.percent || 0)}%`), h('span', p ? `about ${time(p.left)} left` : 'working out how long it takes'))]);
      redraw(steps, (p?.steps || []).map(s => [s.name, s.state, s.done, s.total, s.state === 'done' && s.spent]), () => p?.steps.map(s => h(`li.${s.state}`, { 'aria-current': s.state === 'now' ? 'step' : null }, h('i', s.state === 'done' ? icon('check', 14) : ''), h('span', headline(s)), h('small', s.state === 'done' ? time(s.spent) : s.state === 'now' && s.total ? `${s.done} of ${s.total}` : ''))));
      const frames = live.frames || [], lines = live.script?.lines || [];
      redraw(sheet, [live.film, frames, lines.length, live.script?.title], () => frames.length ? [h('h2', 'Frames from your film'), h('div.frames', frames.map(([t, v]) => h('img', { src: `/film/${live.film}/frame/${t}?v=${v}`, alt: `Frame at ${+t} seconds`, onerror: e => e.target.remove() })))]
        : lines.length || live.script?.title ? [h('h2', live.script.title || 'The script'), live.script.logline && h('p.logline', live.script.logline), h('div.lines', lines.map(l => h('p', h('b', l.who), ' ', l.text)))]
          : [h('h2', 'The script appears here'), h('p.logline', 'Line by line, as it is written. Then the first frames.')]);
      const list = feed.lastChild, low = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
      if (redraw(list, [live.feed.map(f => [f.text, f.detail]), live.doing], () => [...live.feed.map(f => h(`li${f.bad ? '.bad' : ''}`, { title: f.detail || null }, h('span', f.text), h('small', time(f.at)))), live.doing && live.feed.at(-1)?.text !== live.doing && h('li.last', h('span', live.doing))]) && low) list.scrollTop = list.scrollHeight;
    },
    leave() { clearInterval(timer); },
  };
}
