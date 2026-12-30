'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const base = process.env.TEST_URL || 'http://127.0.0.1:8765/eisstock/';
if (!/^http:\/\/127\.0\.0\.1:/.test(base)) throw new Error('Nur ein lokaler Testserver ist erlaubt.');
const php = process.env.PHP_PATH || path.join(root, '.qa/runtime/php/php.exe');
const config = fs.readFileSync(path.join(root, '.qa/test-config.php'), 'utf8');
const setupToken = config.match(/'setup_token'\s*=>\s*'([a-f0-9]+)'/)[1];
let checks = 0;
function ok(condition, text) { checks++; assert.ok(condition, text); }
function client() {
  let cookie = '', csrf = '';
  return {
    get cookie() { return cookie; },
    async call(action, body, options = {}) {
      const headers = { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }), ...options.headers };
      const response = await fetch(`${base}api/index.php?action=${action}${options.id ? `&id=${options.id}` : ''}`, { method: options.method || (body === undefined ? 'GET' : 'POST'), headers, ...(body === undefined ? {} : { body: options.raw || JSON.stringify(body) }) });
      for (const value of response.headers.getSetCookie()) if (value.startsWith('SSC_EISSTOCK=')) cookie = value.split(';')[0];
      const value = response.status === 304 ? null : await response.json();
      if (value?.csrf) csrf = value.csrf;
      return { status: response.status, value, headers: response.headers };
    }
  };
}
async function run() {
  const anon = client(), admin = client();
  const first = await anon.call('session');
  ok(first.value.setupRequired && !first.value.user, 'Ersteinrichtung erforderlich');
  ok(/HttpOnly/i.test(first.headers.getSetCookie().join('')) && /SameSite=Strict/i.test(first.headers.getSetCookie().join('')), 'Sichere Cookieattribute');
  ok(/path=\/eisstock\//i.test(first.headers.getSetCookie().join('')), 'Cookiepfad im Unterverzeichnis');
  ok((await anon.call('create', {})).status === 401, 'Zuschauer darf nicht schreiben');
  ok((await anon.call('create', {}, { headers: { 'X-CSRF-Token': 'falsch' } })).status === 403, 'CSRF-Prüfung');
  ok((await anon.call('score')).status === 404, 'GET verändert keine Ergebnisse');
  ok((await anon.call('state', undefined, { method: 'DELETE' })).status === 405, 'Methodenschutz');
  ok((await anon.call('login', {}, { raw: '{' })).status === 400, 'Ungültiges JSON');
  ok((await anon.call('login', {}, { headers: { 'Content-Type': 'text/plain' } })).status === 415, 'Content-Type-Prüfung');
  ok((await anon.call('setup', { setupToken: 'falsch', username: 'test', password: 'incorrect-password' })).status === 403, 'Setup braucht Einrichtungsschlüssel');
  await admin.call('session');
  const initialCookie = admin.cookie;
  const fixture = { username: 'test_' + crypto.randomBytes(4).toString('hex'), password: crypto.randomBytes(20).toString('hex') };
  const setup = await admin.call('setup', { ...fixture, setupToken });
  ok(setup.status === 201 && setup.value.user.username === fixture.username, 'Kontoanlage');
  ok(admin.cookie !== initialCookie, 'Session-ID bei Anmeldung erneuert');
  ok((await admin.call('setup', { ...fixture, setupToken })).status === 409, 'Setup nach Kontoanlage gesperrt');
  const create = await admin.call('create', { name: 'Eisstockcup · API-Test', date: '2026-11-21', lanes: 2, teams: ['Stockfreunde', 'Die Eisbrecher', 'SSC Blau', 'SSC Gelb', 'Team Bergblick', 'Die Stockschützen'] });
  ok(create.status === 201, 'Turnier angelegt');
  const id = create.value.id;
  let snapshot = await anon.call('state', undefined, { id });
  ok(snapshot.value.teams.length === 6 && snapshot.value.tournament.status === 'draft', 'Öffentlich lesbar');
  const originalVersion = snapshot.value.tournament.version;
  ok((await admin.call('generate', { id, version: originalVersion })).status === 200, 'Spielplan generiert');
  snapshot = await anon.call('state', undefined, { id });
  ok(snapshot.value.rounds.length === 8 && snapshot.value.matches.length === 15, 'Optimierter Plan in der API');
  ok((await admin.call('start', { id, version: originalVersion })).status === 409, 'Veraltete Turnieraktion verhindert');
  ok((await admin.call('start', { id, version: snapshot.value.tournament.version })).status === 200, 'Turnier gestartet');
  snapshot = await anon.call('state', undefined, { id });
  const tag = snapshot.headers.get('ETag');
  ok((await anon.call('state', undefined, { id, headers: { 'If-None-Match': tag } })).status === 304, 'Effiziente Live-Abfrage');
  const match = snapshot.value.matches.find(m => m.status === 'live');
  ok((await admin.call('score', { id, matchId: match.id, matchVersion: match.version, ends: [[0, 0], [null, null], [null, null]], finish: false })).status === 200, 'Zwischenstand gespeichert');
  snapshot = await anon.call('state', undefined, { id, headers: { 'If-None-Match': tag } });
  ok(snapshot.status === 200 && snapshot.headers.get('ETag') !== tag, 'Live-Datenversion geändert');
  ok(snapshot.value.matches.find(m => m.id === match.id).ends[0][0] === 0, 'Nullergebnis öffentlich persistent');
  ok(!/password_hash|setup_token|database|csrf/.test(JSON.stringify(snapshot.value)), 'Öffentliche Daten enthalten keine Zugangsdaten');
  ok((await anon.call('score', { id, matchId: match.id, matchVersion: match.version, ends: [[6, 0], [6, 0], [6, 0]], finish: true })).status === 401, 'Zuschauer darf Ergebnisse nicht ändern');
  const xssName = '<img src=x onerror=alert(1)>';
  const unsafe = await admin.call('create', { name: 'Browserprüfung', date: '2026-11-21', lanes: 2, teams: [xssName, 'Eisbrecher', 'SSC Blau', 'Team Bergblick'] });
  ok(unsafe.status === 201, 'Darstellungs-Sonderzeichen als Text gespeichert');
  fixture.tournamentId = unsafe.value.id;
  fs.writeFileSync(path.join(root, '.qa/http-fixture.json'), JSON.stringify(fixture));
  ok((await admin.call('create', { name: 'Ungültiges Datum', date: '2026-02-30', lanes: 2, teams: ['A', 'B'] })).status === 422, 'Ungültiges Datum abgewiesen');
  ok((await admin.call('create', { name: 'Doppelte Teams', date: '2026-11-21', lanes: 2, teams: ['Ä', 'ä'] })).status === 422, 'Doppelte Namen nach Datenbank-Kollation abgewiesen');
  await admin.call('logout', {});
  ok((await admin.call('create', {})).status === 401, 'Abmeldung wirksam');
  ok((await admin.call('login', { username: fixture.username, password: 'falsch' })).status === 401, 'Falsches Passwort');
  ok((await admin.call('login', fixture)).status === 200, 'Erneute Anmeldung');
  execFileSync(php, [path.join(root, 'bin/user.php'), 'reset', fixture.username], { cwd: root, windowsHide: true, input: fixture.password + '\n', env: { ...process.env, EISSTOCK_CONFIG: path.join(root, '.qa/test-config.php') } });
  ok((await admin.call('create', {})).status === 401, 'Passwortwechsel entzieht bestehender Sitzung die Schreibrechte');
  ok((await admin.call('login', fixture)).status === 200, 'Anmeldung nach Passwortwechsel');
  await admin.call('logout', {});
  for (let index = 0; index < 10; index++) await admin.call('login', { username: fixture.username, password: 'falsch' });
  ok((await admin.call('login', fixture)).status === 429, 'Anmelderate begrenzt');
  execFileSync(php, [path.join(root, 'tests/clear-throttle.php')], { cwd: root, windowsHide: true });
  ok((await admin.call('login', fixture)).status === 200, 'Anmeldung nach abgelaufenem Zeitfenster möglich');
  await admin.call('logout', {});
  const shell = await fetch(base);
  ok(shell.ok && shell.headers.get('Content-Security-Policy').includes("frame-ancestors 'self'"), 'HTML und Sicherheitsheader');
  ok((await fetch(base + 'assets/app.js')).ok, 'Assets funktionieren im Unterverzeichnis');
  console.log(`HTTP-Prüfung bestanden: ${checks} Prüfungen zu Setup, Anmeldung, CSRF, Zuschauerrechten, Live-Abfrage, Persistenz und Validierung.`);
}
run().catch(error => { console.error(error); process.exitCode = 1; });
