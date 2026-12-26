// Accounts, how new films start, and how the studio looks and sounds.
import { h, $, store, ask, act, tap, toast, sentence, icon, redraw, segments, toggle } from './base.js';
import { lengthField } from './home.js';
import { picker, forgetModels } from './picker.js';
import { chime } from './main.js';

const PLACES = { moss: 'Moss', blueberry: 'Blueberry', plum: 'Plum', midnight: 'Midnight', daylight: 'Daylight' };
const set = change => { Object.assign(store.state.prefs, change); tap('prefs', change); };
const keep = change => { Object.assign(store.state.options, change); tap('options', change); };

export default function settings(main, part) {
  const part_ = (id, title, ...kids) => h('section', { id: `set-${id}` }, h('h2', title), kids), accounts = h('div.accounts'), connectors = h('div'), limits = h('div'), length = h('div');
  const wants = h('textarea.wants', { rows: 6, 'aria-label': 'What you want in every film', placeholder: 'No jokes about food. Always start in the middle of something. My heroes are never children.', maxLength: 6000 });
  ask('memory').then(r => { wants.value = r.text; }, () => {});
  const page = h('div.settings', h('h1', 'Settings'), h('nav.jump', { 'aria-label': 'Settings' }, [['accounts', 'Accounts'], ['model', 'Model'], ['films', 'New films'], ['memory', 'Every film'], ['after', 'After a change'], ['looks', 'How it looks'], ['connectors', 'Connectors']].map(([id, label]) => h('button', { onclick: () => { const s = $(`#set-${id}`); s.scrollIntoView({ behavior: 'smooth' }); s.tabIndex = -1; s.focus({ preventScroll: true }); } }, label))),
    part_('accounts', 'Accounts', h('p.hint', 'Flick thinks with an agent on this computer, on your own plan or your own key.'), accounts),
    part_('model', 'Model', h('div.card', picker({})), limits),
    part_('films', 'New films', h('div.card', segments('Kind of film', store.choices.formats.map(f => ({ id: f.id, label: f.label })), store.state.options.format, v => { keep({ format: v }); length.replaceChildren(lengthField()); }), segments('Shape', store.choices.aspects, store.state.options.aspect, v => keep({ aspect: v })), length, segments('Look', store.choices.looks.map(({ id, label }) => ({ id, label })), store.state.options.look, v => keep({ look: v })), segments('Care taken', store.choices.paces, store.state.options.pace, v => keep({ pace: v }), { column: true }))),
    part_('memory', 'Every film', h('p.hint', 'What you always want, and never want. Flick reads this before it writes, directs or changes anything. In a chat, a line that starts with # adds to it.'), h('div.card', wants, h('div.row', h('span.grow'), h('button.pill', { onclick: () => act('memory', { text: wants.value }).then(() => toast('Saved. The next film will know.'), e => toast(sentence(e.message), { bad: true })) }, 'Save')))),
    part_('after', 'After a change', h('div.card', segments('When you change a finished film', [{ id: 'draft', label: 'Draw a quick version', about: 'half size, so you see it soon' }, { id: 'full', label: 'Draw it in full', about: 'takes longer' }, { id: 'off', label: 'Wait for me', about: 'you press the button' }], store.state.prefs.after_change, v => set({ after_change: v }), { column: true }),
      toggle('Play a sound when a film is ready', null, store.state.prefs.sound, v => { set({ sound: v }); if (v) chime(); }), toggle('Tell me when I am in another window', 'Your browser will ask you first', store.state.prefs.notify, async v => { if (v && await Notification.requestPermission() !== 'granted') { toast('Your browser did not allow it. You can change that beside the address.', { bad: true }); settingsAgain(); return; } set({ notify: v }); }))),
    part_('looks', 'How it looks', h('div.card', h('fieldset.backdrops', h('legend', 'Backdrop'), h('div', store.choices.backdrops.map(b => h('label', { 'data-backdrop': b }, h('input', { type: 'radio', name: 'backdrop', checked: store.state.prefs.backdrop === b, onchange: () => { document.documentElement.dataset.backdrop = b; set({ backdrop: b }); } }), h('i'), h('span', PLACES[b]))))),
      toggle('Show Pip', 'The little one who acts out the work', store.state.prefs.pip, v => { document.documentElement.classList.toggle('alone', !v); set({ pip: v }); }), toggle('Let Pip move', null, store.state.prefs.motion, v => set({ motion: v })))),
    part_('connectors', 'Connectors', h('p.hint', 'Tools you have already connected to your agent. The writer may use the ones you switch on. Those from claude.ai need your plan, not a key.'), connectors));
  main.replaceChildren(page); length.append(lengthField());
  const settingsAgain = () => settings(main, 'after');
  if (part) requestAnimationFrame(() => $(`#set-${part}`)?.scrollIntoView());

  const blocks = Object.keys(store.choices.backends).map(b => account(b)); accounts.append(...blocks.map(b => b.el));
  (async () => {
    const b = store.state.agent.backend; if (!b || !store.state.agent.installed.includes(b)) return connectors.replaceChildren(h('p.hint', 'Add an agent first.'));
    connectors.replaceChildren(h('div.card', h('p.hint', `Asking ${store.choices.backends[b]}`)));
    try { const { names } = await ask('connectors', { backend: b }); connectors.replaceChildren(h('div.card', names.length ? names.map(n => toggle(n, null, store.state.connectors.includes(n), on => { const now = new Set(store.state.connectors); on ? now.add(n) : now.delete(n); store.state.connectors = [...now]; tap('connectors', { names: [...now] }); })) : h('p', `Nothing is connected to ${store.choices.backends[b]} yet. Connect something there, and it appears here.`))); } catch (e) { connectors.replaceChildren(h('div.card', h('p', sentence(e.message)))); }
  })();

  return {
    update(kind) {
      if (kind === 'sign_in') for (const b of blocks) b.signing();
      const s = store.state;
      redraw(limits, [s.limits, s.clock], () => [s.limits.length > 0 && h('dl.facts', s.limits.map(l => h('div', h('dt', l.name), h('dd', `${l.used}% used, starts again ${new Date(l.resets * 1000).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`)))), s.clock && h('p.hint', `Over your last ${s.clock.runs} ${s.clock.runs === 1 ? 'film' : 'films'}, the percentage was off by ${s.clock.percent} points and the time left by ${s.clock.time}%, on average.`)]);
    },
  };
}

/** One agent: is it here, who pays, and how to change that. */
function account(b) {
  const name = store.choices.backends[b], el = h('div.card.account', { 'data-agent': b }), sign = h('div.signing'); let now = null, panel = null, providers = null;
  const load = async () => { try { now = await ask('account', { backend: b }); draw(); } catch (e) { el.replaceChildren(h('h3', name), h('p', sentence(e.message)), h('button.pill', { onclick: load }, 'Try again')); } };
  const change = (what, body = {}) => act(what, { backend: b, ...body }).then(r => { now = r; panel = null; forgetModels(b); draw(); return true; }, e => { toast(sentence(e.message), { bad: true }); return false; });
  const start = (body = {}) => act('sign_in', { backend: b, ...body }).then(r => { store.signIn = r; panel = 'sign'; draw(); }, e => toast(sentence(e.message), { bad: true }));
  const button = (label, go, cls = 'pill') => h(`button.${cls}`, { onclick: go }, label);

  function keyForm(given = {}) {
    const key = h('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: given.hint || 'Paste the key', 'aria-label': `API key for ${given.name || name}` });
    const send = async e => { e.preventDefault(); if (!key.value.trim()) return key.focus(); go.disabled = true; const ok = await change('add_key', { key: key.value, provider: given.id }); key.value = ''; go.disabled = false; if (ok) toast(`The key for ${given.name || name} is saved on this computer.`); };
    const go = h('button.main', { type: 'submit' }, 'Save key');
    requestAnimationFrame(() => key.focus());
    return h('form.keyform', { onsubmit: send }, key, go, button('Cancel', () => { panel = null; draw(); }, 'quiet'), given.where && h('p.hint', 'Make one at ', h('a', { href: given.where, target: '_blank', rel: 'noreferrer' }, new URL(given.where).host), '. You pay for what each film uses.'));
  }
  function providerForm() {
    const find = h('input', { type: 'search', placeholder: 'Find a provider', 'aria-label': 'Find a provider', oninput: () => list() }), rows = h('div.models'), step = h('div');
    const list = () => { const want = find.value.trim().toLowerCase(); rows.replaceChildren(...(providers || []).filter(p => `${p.name} ${p.id}`.toLowerCase().includes(want)).slice(0, want ? 60 : 12).map(p => h('button.model', { onclick: () => choose(p) }, h('span', h('b', p.name))))); };
    const choose = p => { rows.hidden = find.hidden = true; step.replaceChildren(h('h4', p.name), ...p.sign_in.map(m => button(m.label, () => start({ provider: p.id, method: m.id }))), p.key ? keyForm(p) : ''); };
    if (providers) list(); else { rows.append(h('div.model.wait'), h('div.model.wait')); ask('providers').then(r => { providers = r.providers; list(); }, e => toast(sentence(e.message), { bad: true })); }
    return h('div.providers', find, rows, step, button('Cancel', () => { panel = null; draw(); }, 'quiet'));
  }

  function draw() {
    const a = now; if (!a) return;
    const status = h(`span.status${a.signed_in || a.use === 'key' ? '.ok' : ''}`, !a.installed ? 'Not installed' : a.use === 'key' && a.key ? 'Using an API key' : a.signed_in ? 'Signed in' : 'Not signed in'), out = [h('div.row', h('h3', name), status)];
    if (!a.installed) out.push(h('p', 'Run this in a terminal, then come back.'), h('div.command', h('code', a.install), h('button.round', { 'aria-label': 'Copy the command', onclick: () => navigator.clipboard.writeText(a.install).then(() => toast('Copied.')) }, icon('copy', 18))), button('Check again', load));
    else if (b === 'opencode') {
      out.push(a.connections.length ? h('ul.connections', group(a.connections).map(c => h('li', h('b', c.name), h('small', c.ours ? 'key added here' : c.env ? 'key from your environment' : c.count > 1 ? `${c.count} saved in OpenCode` : 'saved in OpenCode'), c.ours && button('Remove', () => change('remove_key', { connection: c.id }), 'quiet')))) : h('p', 'OpenCode works with many providers. Add a key or sign in to one.'));
      if (!panel) out.push(button('Add a provider', () => { panel = 'provider'; draw(); }));
    } else {
      const both = b === 'claude' && a.signed_in && a.key;
      if (a.signed_in) out.push(h('p', a.who && h('span.who', a.who), a.who && a.plan && ', ', a.plan && `${a.plan[0].toUpperCase()}${a.plan.slice(1)}${/key|gpt/i.test(a.plan) ? '' : ' plan'}`));
      if (both) out.push(segments('Who pays for a film', [{ id: 'account', label: 'Your plan', about: 'counts towards its limits' }, { id: 'key', label: 'Your API key', about: `${a.key}; billed by use` }], a.use, v => change('pay_with', { how: v }), { column: true }));
      else if (a.key && a.use === 'key') out.push(h('p', `API key ${a.key}; billed by use.`));
      else if (a.key && b === 'claude') out.push(h('p', `There is an API key ${a.key}.`), button('Pay with that key', () => change('pay_with', { how: 'key' })));
      if (!panel) out.push(h('div.row', !a.signed_in && h('button.main', { onclick: () => start() }, `Sign in with ${b === 'claude' ? 'Claude' : 'ChatGPT'}`), button(a.key_is_ours ? 'Change the key' : 'Use an API key', () => { panel = 'key'; draw(); }), a.key_is_ours && button('Remove the key', () => change('remove_key'), 'quiet'), a.signed_in && button('Sign out', () => { panel = 'out'; draw(); }, 'quiet')));
      if (panel === 'out') out.push(h('div.confirm', h('p', `This signs ${name} out everywhere on this computer, not only in Flick.`), h('div.row', button('Sign out', () => change('sign_out')), button('Stay signed in', () => { panel = null; draw(); }, 'quiet'))));
      if (panel === 'key') out.push(keyForm(b === 'claude' ? { hint: 'sk-ant-…', where: 'https://platform.claude.com/settings/keys' } : { hint: 'sk-…', where: 'https://platform.openai.com/api-keys' }));
    }
    if (panel === 'provider') out.push(providerForm());
    if (panel === 'sign') out.push(sign);
    el.replaceChildren(...out.filter(Boolean)); signing();
  }
  function signing() {
    const s = store.signIn; if (!s || s.backend !== b || panel !== 'sign') return;
    if (s.state === 'done') { panel = null; forgetModels(b); toast(`${name} is signed in.`); return load(); }
    if (s.state === 'stopped') { panel = null; return draw(); }
    redraw(sign, s, () => {
      if (s.state === 'failed') return [h('p', sentence(s.says)), button('Try again', () => start()), button('Cancel', () => { panel = null; draw(); }, 'quiet')];
      if (!s.url) return h('p', 'Opening the sign-in page');
      const code = h('input', { autocomplete: 'off', spellcheck: false, placeholder: 'Paste the code here', 'aria-label': 'Code from the sign-in page' });
      return [h('p', 'Finish signing in on the page that opened in your browser. This changes by itself when you are done.'), s.says && h('p', s.says), h('div.row', h('a.pill', { href: s.url, target: '_blank', rel: 'noreferrer' }, icon('out', 18), 'Open the page again'), button('Cancel', () => act('sign_in_cancel'), 'quiet')),
        s.needs_code && h('form.keyform', { onsubmit: e => { e.preventDefault(); tap('sign_in_code', { code: code.value }); } }, code, h('button.pill', { type: 'submit' }, 'Use this code'), h('p.hint', 'Only if the page gives you one.'))];
    });
  }
  el.append(h('div.row', h('h3', name), h('span.status', 'Looking')), h('div.model.wait')); load();
  return { el, signing };
}

/** Several sign-ins with one provider are one row; a key added here keeps its own, because it can be removed here. */
function group(list) {
  const out = new Map();
  for (const c of list) { const k = c.ours ? c.id : c.provider, g = out.get(k); if (g) g.count++; else out.set(k, { ...c, count: 1, env: !c.id }); }
  return [...out.values()];
}
