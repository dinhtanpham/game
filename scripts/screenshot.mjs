// Takes a 1280 x 720 picture of a page after it has run for a while, with headless Chrome driven over its DevTools port.
// Unlike --virtual-time-budget the page runs in real time, so a room has the time to fill with people.
//
//   node scripts/screenshot.mjs <url> <output.png> [seconds to wait, 20 by default]
//
// Node built-ins only. CHROME names the browser to run (google-chrome by default).
// Errors and warnings from the page's console are printed as they come.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, output, seconds = '20'] = process.argv.slice(2);
if (!url || !output || !(Number(seconds) >= 0)) {
  console.error('usage: node scripts/screenshot.mjs <url> <output.png> [seconds to wait]');
  process.exit(2);
}

const WIDTH = 1280, HEIGHT = 720;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const profile = mkdtempSync(join(tmpdir(), 'screenshot-'));
const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
  '--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  `--window-size=${WIDTH},${HEIGHT}`, '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
let failure = null;
chrome.on('error', error => { failure = error; });

async function debugPort() {
  for (let i = 0; i < 100 && !failure; i++) {
    try {
      return Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
    } catch {
      await sleep(100);
    }
  }
  throw failure ?? new Error('Chrome did not open its DevTools port');
}

try {
  const targets = await (await fetch(`http://127.0.0.1:${await debugPort()}/json`)).json();
  const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', () => reject(new Error('could not reach the page over DevTools')));
  });
  const replies = new Map();
  let sent = 0;
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (replies.has(message.id)) {
      const { resolve, reject } = replies.get(message.id);
      replies.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
      console.log(`console ${message.params.type}:`, message.params.args.map(arg => arg.value ?? arg.description).join(' '));
    } else if (message.method === 'Runtime.exceptionThrown') {
      const { exception, text } = message.params.exceptionDetails;
      console.log('exception:', exception?.description ?? text);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    replies.set(++sent, { resolve, reject });
    socket.send(JSON.stringify({ id: sent, method, params }));
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  const { errorText } = await send('Page.navigate', { url });
  if (errorText) throw new Error(`${url}: ${errorText}`);
  await sleep(Number(seconds) * 1000);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(output, Buffer.from(data, 'base64'));
  console.log(`${output} after ${seconds} s`);
  socket.close();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  chrome.kill();
  await new Promise(resolve => (chrome.exitCode === null && chrome.signalCode === null ? chrome.once('exit', resolve) : resolve()));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
