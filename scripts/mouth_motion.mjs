#!/usr/bin/env node
// Merge Rhubarb mouth cues into a rig-c motion spec as a jaw rotation track.
//   node mouth_motion.mjs <mouth.json> <motion.json> [--bone jaw] [--max 12] [--animation talk]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const [mouthPath, motionPath, ...rest] = process.argv.slice(2);
if (!mouthPath || !motionPath) {
  console.error('usage: mouth_motion.mjs <mouth.json> <motion.json> [--bone jaw] [--max 12] [--animation talk]');
  process.exit(2);
}
const flag = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};
const bone = flag('bone', 'jaw');
const max = Math.max(0, +flag('max', 12) || 12);
const name = flag('animation', 'talk');

// Rhubarb shape -> fraction of the maximum jaw opening. A and X are closed.
const OPEN = { X: 0, A: 0, B: 0.55, C: 0.35, D: 0.6, E: 0.8, F: 0.45, G: 0.4, H: 0.65 };

const mouth = JSON.parse(readFileSync(mouthPath, 'utf8'));
const cues = mouth.mouthCues || mouth.cues || [];
if (!Array.isArray(cues) || !cues.length) {
  console.error(`${mouthPath}: no mouthCues`);
  process.exit(1);
}

const duration = Math.max(
  Number(mouth.metadata?.duration) || 0,
  ...cues.map((c) => Number(c.end) || 0),
);
const keys = [];
for (const cue of cues) {
  const t = Math.min(duration, Math.max(0, Number(cue.start) || 0));
  const shape = String(cue.value || 'X').toUpperCase();
  const v = Math.round((OPEN[shape] ?? 0.4) * max * 100) / 100;
  const last = keys[keys.length - 1];
  if (last && Math.abs(last.t - t) < 0.001) last.v = [v];
  else keys.push({ t, v: [v], ease: 'lip' });
}
if (keys[keys.length - 1].t < duration) keys.push({ t: duration, v: [0], ease: 'lip' });

const motion = JSON.parse(readFileSync(motionPath, 'utf8'));
if (motion.spec !== 'rigc-motion/1') {
  console.error(`${motionPath}: expected rigc-motion/1, got ${motion.spec}`);
  process.exit(1);
}
motion.easings ||= {};
motion.easings.lip ||= [0, 0, 1, 1];
motion.animations ||= {};
motion.animations[name] = {
  duration: Math.round(duration * 1000) / 1000,
  loop: false,
  note: `Jaw track from ${mouthPath}; Rhubarb shapes mapped to ${max} degrees.`,
  tracks: [{ bone, property: 'rotate', keys }],
};

const rigPath = join(dirname(resolve(motionPath)), 'rig.json');
if (existsSync(rigPath)) {
  const rig = JSON.parse(readFileSync(rigPath, 'utf8'));
  const bones = new Set((rig.bones || []).map((b) => b.name));
  if (!bones.has(bone)) console.warn(`warning: ${rigPath} has no bone "${bone}"; add it to the rig before building`);
}

writeFileSync(motionPath, JSON.stringify(motion, null, 2) + '\n');
console.log(`${motionPath}: ${name} ${duration.toFixed(2)}s, ${keys.length} key(s) on ${bone}`);
