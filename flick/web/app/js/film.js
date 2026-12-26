// One film: watch it, jump about in it, change a line, or say what should be different.
import { h, $, store, fold, ask, act, tap, icon, redraw, toast, sentence, field, popover, time, clock, ago, prose, picture, bar } from './base.js';
import { Pip, actFor } from './pip.js';

const STARTERS = ['Make the first two seconds stronger', 'Slow the ending down and let it breathe', 'Bring the camera closer to the faces', 'Why does it end like that?'];
const typed = {};
let start = null;
/** The next film opens on this tab, at this second. */
export const openAt = ({ tab: t, at }) => { if (t) tab = t; start = at ?? null; };
let tab = 'talk', loud = +(localStorage.volume ?? 1), quiet = localStorage.muted === '1';

export default function film(main, name) {
  let f = null, gone = false, editing = null, seen = '';
  const title = h('h1'), facts = h('p'), save = h('a.pill', { download: '' }, icon('save', 18), 'Save video'), more = h('button.round', { 'aria-label': 'More for this film' }, icon('more'));
  const work = h('div.work', { hidden: true }), notice = h('div.notice', { hidden: true }), stage = h('div.stage'), shots = h('div.shots', { role: 'group', 'aria-label': 'Shots' }), head = h('i.playhead');
  const video = h('video', { playsInline: true, preload: 'metadata', onclick: () => play() });
  const toggle = h('button.round.big', { 'aria-label': 'Play', onclick: () => play() }, icon('play')), at = h('span.time', { role: 'timer' }), vol = h('button.round', { onclick: () => { quiet = !quiet; localStorage.muted = quiet ? '1' : ''; sound(); } }), level = h('input', { type: 'range', min: 0, max: 1, step: .05, value: loud, 'aria-label': 'Volume', oninput: () => { loud = +level.value; quiet = !loud; localStorage.volume = loud; sound(); } }), full = h('button.round', { 'aria-label': 'Full screen', onclick: () => document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen() }, icon('full'));
  const transport = h('div.transport', toggle, at, h('span.grow'), vol, level, full);
  const tabs = h('div.tabs', { role: 'tablist', 'aria-label': 'About this film' }, [['talk', 'Talk'], ['script', 'Script'], ['post', 'Post'], ['notes', 'Notes']].map(([id, label]) => h('button', { role: 'tab', id: `tab-${id}`, 'aria-controls': 'side', 'data-id': id, onclick: () => { tab = id; show(); } }, label)));
  const side = h('div.side', { id: 'side', role: 'tabpanel' }), chat = h('div.chat', { role: 'log', 'aria-label': 'Conversation' }), starters = h('div.ideas');
  const box = field({ placeholder: 'Say what should change, or type / for more', 'aria-label': 'Message', 'aria-controls': 'saved', value: typed[name] || '', oninput: () => { typed[name] = box.value; pickAt = 0; saved(); } }, () => send());
  // Saved requests: what fits what is typed after a slash. Arrows move, Tab or Enter takes one.
  const menu = h('div.saved', { id: 'saved', role: 'listbox', 'aria-label': 'Saved requests', hidden: true }); let pickAt = 0;
  const fits = () => /^\/[a-z-]*$/.test(box.value) ? store.choices.commands.filter(c => c.id.startsWith(box.value.slice(1))) : [];
  const take = c => { box.value = typed[name] = `/${c.id} `; saved(); box.fit(); box.focus(); };
  function saved() { const all = fits(); menu.hidden = !all.length; box.setAttribute('aria-expanded', String(!!all.length)); redraw(menu, [all.map(c => c.id), pickAt], () => all.map((c, i) => h('button', { role: 'option', 'aria-selected': String(i === pickAt), onmousedown: e => e.preventDefault(), onclick: () => take(c) }, h('b', `/${c.id}`), h('span', c.about)))); }
  box.addEventListener('keydown', e => { const all = fits(); if (!all.length) return; const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step) pickAt = (pickAt + step + all.length) % all.length; else if (e.key === 'Tab' || e.key === 'Enter' && all[pickAt] && box.value !== `/${all[pickAt].id}`) take(all[pickAt]); else if (e.key === 'Escape') { menu.hidden = true; return; } else return; e.preventDefault(); e.stopImmediatePropagation(); saved(); }, true);
  // Pictures and notes that go with the next message: chosen, pasted or dropped. A picture is made smaller here, before it is sent.
  let files = []; const tray = h('div.tray', { hidden: true }), pick = h('input', { type: 'file', multiple: true, hidden: true, accept: 'image/*,.txt,.md,.srt,.csv', onchange: () => { add(pick.files); pick.value = ''; } });
  const showTray = () => { tray.hidden = !files.length; tray.replaceChildren(...files.map((x, i) => h('span.given', x.image ? h('img', { src: `data:image/jpeg;base64,${x.image}`, alt: '' }) : icon('copy', 16), h('span', x.name), h('button', { 'aria-label': `Leave out ${x.name}`, onclick: () => { files.splice(i, 1); showTray(); box.focus(); } }, icon('close', 14))))); };
  async function add(list) {
    for (const x of [...list]) {
      if (files.length >= 4) { toast('Four files at a time.', { bad: true }); break; }
      try {
        if (x.type.startsWith('image/')) { const b = await createImageBitmap(x), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.max(1, b.width * k | 0); c.height = Math.max(1, b.height * k | 0); const pen = c.getContext('2d'); pen.fillStyle = '#fff'; pen.fillRect(0, 0, c.width, c.height); pen.drawImage(b, 0, 0, c.width, c.height); files.push({ name: x.name || 'picture.jpg', image: c.toDataURL('image/jpeg', .88).split(',')[1] }); }
        else if (/^text\/|\.(txt|md|srt|csv)$/i.test(x.type || x.name) || /\.(txt|md|srt|csv)$/i.test(x.name)) files.push({ name: x.name, text: (await x.text()).slice(0, 20000) });
        else toast(`${x.name} is not a picture or a text file.`, { bad: true });
      } catch { toast(`${x.name} could not be read.`, { bad: true }); }
    }
    showTray(); box.focus();
  }
  box.addEventListener('paste', e => { if (e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files); } });
  const talk = h('div.talk', chat, starters, menu, tray, pick, h('div.say', h('button.round', { 'aria-label': 'Add a picture or notes', title: 'Add a picture or notes', onclick: () => pick.click() }, icon('plus')), box, h('button.round.main', { 'aria-label': 'Send', onclick: () => send() }, icon('send')))), script = h('div.script'), notes = h('div.notes'), post = h('div.notes.post'), pip = new Pip('idle', 'small');
  const page = h('div.film', h('header', h('div', title, facts), save, more), h('div.watch', work, notice, stage, h('div.reel', shots, head), transport), h('section.card', tabs, side));
  main.replaceChildren(page);
  talk.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); talk.classList.add('over'); } });
  talk.addEventListener('dragleave', e => { if (!talk.contains(e.relatedTarget)) talk.classList.remove('over'); });
  talk.addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); talk.classList.remove('over'); add(e.dataTransfer.files); } });

  // ---------------------------------------------------------------- playing

  const play = () => video.paused ? video.play().catch(() => {}) : video.pause();
  const jump = (t, go = false) => { video.currentTime = Math.min(t + .02, (video.duration || t + 1) - .05); if (go) video.play().catch(() => {}); tick(); };
  const sound = () => { video.volume = loud; video.muted = quiet; vol.replaceChildren(icon(quiet ? 'mute' : 'sound')); vol.setAttribute('aria-label', quiet ? 'Sound on' : 'Sound off'); level.value = quiet ? 0 : loud; level.style.setProperty('--at', `${(quiet ? 0 : loud) * 100}%`); };
  const state = () => { toggle.replaceChildren(icon(video.paused ? 'play' : 'pause')); toggle.setAttribute('aria-label', video.paused ? 'Play' : 'Pause'); if (!video.paused) frame(); };
  const frame = () => { tick(); if (!video.paused && main.contains(page)) requestAnimationFrame(frame); };
  function tick() {
    if (!f) return; const t = video.currentTime, all = video.duration || f.duration;
    at.textContent = `${clock(t)} / ${clock(all)}`; head.style.left = `${100 * t / all}%`;
    const line = f.shots.flatMap(s => s.lines).findLast(l => t >= l.start - .05)?.id;
    if (line !== seen) { seen = line; for (const el of script.querySelectorAll('[data-line]')) el.classList.toggle('on', el.dataset.line === line); if (!video.paused && tab === 'script') script.querySelector('.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }
  for (const e of ['play', 'pause', 'ended']) video.addEventListener(e, state);
  for (const e of ['timeupdate', 'loadedmetadata', 'seeked']) video.addEventListener(e, tick);
  const keys = e => {
    if (e.target.closest('input, textarea, select, button, a, summary, [popover]') || e.ctrlKey || e.metaKey || e.altKey || !f?.video) return;
    const go = { ' ': play, k: play, ArrowLeft: () => jump(Math.max(0, video.currentTime - 2)), ArrowRight: () => jump(video.currentTime + 2), f: () => full.click(), m: () => vol.click() }[e.key]; if (go) { e.preventDefault(); go(); }
  };
  addEventListener('keydown', keys); sound();

  // ---------------------------------------------------------------- doing

  async function send(text) {
    text = (text ?? box.value).trim(); if (!text && files.length) text = 'Have a look at this.'; if (!text) return;
    try { await act('talk', { film: name, text, files }); files = []; showTray(); box.value = typed[name] = ''; saved(); box.fit(); await load(); chat.scrollTop = chat.scrollHeight; } catch (e) { toast(sentence(e.message), { bad: true }); }
  }
  const redo = (i, s) => { tab = 'talk'; show(); box.value = typed[name] = `Shot ${i + 1}, at ${clock(s.start)}: `; box.fit(); box.focus(); box.setSelectionRange(box.value.length, box.value.length); jump(s.start); box.placeholder = 'What is wrong with it, or what should we see?'; };
  const copied = (label, el) => h('button.pill', { onclick: () => navigator.clipboard.writeText(el.value).then(() => toast(`${label} copied.`), () => { el.select(); toast('Press Ctrl C to copy it.'); }) }, icon('copy', 16), 'Copy');
  /** What every upload form asks for. Kept as it was typed, on this computer. */
  function posting() {
    const key = `post:${name}`, kept = JSON.parse(localStorage[key] || '{}'), tags = ['#shortfilm', '#animation', '#3danimation', '#storytime', { 'World story': '#worldbuilding', 'Viral explainer': '#didyouknow' }[f.format]].filter(Boolean).join(' ');
    const part = (id, label, first, most) => { const el = field({ value: kept[id] ?? first, 'aria-label': label, maxLength: 2200, oninput: () => { kept[id] = el.value; localStorage[key] = JSON.stringify(kept); count(); } }, () => el.blur()), n = h('small'), count = () => { n.textContent = `${el.value.length} of ${most}`; n.classList.toggle('over', el.value.length > most); }; count(); return h('section', h('div.row', h('h2', label), h('span.grow'), n, copied(label, el)), el); };
    const first = f.shots.flatMap(s => s.lines)[0]?.text || '', own = f.post || {};
    return [part('title', 'Title', own.title || (first && first.length < 90 ? first : f.title), 100), part('about', 'Description', own.about || f.logline || '', 2200), part('tags', 'Hashtags', own.tags?.length ? own.tags.map(t => '#' + t).join(' ') : tags, 100),
      h('section', h('h2', 'Cover'), h('p', 'Stop the film on a strong face, then save that frame.'), h('button.pill', { onclick: () => { video.pause(); const a = h('a', { href: `/film/${name}/cover?at=${video.currentTime.toFixed(2)}`, download: '' }); document.body.append(a); a.click(); a.remove(); } }, icon('save', 16), 'Save this frame')),
      h('section', h('h2', 'Files'), h('div.row', h('a.pill', { href: `/film/${name}/video?save`, download: '' }, icon('save', 16), 'Video'), h('a.pill', { href: `/film/${name}/captions`, download: '' }, icon('save', 16), 'Captions'))), f.draft && h('p', 'This is the quick version, at half size. Draw it in full quality before you post it.')];
  }
  const trash = () => tap('delete', { film: name }, r => { location.hash = '#/'; toast(`“${f.title}” is in the trash.`, { seconds: 12, action: { label: 'Put it back', go: () => tap('put_back', r, x => { location.hash = `#/film/${x.film}`; }) } }); });
  /** Every version that was kept, in the chat, where the changes were asked for. */
  function earlier() {
    tab = 'talk'; show(); const list = h('div.earlier', h('b', 'Go back to before'), f.versions.map(v => h('button.item', { onclick: () => { list.remove(); tap('rewind', { film: name, version: v.id }); } }, h('span', h('b', v.before || 'An earlier change'), h('small', v.when)))), h('button.quiet', { onclick: () => list.remove() }, 'Stay here'));
    talk.querySelector('.earlier')?.remove(); talk.insertBefore(list, starters); list.querySelector('button').focus();
  }
  const item = (what, label, about, go, off) => ({ close }) => h('button.item', { disabled: off, onclick: () => { close(); go(); } }, icon(what), h('span', h('b', label), h('small', about)));
  popover(more, tools => [
    item('film', 'Draw in full quality', 'Every frame at full size', () => tap('render', { film: name, draft: false })), item('play', 'Draw a quick version', 'Half size, to check a change', () => tap('render', { film: name, draft: true })),
    item('plus', 'Make the next part', 'The same people and places, and what was left open', () => tap('make', { brief: 'The next part.', options: { after: name } }, () => { location.hash = '#/making'; }), !f?.complete),
    item('wand', 'Ask the director to improve it', 'Looks at every shot again; takes a few minutes', () => tap('resume', { film: name })), item('undo', 'Take back the last change', f?.undo ? `${f.undo} to go back through` : 'Nothing has been changed yet', () => tap('undo', { film: name }), !f?.undo),
    item('clock', 'Go back to an earlier version', f?.versions?.length ? `${f.versions.length} kept` : 'Nothing has been changed yet', () => earlier(), !f?.versions?.length),
    item('trash', 'Move to the trash', 'You can put it back', trash),
  ].map(x => x(tools)), { label: 'More for this film' });

  async function load() {
    try { f = await ask('film', { name }); } catch (e) { if (!f || /not here/.test(e.message)) { gone = true; main.replaceChildren(h('div.empty', new Pip('sorry').el, h('h1', 'That film is not here'), h('p', 'It may have been renamed, or moved to the trash.'), h('a.pill', { href: '#/' }, 'Make another'))); } return; }
    if (main.contains(page)) draw();
  }

  // ---------------------------------------------------------------- showing

  function draw() {
    const live = store.live?.film === name ? store.live : null, mine = live || store.state.queue.some(j => j.film === name);
    document.title = `${f.title} · Flick`; title.textContent = f.title; facts.textContent = [clock(Math.round(f.duration)), f.format, { '9:16': 'phone', '16:9': 'screen', '1:1': 'square' }[f.aspect], f.size && `${(f.size / 1e6).toFixed(1)} MB`].filter(Boolean).join(' · ');
    save.hidden = !f.video; save.href = `/film/${name}/video?save`; stage.style.setProperty('--ratio', f.aspect.split(':').reduce((a, b) => a / b)); page.dataset.aspect = f.aspect;
    redraw(stage, [f.video, f.complete], () => {
      const film = to => tap('resume', { film: name }, () => { location.hash = to; });
      if (!f.video && !f.complete && !f.stills.length) { tab = 'script'; queueMicrotask(show); return h('div.empty', new Pip('write').el, h('h2', 'The script is ready'), h('p', 'Read it on the right. Click any line to change its words or its feeling. Nothing is filmed until you say so.'), h('div.row', h('button.main', { onclick: () => film('#/making') }, 'Film it'))); }
      if (!f.video) return h('div.empty', new Pip('sorry').el, h('p', 'This film was stopped before it was finished.'), h('div.row', h('button.main', { onclick: () => tap('resume', { film: name }, () => { location.hash = '#/making'; }) }, 'Carry on'), f.complete && h('button.pill', { onclick: () => tap('render', { film: name, draft: true }) }, 'Draw it as it is')));
      const t = video.currentTime; video.poster = picture(f); video.src = `/film/${name}/video?v=${f.video}`; if (t) video.addEventListener('loadedmetadata', () => { video.currentTime = Math.min(t, video.duration); }, { once: true });
      if (start !== null) { const s = start; start = null; video.addEventListener('loadedmetadata', () => jump(s, true), { once: true }); }
      return video;
    });
    transport.hidden = page.querySelector('.reel').hidden = !f.video;
    redraw(shots, [f.video, f.pictured, f.shots.map(s => [s.id, s.start, s.end])], () => f.shots.map((s, i) => h('button', { style: { 'flex-grow': s.end - s.start }, title: s.action, 'aria-label': `Shot ${i + 1}, at ${clock(s.start)}`, onclick: () => jump(s.start, true) }, f.pictured && h('img', { src: picture(f, s.start + (s.end - s.start) * .45), alt: '', loading: 'lazy' }))));
    const old = f.video && !mine && (f.stale || f.draft);
    notice.hidden = !old;
    redraw(notice, [f.stale, f.draft], () => [h('span', f.stale ? 'Your last change is not in this video yet.' : 'This is a quick version, at half size.'), f.stale && h('button.pill', { onclick: () => tap('render', { film: name, draft: true }) }, 'Quick version'), h('button.pill', { onclick: () => tap('render', { film: name, draft: false }) }, 'Full quality')]);
    show(); busy(); tick();
  }

  function busy() {
    const live = store.live?.film === name ? store.live : null; work.hidden = !live;
    if (live) {
      if (!work.firstChild) work.append(pip.el, h('div', h('b'), h('div.meter'), h('small')), h('button.pill', { onclick: () => tap('stop') }, icon('stop', 14), 'Stop'));
      pip.play(actFor(live)); const p = live.progress;
      $('b', work).textContent = live.stopping ? 'Stopping' : p?.active[0] || live.doing || 'Reading your film'; $('small', work).textContent = p ? `${Math.round(p.percent)}%, about ${time(p.left)} left` : `${time(Date.now() / 1000 - live.began)} so far`;
      redraw($('.meter', work), p ? Math.round(p.percent) : 'none', () => p ? bar(p.percent) : h('div.bar.wait', h('i')));
    }
    const low = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 60, waiting = store.state.queue.filter(j => j.film === name && j.kind === 'talk'), answer = live?.kind === 'talk';
    if (f && redraw(chat, [f.chat.length, f.chat.at(-1)?.at, waiting.map(j => j.id), answer && [live.reply, live.feed.length, live.feed.at(-1)?.text, live.doing], store.online, !!live], () => [
      !f.chat.length && !answer && h('div.hello', new Pip('idle').el, h('h2', 'What should be different?'), h('p', 'Say it the way you would to a person. The director changes the film and shows you.')),
      ...f.chat.map((c, i) => h(`div.msg.${c.who}`, c.film && Date.now() / 1000 - c.at < 600 && new Pip('done').el, c.who === 'problem' && i === f.chat.length - 1 && new Pip('sorry').el, c.who === 'flick' ? prose(c.text) : h('p', c.text), c.given?.length ? h('p.with', icon('copy', 14), c.given.join(', ')) : null, c.options?.length && i === f.chat.length - 1 && !live ? h('div.answers', c.options.map(o => h('button.pill', { onclick: () => send(o) }, o))) : null, c.did?.length ? fold(`${c.did.length} ${c.did.length === 1 ? 'step' : 'steps'}`, h('ol', c.did.map(d => h('li', d)))) : null, c.detail && fold('What went wrong', h('p', c.detail)), i === f.chat.length - 1 && !live && (c.fix === 'resume' ? h('button.pill', { onclick: () => tap('resume', { film: name }, () => { location.hash = '#/making'; }) }, 'Carry on') : c.fix === 'redraw' && h('button.pill', { onclick: () => tap('render', { film: name, draft: !!c.draft }) }, 'Draw it again')), c.fix === 'accounts' && h('a.pill', { href: '#/settings/accounts' }, 'Open accounts'), c.fix === 'model' && h('a.pill', { href: '#/settings/model' }, 'Choose another model'), h('time', { title: new Date(c.at * 1000).toLocaleString() }, ago(c.at)))),
      answer && h('div.msg.flick.now', h('ol', live.feed.slice(-6).map(d => h('li', { title: d.detail || null }, d.text === 'Steps' ? h('span.steps', d.detail) : d.text))), live.reply && prose(live.reply), !live.reply && h('p.doing', live.doing || 'Reading your film')),
      ...waiting.map(j => h('div.waiting', h('span', `Next: ${j.text}`), h('button.quiet', { onclick: () => tap('forget', { job: j.id }) }, 'Take it back'))),
    ]) && (low || answer)) chat.scrollTop = chat.scrollHeight;
    starters.hidden = !f || f.chat.some(c => c.who === 'you' && c.text !== f.brief) || !!live;
  }

  function show() {
    for (const t of tabs.children) t.setAttribute('aria-selected', String(t.dataset.id === tab)); side.setAttribute('aria-labelledby', `tab-${tab}`);
    const want = { talk, script, notes, post }[tab]; if (side.firstChild !== want) { side.replaceChildren(want); if (want === talk) { chat.scrollTop = chat.scrollHeight; box.fit(); } }
    if (!f) return;
    redraw(starters, 1, () => STARTERS.map(t => h('button.idea', { onclick: () => { box.value = typed[name] = t; box.fit(); box.focus(); } }, t)));
    redraw(script, [f.shots, editing, f.video > 0, f.complete, store.live?.film === name && store.live.kind === 'line'], () => f.shots.map((s, i) => h('section', h('button.shot', { onclick: () => jump(s.start, true), disabled: !f.video }, h('b', `Shot ${i + 1}`), h('span', clock(s.start))), s.action && h('p.action', s.action), (f.video || f.complete) && h('button.quiet.redo', { onclick: () => redo(i, s) }, icon('wand', 16), 'Redo this shot'), s.lines.map(l => editing === l.id ? editor(l) : h('div.line', { 'data-line': l.id }, h('button.words', { onclick: () => jump(l.start, true), disabled: !f.video }, h('b', l.who), h('span', l.text), h('small', l.emotion)), h('button.round', { 'aria-label': `Change this line: ${l.text}`, title: 'Change this line', onclick: () => { editing = l.id; show(); $('textarea', script)?.focus(); } }, icon('pen', 16)))))));
    if (tab === 'post') redraw(post, [f.video, f.title, f.logline, f.draft], () => f.video ? posting() : h('p', 'There is no video to post yet.'));
    redraw(notes, [f.brief, f.scores, f.fixes, f.sources, f.folder], () => [f.logline && h('p.logline', f.logline), f.brief && h('section', h('h2', 'You asked for'), h('p', f.brief)),
      Object.keys(f.scores).length > 0 && h('section', h('h2', 'The director’s own score'), h('dl', Object.entries(f.scores).map(([k, v]) => h('div', h('dt', k[0].toUpperCase() + k.slice(1)), h('dd', `${v} of 10`))))),
      f.fixes.length > 0 && h('section', h('h2', 'What it fixed after watching'), h('ul', f.fixes.map(x => h('li', x)))),
      f.sources.length > 0 && h('section', h('h2', 'Where the facts come from'), h('ul', f.sources.map(x => h('li', x.claim, ' ', /^https?:\/\//.test(x.url || '') ? h('a', { href: x.url, target: '_blank', rel: 'noreferrer' }, x.name || x.url) : x.name)))),
      h('section', h('h2', 'On your computer'), h('p.path', f.folder))]);
  }

  function editor(l) {
    const words = field({ value: l.text, 'aria-label': 'Words', maxLength: 400 }, () => go()), feeling = h('select', { 'aria-label': 'Feeling' }, store.choices.emotions.map(e => h('option', { value: e, selected: e === l.emotion }, e)));
    const go = () => act('line', { film: name, line: l.id, text: words.value, emotion: feeling.value }).then(() => { editing = null; show(); }, e => toast(sentence(e.message), { bad: true }));
    return h('div.editor', { onkeydown: e => { if (e.key === 'Escape') { editing = null; show(); } } }, h('b', l.who), words, h('div.row', h('label', 'Feeling ', feeling), h('span.grow'), h('button.quiet', { onclick: () => { editing = null; show(); } }, 'Cancel'), h('button.main', { onclick: go }, 'Record this line')));
  }

  show(); load();
  return { update(kind) { if (gone) return; if (kind === 'film' || kind === 'state') load(); else if (f) busy(); }, leave() { video.pause(); removeEventListener('keydown', keys); } };
}
