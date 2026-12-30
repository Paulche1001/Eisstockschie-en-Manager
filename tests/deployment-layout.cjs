'use strict';
const { mkdir, cp, copyFile, writeFile, mkdtemp } = require('node:fs/promises');
const { spawn } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');
async function run() {
  const root = path.resolve(__dirname, '..');
  const stage = await mkdtemp(path.join(root, '.qa/hosting-check-'));
  const privateRoot = path.join(stage, 'eisstock-private');
  const webRoot = path.join(stage, 'website');
  await mkdir(path.join(privateRoot, 'config'), { recursive: true });
  await cp(path.join(root, 'src'), path.join(privateRoot, 'src'), { recursive: true });
  await copyFile(path.join(root, '.qa/test-config.php'), path.join(privateRoot, 'config/local.php'));
  await mkdir(webRoot, { recursive: true });
  await cp(path.join(root, 'public'), path.join(webRoot, 'eisstock'), { recursive: true });
  await writeFile(path.join(webRoot, 'eisstock/app-path.php'), "<?php\nreturn dirname(__DIR__, 2) . '/eisstock-private';\n");
  const env = { ...process.env }; delete env.EISSTOCK_CONFIG;
  const php = spawn(process.env.PHP_PATH || path.join(root, '.qa/runtime/php/php.exe'), ['-S', '127.0.0.1:8766', '-t', webRoot], { cwd: root, env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Test-Webserver nicht bereit.')), 10000);
      php.once('error', error => { clearTimeout(timer); reject(error); });
      php.stderr.on('data', chunk => { if (String(chunk).includes('started')) { clearTimeout(timer); resolve(); } });
    });
    const base = 'http://127.0.0.1:8766/eisstock/';
    const shell = await fetch(base);
    assert.equal(shell.status, 200);
    assert.match(await shell.text(), /src="assets\/app\.js\?v=\d+"/);
    assert.equal((await fetch(base + 'assets/app.js')).status, 200);
    const state = await fetch(base + 'api/index.php?action=state');
    assert.equal(state.status, 200);
    assert.ok(Array.isArray((await state.json()).matches));
    const session = await fetch(base + 'api/index.php?action=session');
    assert.equal(session.status, 200);
    assert.match(session.headers.getSetCookie().join(''), /path=\/eisstock\//i);
    assert.equal((await fetch('http://127.0.0.1:8766/eisstock-private/config/local.php')).status, 404);
    console.log('Getrennte Hostingstruktur geprüft: privater Code und Konfiguration, öffentlicher Unterpfad /eisstock/, Assets, API und Sessioncookiepfad.');
  } finally { php.kill(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
