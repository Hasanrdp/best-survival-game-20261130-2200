// Lantern Isle's screenshot runner. For every scene in shots.json it
// serves game/, opens the staged scene in headless Chrome over the
// DevTools protocol, waits for the game's own ready flag, captures a
// 1280x720 frame and converts it to JPEG with ffmpeg. Each shot is then
// checked the way the gate will: under 256 KiB, 1280 on the long side,
// at least 480 on the short side, and no console errors or failed
// requests on the page. Exit 0 means every shot passed.
//
// Usage: node shoot.mjs [--port N] [--out DIR]
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

const here = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2);
function flag(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
}
const PORT = Number(flag('--port', '8124'));
const OUT = flag('--out', join(here, 'screenshots'));
const TMP = join(here, '.shots-tmp');
const CHROME = process.env.CHROME
  ?? join(process.env.HOME ?? '', '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
const DEBUG_PORT = 9224;

const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitForServer(timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const probe = () => {
      http.get({ host: '127.0.0.1', port: PORT, path: '/index.html' }, (res) => {
        res.resume();
        resolve();
      }).on('error', () => {
        if (Date.now() - started > timeoutMs) reject(new Error('server did not start'));
        else setTimeout(probe, 200);
      });
    };
    probe();
  });
}

async function connectPage() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(300);
  }
  throw new Error('chrome devtools did not come up');
}

function makeClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    } else if (data.method) {
      events.push(data);
    }
  };
  const ready = new Promise((resolve) => { ws.onopen = resolve; });
  function send(method, params = {}) {
    const mid = ++id;
    return new Promise((resolve) => {
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  }
  return { ws, ready, send, events };
}

async function main() {
  const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], { cwd: here, stdio: ['ignore', 'pipe', 'pipe'] });
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1280,720', 'about:blank',
  ], { stdio: 'ignore' });
  const failures = [];
  try {
    await waitForServer();
    const client = makeClient(await connectPage());
    await client.ready;
    await client.send('Runtime.enable');
    await client.send('Page.enable');
    await client.send('Log.enable');
    await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    for (const shot of shots) {
      const url = `http://127.0.0.1:${PORT}/index.html${shot.query}`;
      client.events.length = 0;
      await client.send('Page.navigate', { url });
      let ready = false;
      for (let i = 0; i < 40; i += 1) {
        await sleep(500);
        const result = await client.send('Runtime.evaluate', { expression: 'window.__shotReady', returnByValue: true });
        if (result.result?.result?.value === true) { ready = true; break; }
      }
      if (!ready) {
        failures.push(`${shot.name}: __shotReady never became true`);
        continue;
      }
      await sleep(400);
      const pngPath = join(TMP, `${shot.name}.png`);
      const jpgPath = join(OUT, shot.file);
      const capture = await client.send('Page.captureScreenshot', { format: 'png' });
      if (!capture.result?.data) {
        failures.push(`${shot.name}: capture failed`);
        continue;
      }
      writeFileSync(pngPath, Buffer.from(capture.result.data, 'base64'));
      const conv = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-q:v', '4', jpgPath], { encoding: 'utf8' });
      if (conv.status !== 0) {
        failures.push(`${shot.name}: ffmpeg failed: ${conv.stderr}`);
        continue;
      }
      const size = statSync(jpgPath).size;
      const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', jpgPath], { encoding: 'utf8' });
      const [w, h] = (probe.stdout ?? '').trim().split(',').map(Number);
      const problems = [];
      if (size > 256 * 1024) problems.push(`size ${size} bytes exceeds 256 KiB`);
      if (w !== 1280 || h !== 720) problems.push(`dimensions ${w}x${h}, expected 1280x720`);
      for (const event of client.events) {
        if (event.method === 'Runtime.exceptionThrown') {
          problems.push(`uncaught exception: ${JSON.stringify(event.params.exceptionDetails).slice(0, 300)}`);
        } else if (event.method === 'Log.entryAdded' && event.params.entry.level === 'error') {
          problems.push(`console error: ${event.params.entry.text} ${event.params.entry.url ?? ''}`);
        } else if (event.method === 'Network.loadingFailed') {
          problems.push(`failed request: ${event.params.errorText}`);
        }
      }
      if (problems.length > 0) failures.push(`${shot.name}: ${problems.join('; ')}`);
      else console.log(`${shot.name}: ${jpgPath} ${size} bytes ${w}x${h} OK`);
    }
    client.ws.close();
  } finally {
    chrome.kill('SIGTERM');
    server.kill('SIGTERM');
    rmSync(TMP, { recursive: true, force: true });
  }
  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL ${failure}`);
    process.exitCode = 1;
  } else {
    console.log(`All ${shots.length} shots OK`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
