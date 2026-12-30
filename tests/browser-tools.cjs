'use strict';
const { spawn } = require('node:child_process');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

async function withBrowser(work) {
  const root = path.resolve(__dirname, '..');
  const output = path.join(root, '.qa');
  await mkdir(output, { recursive: true });
  const browser = spawn(process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${path.join(output, `app-browser-${Date.now()}`)}`, 'about:blank'
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let socket;
  const errors = [];
  try {
    const address = await new Promise((resolve, reject) => {
      let log = '';
      const timer = setTimeout(() => reject(new Error('Chrome konnte nicht gestartet werden.')), 15000);
      browser.once('error', error => { clearTimeout(timer); reject(error); });
      browser.stderr.on('data', chunk => { log += chunk; const found = log.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (found) { clearTimeout(timer); resolve(found[1]); } });
    });
    socket = new WebSocket(address);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let counter = 0;
    const waiting = new Map();
    const dialogs = [];
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
      if (message.method === 'Page.javascriptDialogOpening') {
        dialogs.push(message.params);
        call('Page.handleJavaScriptDialog', { accept: true }, message.sessionId).catch(() => {});
      }
      const waiter = waiting.get(message.id);
      if (waiter) { clearTimeout(waiter.timer); waiting.delete(message.id); message.error ? waiter.reject(new Error(JSON.stringify(message.error))) : waiter.resolve(message.result); }
    });
    function call(method, params = {}, sessionId) {
      return new Promise((resolve, reject) => {
        const id = ++counter;
        const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`Zeitlimit: ${method}`)); }, 15000);
        waiting.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    }
    async function newPage(privateContext = false) {
      const context = privateContext ? await call('Target.createBrowserContext') : null;
      const target = await call('Target.createTarget', { url: 'about:blank', ...(context ? { browserContextId: context.browserContextId } : {}) });
      const { sessionId } = await call('Target.attachToTarget', { targetId: target.targetId, flatten: true });
      const command = (method, params) => call(method, params, sessionId);
      await command('Runtime.enable'); await command('Page.enable');
      async function evaluate(expression) {
        const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
        return result.result.value;
      }
      return {
        command, evaluate,
        reload: () => new Promise((resolve, reject) => {
          const cleanup = () => { clearTimeout(timer); socket.removeEventListener('message', listener); };
          const listener = event => {
            const message = JSON.parse(event.data);
            if (message.sessionId === sessionId && message.method === 'Page.loadEventFired') { cleanup(); resolve(); }
          };
          const timer = setTimeout(() => { cleanup(); reject(new Error('Neuladen hat das Zeitlimit überschritten.')); }, 15000);
          socket.addEventListener('message', listener);
          command('Page.reload').catch(error => { cleanup(); reject(error); });
        }),
        click: selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`),
        wait: expression => evaluate(`new Promise((resolve,reject)=>{const end=Date.now()+12000; const check=()=>{try{if(${expression})return resolve(true);}catch{} if(Date.now()>end)return reject(new Error('Bedingung nicht erfüllt: '+${JSON.stringify(expression)}));setTimeout(check,50)};check()})`),
        viewport: (width, height = 1000) => command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }),
        navigate: url => command('Page.navigate', { url }),
        screenshot: async file => {
          const result = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
          await writeFile(path.join(output, file), Buffer.from(result.data, 'base64'));
        }
      };
    }
    await work({ newPage, errors, dialogs });
    await call('Browser.close').catch(() => {});
  } finally { if (socket) socket.close(); browser.kill(); }
}
module.exports = { withBrowser };
