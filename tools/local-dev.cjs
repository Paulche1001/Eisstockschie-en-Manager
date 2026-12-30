'use strict';
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkdir, access } = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const exec = promisify(execFile);
const root = path.resolve(__dirname, '..');
const phpPath = path.join(root, '.qa/runtime/php/php.exe');
const mariaPath = path.join(root, '.qa/runtime/mariadb/mariadb-11.4.14-winx64/bin');
const url = 'http://127.0.0.1:8080/';
const checkOnly = process.argv.includes('--check');
let databaseProcess, webProcess, stopping = false;

async function available(port) {
  return new Promise(resolve => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.setTimeout(500);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => { socket.destroy(); resolve(false); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
  });
}
async function waitFor(check, description) {
  const until = Date.now() + 15000;
  while (Date.now() < until) {
    if (stopping) throw new Error('Lokaler Start abgebrochen.');
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(description);
}
function child(executable, args, options = {}) {
  const process = spawn(executable, args, { cwd: root, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], ...options });
  process.on('error', error => { console.error(error.message); stop(1); });
  process.on('exit', () => { if (!stopping) { console.error('Ein lokaler Server wurde unerwartet beendet.'); stop(1); } });
  // Drain stderr without dumping database internals into the user's terminal.
  process.stderr.on('data', () => {});
  return process;
}
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (webProcess && webProcess.exitCode === null) webProcess.kill();
  if (databaseProcess && databaseProcess.exitCode === null) {
    try {
      await exec(phpPath, ['tools/prepare-local.php', '--stop'], { cwd: root, windowsHide: true, timeout: 10000 });
    } catch (error) {
      console.error('Die lokale Datenbank konnte nicht regulär beendet werden: ' + (error.stderr?.trim() || error.message));
      if (databaseProcess.exitCode === null) databaseProcess.kill();
      code = 1;
    }
  }
  console.log('Lokale Sitzung beendet. Gespeicherte Turniere bleiben erhalten.');
  process.exitCode = code;
}
process.on('SIGINT', () => { stop(); });
process.on('SIGTERM', () => { stop(); });

async function start() {
  if (process.platform !== 'win32') throw new Error('Dieser Starthelfer verwendet die portable Windows-Laufzeit. Für andere Systeme siehe README: Lokal starten.');
  for (const file of [phpPath, path.join(mariaPath, 'mariadbd.exe'), path.join(root, '.qa/database/my.ini')]) {
    try { await access(file); } catch { throw new Error('Die portable lokale Laufzeit fehlt. Bitte die manuelle lokale Einrichtung in der README verwenden.'); }
  }
  if (await available(8080)) throw new Error('Port 8080 wird bereits verwendet. Bitte zuerst den vorherigen lokalen Start beenden.');
  await mkdir(path.join(root, '.qa/sessions'), { recursive: true });
  console.log('Lokale Datenbank wird vorbereitet…');
  const databaseAvailable = await available(33079);
  if (stopping) return;
  if (!databaseAvailable) {
    databaseProcess = child(path.join(mariaPath, 'mariadbd.exe'), [`--defaults-file=${path.join(root, '.qa/database/my.ini')}`, '--bind-address=127.0.0.1', '--port=33079', '--console']);
    await waitFor(() => available(33079), 'Die lokale Datenbank konnte nicht gestartet werden.');
  }
  const prepared = await exec(phpPath, ['tools/prepare-local.php'], { cwd: root, windowsHide: true, timeout: 15000 });
  if (stopping) return;
  const info = JSON.parse(prepared.stdout);
  webProcess = child(phpPath, ['-S', '127.0.0.1:8080', '-t', 'public'], { env: { ...process.env, EISSTOCK_CONFIG: path.join(root, '.qa/local-config.php') } });
  await waitFor(async () => {
    try { return (await fetch(url + 'api/index.php?action=state', { signal: AbortSignal.timeout(1000) })).ok; }
    catch { return false; }
  }, 'Der lokale PHP-Webserver konnte nicht gestartet werden.');
  const status = await fetch(url + 'api/index.php?action=session').then(response => response.json());
  if (stopping) return;
  if (status.error) throw new Error(status.error);
  console.log('\nEisstockmanager bereit: ' + url);
  console.log('Eigene lokale Entwicklungsdatenbank · gespeicherte Turniere bleiben beim Neustart erhalten.');
  if (info.setupRequired && !checkOnly) {
    console.log('\nErster Start: Im Browser „Spielleitung“ öffnen und ein eigenes Konto anlegen.');
    console.log('Einrichtungsschlüssel: ' + info.setupToken);
  }
  console.log('\nBeenden: Strg+C in diesem Terminal.\n');
  if (!checkOnly) console.log('Vereinsschlüssel für die lokale Registrierung: ' + info.registrationKey + '\n');
  if (checkOnly) {
    console.log('Startprüfung bestanden: Datenbank, API, PHP und Anmeldung erreichbar.');
    await stop();
  }
}
start().catch(async error => { console.error(error.stderr?.trim() || error.message); await stop(1); });
