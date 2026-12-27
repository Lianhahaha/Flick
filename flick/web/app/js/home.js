// The first screen: a box to type an idea into, with Pip standing on it.
import { h, $, store, icon, fold, field, popover, segments, tap, redraw, poster, picture, clock, act, ask, sentence, time, toast, bar, toggle } from './base.js';
import { Pip } from './pip.js';
import { IDEAS } from './ideas.js';
import { picker, brain } from './picker.js';
import { headline } from './making.js';
import { openAt } from './film.js';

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
    button.disabled = true; const busy = !!store.live;
    try { await act('make', { brief }); setDraft(''); if (busy) { box.value = ''; box.fit(); toast('Added to the queue. Write the next one if you like.'); } else location.hash = '#/making'; } catch (e) { say(sentence(e.message)); } finally { button.disabled = false; }
  };
  const say = (text, link) => { note.hidden = false; note.replaceChildren(h('span', text), link || ''); };
  const box = field({ id: 'idea', placeholder: 'An idea, a feeling, or your own script', value: draft, 'aria-label': 'What is the next film about?', maxLength: 6000 }, go);
  box.addEventListener('input', () => { setDraft(box.value); note.hidden = true; trouble = null; pip.play('type'); clearTimeout(rest); rest = setTimeout(() => pip.play('idle'), 2200); });
  const button = h('button.main', { onclick: go }, 'Make film');
  const chip = name => h('button.chip', { 'data-chip': name }, h('span'), icon('down', 16));
  const what = chip('what'), shape = chip('shape'), style = chip('style'), voice = chip('voice'), model = chip('model');
  const pitch = h('button.pill', { title: 'Think up five stories first, and choose one', onclick: () => act('pitch', { brief: box.value.trim() }).then(() => { note.hidden = true; pip.play('write'); }, e => say(sentence(e.message))) }, icon('bulb', 18), 'Pitch me stories');
  const row = h('div.controls', what, shape, style, voice, model, pitch, button);
  popover(what, ({ close }) => segments('Kind of film', store.choices.formats.map(f => ({ id: f.id, label: f.label, about: f.about })), store.state.options.format, id => { set({ format: id }); fresh(); }, { column: true }), { label: 'Kind of film', size: 'double' });
  popover(shape, () => [segments('Shape', store.choices.aspects.map(a => ({ ...a, icon: { '9:16': 'tall', '16:9': 'wide', '1:1': 'square' }[a.id] })), store.state.options.aspect, id => { set({ aspect: id }); chips(); }), lengthField(chips)], { label: 'Shape and length' });
  popover(style, () => [segments('Art style', store.choices.looks.map(l => ({ ...l, picture: `/app/looks/${l.id}.webp` })), store.state.options.look, id => { set({ look: id }); chips(); }, { column: true }), segments('Care taken', store.choices.paces, store.state.options.pace, id => { set({ pace: id }); chips(); }, { column: true }), toggle('Show me the script first', 'Read it and change it before it is filmed', store.state.options.approve, on => set({ approve: on }))], { label: 'Look and care', size: 'double' });
  const player = new Audio(); player.addEventListener('error', () => { if (player.src) toast('That voice could not be played. Run: python -m flick setup', { bad: true }); });
  popover(voice, () => segments('Who tells the story? Click a voice to hear it', [{ id: null, label: 'Let the writer choose', about: 'A voice that fits the hero of each story' }, ...store.choices.voices], store.state.options.voice, id => { set({ voice: id }); chips(); player.pause(); if (id) { player.src = `/voice/${id}`; player.play().catch(() => {}); } }, { column: true }), { label: 'Who tells the story', size: 'double' }).addEventListener('toggle', e => { if (e.newState !== 'open') player.pause(); });
  popover(model, tools => picker(tools), { label: 'Model and effort', size: 'wide' });

  const ideas = h('div.ideas'), films = h('section.films'), pitches = h('section.pitches', { 'aria-live': 'polite' }), latest = h('article.latest'), queue = h('section.queue'), study = h('section.study', { 'aria-live': 'polite' }), cast = h('section.cast'); let newest = null, asked = '', seen = [], crowd = false;
  const use = t => { box.value = t; box.fit(); setDraft(t); note.hidden = true; main.scrollTo({ top: 0, behavior: 'smooth' }); box.focus({ preventScroll: true }); };
  function chips() {
    $('span', what).textContent = kind().label; $('span', shape).textContent = `${label('aspects', store.state.options.aspect)}, ${time(seconds())}`;
    $('span', style).textContent = `${label('looks', store.state.options.look)}, ${label('paces', store.state.options.pace).toLowerCase()}`; $('span', voice).textContent = store.choices.voices.find(v => v.id === store.state.options.voice)?.label || 'Any voice'; $('span', model).textContent = brain();
  }
  function fresh() {
    chips(); const all = IDEAS[store.state.options.format] || IDEAS.world;
    ideas.hidden = !!store.state.pitches || !(store.live || store.state.queue.length); redraw(ideas, [store.state.options.format, deal], () => {
      const [one, two, three] = [0, 1, 2].map(i => all[(deal + i) % all.length]).map(t => h('button.idea', { onclick: () => use(t) }, t));
      return [one, two, h('span', three, h('button.round', { 'aria-label': 'Other ideas', title: 'Other ideas', onclick: () => { deal += 3; fresh(); } }, icon('shuffle', 18)))];
    });
  }
  main.replaceChildren(h('div.home', h('h1', 'What is the next film about?'), h('div.stand', pip.el, h('div.composer', box, row)), note, pitches, ideas, h('div.table', latest, queue), study, cast, films));
  if (trouble) {
    pip.play('sorry');
    say(trouble.message, trouble.fix === 'accounts' ? h('a.pill', { href: '#/settings/accounts' }, 'Open accounts') : trouble.fix === 'model' ? h('a.pill', { href: '#/settings/model' }, 'Choose another model') : h('button.pill', { onclick: go }, 'Try again'));
    if (trouble.detail) note.append(fold('What went wrong', h('p', trouble.detail)));
  }
  if (matchMedia('(pointer: fine)').matches) box.focus({ preventScroll: true });

  // ---------------------------------------------------------------- stories to choose from

  const thinking = () => store.live?.kind === 'pitch' || store.state.queue.some(j => j.kind === 'pitch');
  function showPitches() {
    const p = store.state.pitches, now = thinking(), taken = [store.live?.pitch, ...store.state.queue.map(j => j.pitch)]; pitch.disabled = now;
    redraw(pitches, [p?.at, now, taken], () => now ? [h('div.row', h('h2', store.live?.kind === 'pitch' ? 'Thinking up five stories' : 'The stories come after the work before them'), h('span.grow'), h('button.quiet', { onclick: () => store.live?.kind === 'pitch' ? tap('stop') : tap('forget', { job: store.state.queue.find(j => j.kind === 'pitch').id }) }, 'Stop')), h('p.hint', 'About a minute. Then you choose, and nothing is written until you do.'), h('div.bar.wait', h('i'))]
      : p ? [h('div.row', h('h2', 'Which story shall we tell?'), h('span.grow'), h('button.quiet', { onclick: () => tap('pitch', { brief: p.brief }) }, icon('shuffle', 18), 'Five others'), h('button.round', { 'aria-label': 'Put these away', title: 'Put these away', onclick: () => tap('unpitch') }, icon('close', 18))),
        h('div.stories', p.ideas.map((x, i) => h('article.story', h('h3', x.rule), x.change && h('p', x.change), x.retell && fold('How it goes', h('p', x.retell)), taken.includes(x.rule) ? h('p.taken', icon('check', 16), 'On its way') : h('button.pill', { onclick: () => act('make', { pitch: i }).then(() => toast('This story is being made. You can choose another one too.', { action: { label: 'Watch it being made', go: () => { location.hash = '#/making'; } } }), e => toast(sentence(e.message), { bad: true })) }, 'Tell this one'))))] : []);
  }

  // ---------------------------------------------------------------- the last film, and what is waiting

  function showLatest() {
    const f = store.state.films.find(x => x.video); latest.hidden = !f; if (!f) return;
    if (asked !== `${f.name}${f.video}`) { asked = `${f.name}${f.video}`; ask('film', { name: f.name }).then(x => { newest = x; showLatest(); }, () => {}); ask('cast').then(x => { seen = x.cast; showCast(); }, () => {}); }
    const all = newest?.name === f.name ? newest : null, link = `#/film/${encodeURIComponent(f.name)}`, to = (tab, at) => () => { openAt({ tab, at }); location.hash = link; };
    // At most a dozen moments, spread over the film: a strip of forty is a barcode.
    const step = Math.max(1, Math.ceil((all?.shots.length || 0) / 12)), moments = all ? all.shots.filter((_, i) => i % step === 0) : [];
    redraw(latest, [f.name, f.video, f.title, f.logline, moments.length], () => [
      h('a.cover', { href: link, 'aria-label': `Watch ${f.title}`, style: { 'aspect-ratio': f.aspect.replace(':', '/') } }, poster(f), h('span', icon('play', 26))),
      h('div.about', h('small', ['Your latest film', f.format, f.seconds && clock(Math.round(f.seconds))].filter(Boolean).join(' · ')), h('h2', f.title), h('p', f.logline),
        h('div.moments', moments.map(s => h('button', { 'aria-label': `Watch from ${clock(s.start)}`, title: `${clock(s.start)}  ${s.action}`, onclick: to('script', s.start) }, h('img', { src: picture(f, s.start + (s.end - s.start) * .45), alt: '', loading: 'lazy' })))),
        h('div.row', h('a.pill', { href: link }, icon('play', 16), 'Watch'), h('button.pill', { onclick: to('talk') }, icon('pen', 16), 'Change it'), h('button.pill', { onclick: to('post') }, icon('out', 16), 'Post it')))]);
  }

  function showQueue() {
    const live = store.live, s = store.state, p = live?.progress, name = j => j.pitch || j.text || s.films.find(f => f.name === j.film)?.title, DOES = { make: 'A new film', talk: 'A change you asked for', line: 'A line, recorded again', render: 'A new video of it', undo: 'Going back one change', pitch: 'Five stories to choose from', study: 'A video to learn its pace from' };
    const about = j => DOES[j.kind], all = IDEAS[s.options.format] || IDEAS.world, tries = [0, 1, 2, 3].map(i => all[(deal + i) % all.length]);
    redraw(queue, [live && [live.id, live.title, live.doing, Math.round(p?.percent || 0), p && time(p.left)], s.queue, !live && !s.queue.length && tries], () => live || s.queue.length ? [
      h('h2', 'On the table'),
      live && h('a.job', { href: live.kind === 'make' ? '#/making' : live.film ? `#/film/${live.film}` : '#/' }, h('b', live.title || live.script?.title || name(live)), h('small', p?.steps.filter(x => x.state === 'now').map(headline)[0] || live.doing || about(live)), p ? [bar(p.percent), h('small', `${Math.round(p.percent)}%, about ${time(p.left)} left`)] : h('div.bar.wait', h('i'))),
      s.queue.length > 0 && h('ol', s.queue.map(j => h('li', h('span', h('b', name(j)), h('small', about(j))), h('button.round', { 'aria-label': `Take out: ${name(j)}`, title: 'Take it out', onclick: () => tap('forget', { job: j.id }) }, icon('close', 16))))),
      h('p.hint', 'Films are made one after another. Keep adding ideas; you can close this page meanwhile.')] : [
      h('div.row', h('h2', 'Nothing to write yet?'), h('span.grow'), h('button.round', { 'aria-label': 'Other ideas', title: 'Other ideas', onclick: () => { deal += 4; showQueue(); } }, icon('shuffle', 18))),
      h('div.tries', tries.map(t => h('button', { onclick: () => use(t) }, t))), h('p.hint', 'Add as many as you like. Flick makes them one after another.')]);
  }

  // ---------------------------------------------------------------- a video to learn from

  let link = '', why = '';
  function showStudy() {
    const s = store.state.study, live = store.live?.kind === 'study', now = live || store.state.queue.some(j => j.kind === 'study');
    const send = () => { const text = input.value.trim(); why = ''; act('study', { link: text }).then(() => { link = ''; }, e => { why = sentence(e.message); showStudy(); }); };
    const input = h('input', { type: 'url', placeholder: 'https://youtube.com/shorts/…', value: link, 'aria-label': 'Link of a video', maxLength: 500, oninput: () => { link = input.value; }, onkeydown: e => { if (e.key === 'Enter') send(); } });
    const form = h('div.row.link', input, h('button.pill', { onclick: send }, 'Study it')), fact = (n, text) => h('div', h('b', n), h('small', text));
    redraw(study, [s?.link, s?.titles, now, live, why], () => [
      h('div.row', h('h2', now ? 'Watching it closely' : s ? 'Your films move like this one' : 'Seen a video you love?'), h('span.grow'), s && !now && h('button.quiet', { onclick: () => tap('unstudy') }, 'Use Flick’s own pace')),
      now ? [h('p.hint', live ? 'Counting words, cuts and camera moves. Under a minute for a Short.' : 'It is studied after the work before it.'), h('div.bar.wait', h('i'))]
        : s ? [h('p.hint', s.titles.join(', ')), h('div.measure', s.words_a_minute && fact(Math.round(s.words_a_minute), 'words a minute'), fact(`${s.shot} s`, 'for each picture'), fact(Math.round(s.first_ten), 'cuts in the first ten seconds'), fact(`${Math.round(s.moving * 100)}%`, 'of the pictures move')), s.opens && h('p.opens', h('small', 'It opens with'), `“${s.opens}”`), h('p.hint', 'World stories are told and cut at this speed. The story stays yours.'), form]
          : [h('p.hint', 'Paste its link. Flick measures how fast it talks, cuts and moves, and gives your next films that pace.'), form],
      why && h('p.why', { role: 'alert' }, why)]);
  }

  function showCast() {
    cast.hidden = !seen.length;
    redraw(cast, [seen, crowd], () => [h('div.row', h('h2', 'Bring somebody back'), h('span.grow'), seen.length > 9 && h('button.quiet', { onclick: () => { crowd = !crowd; showCast(); } }, crowd ? 'Show fewer' : `Everybody, ${seen.length}`)), h('p.hint', 'Tap a character to put them in your next film.'), h('div.faces', seen.slice(0, crowd ? 99 : 9).map(c => h('button.face', { title: c.role, onclick: () => {
      box.value = `${box.value.trim()}${box.value.trim() ? ' ' : ''}With ${c.name} from “${c.title}” (${c.role.replace(/^the teller, /, '').replace(/[.\s]+$/, '').slice(0, 260)}).`; box.dispatchEvent(new Event('input')); main.scrollTo({ top: 0, behavior: 'smooth' }); box.focus({ preventScroll: true }); toast(`${c.name} is in. Now say what happens.`);
    } }, h('img', { src: picture({ name: c.film, video: c.video }, c.at), alt: '', loading: 'lazy' }), h('b', c.name), h('small', c.title))))]);
  }

  return {
    update() {
      fresh(); const s = store.state;
      if (!s.agent.installed.length) say('Flick needs Claude Code, Codex or OpenCode to write and direct.', h('a.pill', { href: '#/settings/accounts' }, 'Add one'));
      const busy = store.live || s.queue.length; button.textContent = busy ? 'Add to queue' : 'Make film';
      showPitches(); showQueue(); showLatest(); showStudy();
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
