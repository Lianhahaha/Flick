// Drives headless Chrome over its debugging protocol and pipes frames to ffmpeg.
// Node's built-ins only: nothing to install.
//   node render.mjs <film dir> --out film.mp4 [--audio mix.wav] [--scale 1] [--samples 4] [--from s] [--to s] [--workers 2]
//   node render.mjs <film dir> --stills 1.0,2.5 --out dir
//   node render.mjs <film dir> --limbs --out arms.json      where every arm is on every frame
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, audio: { type: 'string' }, scale: { type: 'string', default: '1' }, look: { type: 'string', default: '' }, samples: { type: 'string', default: '1' }, from: { type: 'string' }, to: { type: 'string' }, stills: { type: 'string' }, workers: { type: 'string', default: '2' }, captions: { type: 'string', default: '1' }, words: { type: 'boolean' }, limbs: { type: 'boolean' }, progress: { type: 'boolean' }, crf: { type: 'string', default: '20' }, serve: { type: 'boolean' } } });
const film = resolve(positionals[0]), stage = import.meta.dirname, root = resolve(stage, '../..');

function chrome() {
  const found = [process.env.FLICK_CHROME, join(root, 'tools/chrome/chrome-linux64/chrome')];
  const cache = join(homedir(), '.cache/ms-playwright');
  if (existsSync(cache)) for (const d of readdirSync(cache)) if (d.startsWith('chromium-')) found.push(join(cache, d, 'chrome-linux64/chrome'), join(cache, d, 'chrome-linux/chrome'));
  found.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/brave', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
  const hit = found.find(p => p && existsSync(p)); if (!hit) throw new Error('No Chrome found. Set FLICK_CHROME to its path.'); return hit;
}

// ---------------------------------------------------------------- server
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const MOUNTS = { '/stage/': stage, '/film/': film, '/build/': join(film, 'build') };
// A film's scene.js was written by a model. It can draw, but it cannot call anybody.
const ONLY_HERE = "default-src 'self' 'unsafe-inline' data: blob:; object-src 'none'; frame-src 'none'; form-action 'none'";
const arrived = new Map(); let onFrame = () => {};
const server = createServer(async (q, s) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (q.method === 'POST' && path.startsWith('/frame/')) { const parts = []; for await (const p of q) parts.push(p); arrived.set(+path.slice(7), Buffer.concat(parts)); await onFrame(); s.end('ok'); return; }
  if (path === '/favicon.ico') { s.writeHead(204).end(); return; }
  const mount = Object.keys(MOUNTS).find(m => path.startsWith(m)), base = mount && resolve(MOUNTS[mount]), file = path === '/' ? join(stage, 'index.html') : mount && resolve(base, path.slice(mount.length));
  if (!file || (mount && !file.startsWith(base + sep)) || !existsSync(file) || !statSync(file).isFile()) { s.writeHead(404).end(); return; }
  s.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'content-security-policy': ONLY_HERE }); createReadStream(file).pipe(s);
}).listen(o.serve ? 5190 : 0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}/?scale=${o.scale}&samples=${o.samples}&captions=${o.captions}&look=${encodeURIComponent(o.look)}`;
if (o.serve) { console.log(`preview: ${url}&t=0`); await new Promise(() => {}); }

// ---------------------------------------------------------------- browser
const profile = mkdtempSync(join(tmpdir(), 'flick-chrome-'));
const nvidia = '/usr/share/glvnd/egl_vendor.d/10_nvidia.json', env = { ...process.env };
if (process.platform === 'linux' && existsSync(nvidia)) Object.assign(env, { __NV_PRIME_RENDER_OFFLOAD: '1', __GLX_VENDOR_LIBRARY_NAME: 'nvidia', __EGL_VENDOR_LIBRARY_FILENAMES: nvidia });
const gl = process.platform === 'linux' ? ['--use-angle=gl-egl'] : [];
const browser = spawn(chrome(), ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...gl, '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
let failed = true;
const stop = () => { browser.kill(); server.close(); server.closeAllConnections(); };
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(signal, () => { stop(); process.exit(code); });
const endpoint = await new Promise((ok, no) => { let log = ''; browser.stderr.on('data', d => { log += d; const m = log.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); browser.on('exit', () => no(new Error('Chrome quit:\n' + log.slice(-1500)))); });
const socket = new WebSocket(endpoint); await once(socket, 'open');
let serial = 0; const waiting = new Map(), troubles = [];
socket.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
  else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) troubles.push(m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 1800));
  else if (m.method === 'Runtime.exceptionThrown') troubles.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++serial; waiting.set(id, { ok, no }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
async function open() {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Runtime.enable', {}, sessionId);
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send('Page.navigate', { url }, sessionId);
  for (const started = Date.now(); ;) {
    const title = await run('document.title').catch(() => ''); if (title === 'ready') break;
    if (title.startsWith('failed') || Date.now() - started > 180e3) throw new Error(`${title || 'timed out'}\n${[...new Set(troubles)].join('\n')}`);
    await new Promise(r => setTimeout(r, 100));
  }
  return run;
}

// ---------------------------------------------------------------- work
try {
  const run = await open(), info = await run('({frames: flick.frames, fps: flick.fps, width: flick.width, height: flick.height})');
  if (o.words) writeFileSync(join(stage, 'library/words.json'), JSON.stringify(await run(`import('/stage/library/direct.js').then(m => m.WORDS)`), null, 1) + '\n');
  else if (o.limbs) { const all = []; for (let n = 0; n < info.frames; n += 100) all.push(...await run(`Array.from({ length: ${Math.min(100, info.frames - n)} }, (_, i) => flick.limbs((${n} + i) / flick.fps))`)); writeFileSync(o.out, JSON.stringify(all.filter(Boolean))); }
  else if (o.stills) {
    mkdirSync(o.out, { recursive: true }); const notes = [], wanted = o.stills.split(',').map(Number); let shot = 0;
    for (const t of wanted) { const n = Math.min(info.frames - 1, Math.round(t * info.fps)); await run(`flick.shootFrame(${n}, .92)`); writeFileSync(join(o.out, `${t.toFixed(2).padStart(6, '0')}.jpg`), arrived.get(n)); arrived.delete(n); notes.push(...await run(`flick.report(${n / info.fps})`)); if (o.progress) console.log(`@${++shot}/${wanted.length}`); }
    writeFileSync(join(o.out, 'report.json'), JSON.stringify(notes));
  } else {
    const first = o.from ? Math.round(o.from * info.fps) : 0, last = o.to ? Math.min(info.frames, Math.round(o.to * info.fps)) : info.frames, count = last - first;
    const sound = o.audio ? ['-ss', String(first / info.fps), '-t', String(count / info.fps), '-i', o.audio] : [];
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'mjpeg', '-i', '-', ...sound, '-map', '0:v', ...(o.audio ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '256k'] : []), '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', o.crf, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', o.out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const finished = once(ff, 'exit'); let next = first; const began = Date.now();
    onFrame = async () => { while (arrived.has(next)) { const b = arrived.get(next); arrived.delete(next++); if (!ff.stdin.write(b)) await once(ff.stdin, 'drain'); if (o.progress) { if ((next - first) % 5 === 0 || next === last) console.log(`@${next - first}/${count}`); } else if ((next - first) % 120 === 0) { const s = (Date.now() - began) / 1000, f = (next - first) / s; console.log(`  ${next - first}/${count} frames  ${f.toFixed(1)} fps  ${Math.round((count - next + first) / f)}s left`); } } };
    let job = first; const pages = [run, ...await Promise.all(Array.from({ length: Math.max(0, +o.workers - 1) }, open))];
    await Promise.all(pages.map(async p => { while (job < last) { const n = job++; await p(`flick.shootFrame(${n})`); } }));
    ff.stdin.end(); const [code] = await finished; if (code) throw new Error(`ffmpeg exited with ${code}`);
    console.log(`  ${count} frames in ${((Date.now() - began) / 1000).toFixed(0)}s -> ${o.out}`);
  }
  failed = false;
} catch (e) { console.error(String(e.message || e)); }
if (troubles.length) console.error('browser said:\n' + [...new Set(troubles)].slice(0, 6).join('\n'));
// Chrome now and then ignores a polite request while its graphics process hangs; a finished film must not wait for that.
const gone = once(browser, 'exit'); stop(); const insist = setTimeout(() => browser.kill('SIGKILL'), 5000); if (browser.exitCode === null && browser.signalCode === null) await gone; clearTimeout(insist);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Chrome may still hold a lock */ }
process.exit(failed ? 1 : 0);
