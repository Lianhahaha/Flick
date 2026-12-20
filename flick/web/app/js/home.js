// The first screen: a box to type an idea into, with Pip standing on it.
import { h, $, store, icon, fold, field, popover, segments, tap, redraw, poster, picture, clock, act, sentence, time } from './base.js';
import { Pip } from './pip.js';
import { IDEAS } from './ideas.js';
import { picker, brain } from './picker.js';

const kind = () => store.choices.formats.find(f => f.id === store.state.options.format);
const seconds = () => store.state.options.seconds || kind().seconds;
const label = (list, id) => store.choices[list].find(x => x.id === id)?.label;
const set = change => { Object.assign(store.state.options, change); tap('options', change); };
let draft = sessionStorage.draft || '', deal = Math.floor(Math.random() * 100);
let trouble = null;
/** Why the last film did not start. It stays under the box until something else is typed. */
export const setTrouble = x => { trouble = x; };
export const setDraft = text => { draft = sessionStorage.draft = text; };

export function lengthField(after = () => {}) {
  const out = h('output', time(seconds())), own = h('button.quiet', { hidden: !store.state.options.seconds, onclick: () => { set({ seconds: null }); range.value = kind().seconds; show(); } }, 'Use the usual length');
  const range = h('input', { type: 'range', min: 10, max: 180, step: 5, value: seconds(), 'aria-label': 'Length in seconds', oninput: () => { store.state.options.seconds = +range.value; show(); }, onchange: () => set({ seconds: +range.value }) });
  const show = () => { out.textContent = time(+range.value); range.style.setProperty('--at', `${(range.value - 10) / 1.7}%`); own.hidden = !store.state.options.seconds; after(); }; range.style.setProperty('--at', `${(range.value - 10) / 1.7}%`);
  return h('div.length', h('div.row', h('span', 'Length'), out), range, own);
}

export default function home(main) {
  const pip = new Pip('idle'), note = h('div.notice', { hidden: true, role: 'alert' }); let rest;
  const go = async () => {
    const brief = box.value.trim(); if (!brief) { say('Write an idea first, or tap one of these.'); box.focus(); return; }
    button.disabled = true;
    try { await act('make', { brief }); setDraft(''); location.hash = '#/making'; } catch (e) { say(sentence(e.message)); } finally { button.disabled = false; }
  };
  const say = (text, link) => { note.hidden = false; note.replaceChildren(h('span', text), link || ''); };
  const box = field({ id: 'idea', placeholder: 'An idea, a feeling, or your own script', value: draft, 'aria-label': 'What is the next film about?', maxLength: 6000 }, go);
  box.addEventListener('input', () => { setDraft(box.value); note.hidden = true; trouble = null; pip.play('type'); clearTimeout(rest); rest = setTimeout(() => pip.play('idle'), 2200); });
  const button = h('button.main', { onclick: go }, 'Make film');
  const chip = name => h('button.chip', { 'data-chip': name }, h('span'), icon('down', 16));
  const what = chip('what'), shape = chip('shape'), style = chip('style'), model = chip('model');
  const row = h('div.controls', what, shape, style, h('span.grow'), model, button);
  popover(what, ({ close }) => segments('Kind of film', store.choices.formats.map(f => ({ id: f.id, label: f.label, about: f.about })), store.state.options.format, id => { set({ format: id }); fresh(); }, { column: true }), { label: 'Kind of film', size: 'double' });
  popover(shape, () => [segments('Shape', store.choices.aspects.map(a => ({ ...a, icon: { '9:16': 'tall', '16:9': 'wide', '1:1': 'square' }[a.id] })), store.state.options.aspect, id => { set({ aspect: id }); chips(); }), lengthField(chips)], { label: 'Shape and length' });
  popover(style, () => [segments('Look', store.choices.looks.map(l => ({ ...l, picture: `/app/looks/${l.id}.webp` })), store.state.options.look, id => { set({ look: id }); chips(); }, { column: true }), segments('Care taken', store.choices.paces, store.state.options.pace, id => { set({ pace: id }); chips(); }, { column: true })], { label: 'Look and care' });
  popover(model, tools => picker(tools), { label: 'Model and effort', size: 'wide' });

  const ideas = h('div.ideas'), films = h('section.films');
  function chips() {
    $('span', what).textContent = kind().label; $('span', shape).textContent = `${label('aspects', store.state.options.aspect)}, ${time(seconds())}`;
    $('span', style).textContent = `${label('looks', store.state.options.look)}, ${label('paces', store.state.options.pace).toLowerCase()}`; $('span', model).textContent = brain();
  }
  function fresh() {
    chips(); const all = IDEAS[store.state.options.format] || IDEAS.story;
    redraw(ideas, [store.state.options.format, deal], () => {
      const [one, two, three] = [0, 1, 2].map(i => all[(deal + i) % all.length]).map(t => h('button.idea', { onclick: () => { box.value = t; box.fit(); setDraft(t); note.hidden = true; box.focus(); } }, t));
      return [one, two, h('span', three, h('button.round', { 'aria-label': 'Other ideas', title: 'Other ideas', onclick: () => { deal += 3; fresh(); } }, icon('shuffle', 18)))];
    });
  }
  main.replaceChildren(h('div.home', h('h1', 'What is the next film about?'), h('div.stand', pip.el, h('div.composer', box, row)), note, ideas, films));
  if (trouble) {
    pip.play('sorry');
    say(trouble.message, trouble.fix === 'accounts' ? h('a.pill', { href: '#/settings/accounts' }, 'Open accounts') : trouble.fix === 'model' ? h('a.pill', { href: '#/settings/model' }, 'Choose another model') : h('button.pill', { onclick: go }, 'Try again'));
    if (trouble.detail) note.append(fold('What went wrong', h('p', trouble.detail)));
  }
  if (matchMedia('(pointer: fine)').matches) box.focus({ preventScroll: true });

  return {
    update() {
      fresh(); const s = store.state;
      if (!s.agent.installed.length) say('Flick needs Claude Code, Codex or OpenCode to write and direct.', h('a.pill', { href: '#/settings/accounts' }, 'Add one'));
      redraw(films, s.films.map(f => [f.name, f.video, f.title, f.pictured]), () => s.films.length ? [h('h2', 'Your films'), h('div.shelf', s.films.map(card))] : []);
    },
  };
}

/** A poster that plays while the pointer is on it. */
function card(f) {
  const frame = h('div.frame', { style: { 'aspect-ratio': f.aspect.replace(':', '/') } }, poster(f)); let video;
  const start = () => { if (!f.video || video || matchMedia('(prefers-reduced-motion: reduce)').matches) return; video = h('video', { src: `/film/${f.name}/video?v=${f.video}`, muted: true, loop: true, autoplay: true, playsInline: true }); video.addEventListener('playing', () => video?.classList.add('on'), { once: true }); frame.append(video); };
  const stop = () => { video?.remove(); video = null; };
  return h('a.card', { href: `#/film/${encodeURIComponent(f.name)}`, onmouseenter: start, onmouseleave: stop, onfocus: start, onblur: stop }, frame, h('b', f.title), h('small', [f.seconds && clock(Math.round(f.seconds)), f.format].filter(Boolean).join(' · ')));
}
