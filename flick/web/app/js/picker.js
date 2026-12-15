// Which agent, which model, and how hard it thinks.
import { h, ask, act, store, toast, sentence, segments, icon } from './base.js';

const LEVEL = { minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' };
export const level = e => e ? LEVEL[e] || e[0].toUpperCase() + e.slice(1) : 'Auto';
export const brain = () => { const a = store.state.agent; return a.backend ? `${a.model_name.replace(/ \(.*\)$/, '')} · ${level(a.effort)}` : 'Choose a model'; };
const known = {};
export const forgetModels = b => { delete known[b]; };

export function picker({ close = () => {} } = {}) {
  const box = h('div.picker'), list = h('div.models', { role: 'radiogroup', 'aria-label': 'Model' }), effort = h('div'), find = h('input', { type: 'search', placeholder: 'Find a model', 'aria-label': 'Find a model', oninput: () => draw() });
  const a = store.state.agent; let backend = a.backend || 'claude', chosen = { backend: a.backend, model: a.model || 'default', effort: a.effort }, shown = null;

  const use = async next => {
    const before = chosen; chosen = next; draw();
    try { await act('agent', { backend: next.backend, model: next.model === 'default' ? null : next.model, effort: next.effort }); } catch (e) { chosen = before; draw(); toast(sentence(e.message), { bad: true }); }
  };
  function draw() {
    effort.replaceChildren();
    if (!shown) return;
    const want = find.value.trim().toLowerCase(), rows = shown.filter(m => `${m.name} ${m.id} ${m.about}`.toLowerCase().includes(want)); find.hidden = shown.length < 9;
    const focused = list.contains(document.activeElement) && document.activeElement.value, top = list.scrollTop;
    list.replaceChildren(...rows.slice(0, 120).map(m => {
      const on = chosen.backend === backend && chosen.model === m.id;
      // A level the next model does not have would be refused, so it goes back to automatic.
      return h('label.model', h('input', { type: 'radio', name: 'model', value: m.id, checked: on, onchange: () => use({ backend, model: m.id, effort: m.efforts.includes(chosen.effort) ? chosen.effort : null }) }), h('span', h('b', m.name), m.about && h('small', m.about)), on && icon('check', 18));
    }), ...(rows.length ? [] : [h('p.hint', `Nothing here is called “${find.value}”.`)]));
    list.scrollTop = top; if (focused) [...list.querySelectorAll('input')].find(i => i.value === focused)?.focus({ preventScroll: true });
    const now = shown.find(m => chosen.backend === backend && m.id === chosen.model);
    if (now?.efforts.length) effort.append(segments('How hard it thinks', [{ id: null, label: 'Auto' }, ...now.efforts.map(e => ({ id: e, label: level(e) }))], chosen.effort, e => use({ ...chosen, effort: e })), h('p.hint', chosen.effort ? 'Higher is better at story and staging, slower, and uses more of your plan.' : 'Auto follows the pace of the film.'));
    else if (now) effort.append(h('p.hint', 'This model has one way of thinking.'));
  }
  // The list has a height only once it is on the page.
  const centre = () => { const on = list.querySelector('label:has(:checked)'); if (on) list.scrollTop += on.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - on.offsetHeight) / 2; };
  async function open(b) {
    backend = b; shown = null; find.value = ''; find.hidden = true; effort.replaceChildren(); const mine = known[b];
    for (const t of tabs.children) t.setAttribute('aria-selected', String(t.dataset.id === b));
    if (!store.state.agent.installed.includes(b)) return list.replaceChildren(h('div.gone', h('p', `${store.choices.backends[b]} is not installed on this computer.`), h('a.pill', { href: '#/settings/accounts', onclick: close }, 'See how to add it')));
    if (!mine) list.replaceChildren(...[1, 2, 3].map(() => h('div.model.wait', { 'aria-hidden': 'true' })), h('p.hint', `Asking ${store.choices.backends[b]} what your account offers`));
    try { const found = mine || (known[b] = (await ask('models', { backend: b })).models); if (backend === b) { shown = found; draw(); requestAnimationFrame(centre); } }
    catch (e) { if (backend === b) list.replaceChildren(h('div.gone', h('p', sentence(e.message)), h('a.pill', { href: '#/settings/accounts', onclick: close }, 'Open accounts'))); }
  }
  const tabs = h('div.tabs', { role: 'tablist', 'aria-label': 'Agent' }, Object.entries(store.choices.backends).map(([id, name]) => h('button', { role: 'tab', 'data-id': id, onclick: () => open(id) }, name)));
  box.append(tabs, find, list, effort); open(backend);
  return box;
}
