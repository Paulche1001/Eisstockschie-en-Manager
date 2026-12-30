'use strict';
// Lokale Prüfung mit einem vorhandenen Chrome. Keine Pakete oder Downloads nötig.
const { spawn } = require('node:child_process');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

async function run() {
  const root = path.resolve(__dirname, '..');
  const output = path.join(root, '.qa');
  await mkdir(output, { recursive: true });
  const browser = spawn(process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-component-update', '--disable-gpu', '--remote-debugging-port=0',
    `--user-data-dir=${path.join(output, `browser-profile-${Date.now()}`)}`, 'about:blank'
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let socket;
  const errors = [];
  try {
    const url = await new Promise((resolve, reject) => {
      let log = '';
      const timeout = setTimeout(() => reject(new Error('Chrome-Start hat das Zeitlimit überschritten.')), 15000);
      browser.once('error', error => { clearTimeout(timeout); reject(error); });
      browser.once('exit', code => { clearTimeout(timeout); reject(new Error(`Chrome beendet: ${code}`)); });
      browser.stderr.on('data', chunk => {
        if (process.env.SSC_QA_DEBUG) process.stderr.write(chunk);
        log += chunk;
        const match = log.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) { clearTimeout(timeout); resolve(match[1]); }
      });
    });
    socket = new WebSocket(url);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let sequence = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (process.env.SSC_QA_DEBUG) console.log('CDP receive', message.id || message.method);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
      const waiter = pending.get(message.id);
      if (waiter) { pending.delete(message.id); clearTimeout(waiter.timeout); message.error ? waiter.reject(new Error(JSON.stringify(message.error))) : waiter.resolve(message.result); }
    });
    function call(method, params = {}, sessionId) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Zeitlimit: ${method}`)); }, 10000);
        pending.set(id, { resolve, reject, timeout });
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
        if (process.env.SSC_QA_DEBUG) console.log('CDP send', id, method);
      });
    }
    const target = await call('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await call('Target.attachToTarget', { targetId: target.targetId, flatten: true });
    const page = (method, params) => call(method, params, sessionId);
    await page('Runtime.enable');
    await page('Page.enable');
    async function evaluate(expression) {
      const result = await page('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    }
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    async function viewport(width, height = 1000) {
      await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    }
    async function screenshot(name) {
      const shot = await page('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      await writeFile(path.join(output, name), Buffer.from(shot.data, 'base64'));
    }
    await viewport(1440, 1100);
    await page('Page.navigate', { url: pathToFileURL(path.join(root, 'entwurf', 'index.html')).href });
    await evaluate(`new Promise((resolve, reject) => { const end = Date.now() + 5000; const check = () => document.querySelector('.match-card') ? resolve(true) : Date.now() > end ? reject(new Error('Vorschau wurde nicht geladen.')) : setTimeout(check, 50); check(); })`);
    assert.equal(await evaluate("document.querySelectorAll('tr.leader').length"), 2);
    await screenshot('desktop.png');
    for (const width of [320, 390, 768, 1440]) {
      await viewport(width);
      for (const view of ['live', 'schedule', 'table', 'admin']) {
        await click(`[data-view="${view}"]`);
        const sizes = await evaluate('({ viewport: innerWidth, content: document.documentElement.scrollWidth })');
        assert.ok(sizes.content <= sizes.viewport, `Horizontaler Überlauf: ${view} bei ${width}px: ${JSON.stringify(sizes)}`);
      }
    }
    await viewport(390, 1000);
    await click('[data-view="live"]');
    await screenshot('mobile.png');
    await click('[data-view="admin"]');
    assert.equal(await evaluate("document.querySelector('[data-next]').disabled"), true);
    await click('[data-pause]');
    assert.match(await evaluate("document.getElementById('tournament-status').textContent"), /pausiert/);
    await click('[data-pause]');
    await click('[data-edit="4"]');
    await click('#finish-match');
    assert.equal(await evaluate("document.querySelector('dialog').open"), true);
    assert.match(await evaluate("document.getElementById('score-error').textContent"), /alle drei/);
    await click('[data-end="2"][data-side="0"][data-value="5"]');
    await click('[data-end="2"][data-side="1"][data-value="6"]');
    assert.equal(await evaluate("document.querySelector('[data-end=\"2\"][data-side=\"0\"][data-value=\"0\"]').getAttribute('aria-pressed')"), 'true');
    await click('[data-end="2"][data-side="0"][data-value="5"]');
    await screenshot('ergebniseingabe-mobile.png');
    await click('#finish-match');
    assert.equal(await evaluate("document.querySelector('dialog').open"), false);
    assert.equal(await evaluate("document.querySelector('[data-next]').disabled"), true);
    await click('[data-edit="5"]');
    await click('[data-end="1"][data-side="0"][data-value="6"]');
    await click('[data-end="2"][data-side="0"][data-value="0"]');
    await click('#finish-match');
    assert.equal(await evaluate("document.querySelector('[data-next]').disabled"), false);
    await click('[data-pause]');
    assert.equal(await evaluate("document.querySelector('[data-next]').disabled"), true);
    await click('[data-pause]');
    await click('[data-next]');
    assert.match(await evaluate("document.getElementById('round-meta').textContent"), /4 \/ 10/);
    assert.equal(await evaluate("document.querySelectorAll('[data-edit=\"6\"]').length"), 1);
    await click('[data-edit="4"]');
    assert.equal(await evaluate("document.getElementById('save-progress').hidden"), true);
    await click('[data-end="2"][data-side="1"][data-value="6"]');
    await click('#finish-match');
    await click('[data-view="table"]');
    const corrected = await evaluate("Array.from(document.querySelectorAll('tbody tr')).find(r=>r.innerText.includes('Team Bergblick')).innerText");
    assert.match(corrected, /1\s+15/);
    await page('Page.reload');
    await evaluate(`new Promise(resolve => { const check = () => document.querySelector('.match-card') ? resolve(true) : setTimeout(check, 50); check(); })`);
    assert.match(await evaluate("document.getElementById('round-meta').textContent"), /3 \/ 10/);
    assert.deepEqual(errors, []);
    console.log('Browserprüfung bestanden: vier Ansichten bei 320/390/768/1440px, Punkteauswahl, Nullergebnis, Abschlussprüfung, Pausieren, Rundensperre, Rundenstart, Korrektur und Vorschau-Reset.');
    console.log('Screenshots: .qa/desktop.png, .qa/mobile.png, .qa/ergebniseingabe-mobile.png');
    await call('Browser.close').catch(() => {});
  } finally {
    if (socket) socket.close();
    browser.kill();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
