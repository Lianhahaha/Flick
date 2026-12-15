// Pip acts out what the agent is doing. Each act is a see-through film made by Flick itself (see flick/web/crew).
import { h, store } from './base.js';

const DROP = { idle: 0, type: 0, write: 2, voice: 0, stage: 8.4, look: 7, draw: 4.8, done: 0, sorry: 0 };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || store.state?.prefs.motion === false;

export class Pip {
  constructor(act = 'idle', cls = '') { this.el = h(`div.pip${cls && '.' + cls}`, { 'aria-hidden': 'true' }); this.act = null; this.play(act); }

  play(act) {
    if (act === this.act && this.still === still()) return;
    this.act = act; this.still = still();
    const old = [...this.el.children], src = `/app/pip/${act}`, style = { '--drop': `${DROP[act]}%` };
    const next = this.still ? h('img', { src: `${src}.webp`, alt: '', style }) : h('video', { src: `${src}.webm`, poster: `${src}.webp`, muted: true, loop: true, autoplay: true, playsInline: true, disablePictureInPicture: true, style });
    this.el.append(next);
    // The old act stays until the new one has a picture, then they change over once.
    const swap = () => { next.classList.add('on'); for (const x of old) { x.classList.remove('on'); setTimeout(() => x.remove(), 260); } };
    if (this.still || !old.length) swap(); else { next.addEventListener('loadeddata', swap, { once: true }); setTimeout(swap, 900); }
  }
}

const ACT = { write: 'write', 'write-facts': 'write', edit: 'write', voices: 'voice', block: 'stage', stills: 'look', look: 'look', draft: 'draw', line: 'voice', render: 'draw' };
/** What Pip should be doing for this work. Two steps at once take turns. */
export function actFor(live) {
  if (!live) return 'idle';
  const now = (live.progress?.steps || []).filter(s => s.state === 'now');
  if (!now.length) return live.kind === 'render' ? 'draw' : 'write';
  return ACT[now[Math.floor(Date.now() / 9000) % now.length].kind] || 'write';
}
