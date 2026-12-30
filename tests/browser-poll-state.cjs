'use strict';
const { withBrowser } = require('./browser-tools.cjs');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const fixture = JSON.parse(readFileSync(path.join(__dirname, '../.qa/http-fixture.json'), 'utf8'));
const base = 'http://127.0.0.1:8765/eisstock/';
withBrowser(async ({ newPage, errors }) => {
  const page = await newPage();
  await page.navigate(`${base}?turnier=${fixture.tournamentId}&ansicht=admin`);
  await page.wait("document.getElementById('login-form')");
  await page.evaluate(`document.querySelector('#login-form [name=username]').value=${JSON.stringify(fixture.username)};document.querySelector('#login-form [name=password]').value=${JSON.stringify(fixture.password)};document.getElementById('login-form').requestSubmit()`);
  await page.wait("document.querySelector('details') && !document.body.hasAttribute('aria-busy')");
  await page.evaluate("document.querySelector('details').open=true");
  const snapshot = await page.evaluate(`fetch('api/index.php?action=state&id=${fixture.tournamentId}').then(r=>r.json())`);
  const team = snapshot.teams[0];
  async function rename(value) {
    return page.evaluate(`(async()=>{const session=await fetch('api/index.php?action=session').then(r=>r.json());const state=await fetch('api/index.php?action=state&id=${fixture.tournamentId}').then(r=>r.json());const response=await fetch('api/index.php?action=rename_team',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify({id:${fixture.tournamentId},version:state.tournament.version,teamId:${team.id},name:${JSON.stringify(value)}})});return response.status;})()`);
  }
  try {
    assert.equal(await rename(team.name + ' angepasst'), 200);
    await page.wait(`document.querySelector('.team-management').textContent.includes(${JSON.stringify(team.name + ' angepasst')})`);
    assert.equal(await page.evaluate("document.querySelector('details').open"), true);
    assert.deepEqual(errors, []);
    console.log('Live-Aktualisierung geprüft: geöffnete Spielplanabschnitte bleiben nach Änderungen erhalten.');
  } finally { assert.equal(await rename(team.name), 200); }
}).catch(error => { console.error(error); process.exitCode = 1; });
