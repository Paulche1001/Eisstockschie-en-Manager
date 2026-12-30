'use strict';
const {selectPoints,stepTo}=require('./score-steps.cjs');
const { withBrowser } = require('./browser-tools.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../.qa/http-fixture.json'), 'utf8'));
const base = 'http://127.0.0.1:8765/eisstock/';
let checks=0;
const check=(condition,message)=>{checks++;assert.ok(condition,message);};
withBrowser(async({newPage,errors})=>{
  const page=await newPage();await page.viewport(1440,1000);
  await page.navigate(base+'?ansicht=admin');await page.wait("document.getElementById('login-form')");
  await page.evaluate(`document.querySelector('#login-form [name=username]').value=${JSON.stringify(fixture.username)};document.querySelector('#login-form [name=password]').value=${JSON.stringify(fixture.password)};document.getElementById('login-form').requestSubmit()`);
  await page.wait("!document.getElementById('logout-button').hidden&&!document.body.hasAttribute('aria-busy')");
  async function create(name,mode,count){
    await page.click('[data-create]');
    await page.evaluate(`document.querySelector('#manage-form [name=name]').value=${JSON.stringify(name)};document.querySelector('[name=date]').value='2026-11-21';document.querySelector('[name=lanes]').value='1';document.querySelector('[name=mode]').value=${JSON.stringify(mode)};document.querySelector('[name=endsPerMatch]').value='${count}';document.querySelector('[name=teams]').value='Team Blau\\nTeam Gelb';document.getElementById('manage-form').requestSubmit()`);
    await page.wait("!document.getElementById('manage-dialog').open&&!document.body.hasAttribute('aria-busy')");
  }
  async function start(){
    await page.click('[data-action="generate"]');await page.wait("document.querySelectorAll('.schedule-match').length===1&&!document.body.hasAttribute('aria-busy')");
    await page.click('[data-action="start"]');await page.wait("document.querySelector('.match-card [data-edit]')&&!document.body.hasAttribute('aria-busy')");
    await page.click('.match-card [data-edit]');
  }
  await create('Fünf Durchgänge','round_robin',4);
  await page.click('[data-action="configure"]');
  check(await page.evaluate("document.querySelector('[name=endsPerMatch]').value==='4'"),'Anzahl beim Erstellen gespeichert');
  await page.evaluate("document.querySelector('[name=endsPerMatch]').value='5';document.getElementById('manage-form').requestSubmit()");
  await page.wait("!document.getElementById('manage-dialog').open&&!document.body.hasAttribute('aria-busy')");
  await start();
  check(await page.evaluate("document.querySelectorAll('#score-fields fieldset').length===1"),'Bei fünf regulären Durchgängen nur einen gleichzeitig anzeigen');
  check(await page.evaluate("document.querySelector('#score-fields legend').textContent==='Wertungsdurchgang 1 von 5'"),'Dynamische Beschriftung');
  for(const [end,side,value]of[[0,0,3],[1,0,0],[2,0,0]])await selectPoints(page,end,side,value);
  await page.click('#finish-match');
  check(await page.evaluate("document.getElementById('score-dialog').open&&document.getElementById('score-error').textContent.includes('alle Durchgänge')"),'Drei Durchgänge reichen bei Einstellung fünf nicht');
  for(const end of[3,4])await selectPoints(page,end,1,6);
  await page.click('#finish-match');await page.wait("!document.getElementById('score-dialog').open&&!document.body.hasAttribute('aria-busy')");
  await page.click('[data-action="finish"]');await page.wait("document.getElementById('tournament-status').textContent.includes('beendet')&&!document.body.hasAttribute('aria-busy')");
  await page.click('[data-view="table"]');await page.wait("document.querySelector('tbody tr')");
  check(await page.evaluate("document.querySelector('tbody tr').textContent.includes('Team Gelb')&&document.querySelector('tbody tr td:last-child').textContent==='12'"),'Alle fünf Durchgänge zählen zum Sieg und zur Tabelle');
  await page.reload();await page.wait("document.querySelector('tbody tr')");
  check(await page.evaluate("document.querySelector('tbody tr td:last-child').textContent==='12'"),'Ergebnis nach Neuladen erhalten');
  await create('Ein Durchgang mit Entscheidung','knockout',1);await start();
  check(await page.evaluate("document.querySelectorAll('#score-fields fieldset').length===1"),'Ein regulärer Durchgang einstellbar');
  await selectPoints(page,0,0,0);await page.click('#finish-match');
  check(await page.evaluate("document.getElementById('score-error').textContent.includes('Entscheidung')"),'Gleichstand nach einem Durchgang braucht Entscheidung');
  await page.click('[data-add-decision]');
  check(await page.evaluate("document.querySelector('#score-fields legend').textContent==='Entscheidungsdurchgang 1'"),'Entscheidungsdurchgang folgt direkt auf eingestellte Anzahl');
  const yellowSide=await page.evaluate("Array.from(document.querySelectorAll('#score-fields fieldset .picker-label')).findIndex(element=>element.textContent==='Team Gelb')");
  await selectPoints(page,1,yellowSide,5);await page.click('#finish-match');
  await page.wait("!document.getElementById('score-dialog').open&&!document.body.hasAttribute('aria-busy')");
  await page.click('[data-action="finish"]');await page.wait("document.getElementById('tournament-status').textContent.includes('beendet')&&!document.body.hasAttribute('aria-busy')");
  await page.click('[data-view="table"]');
  await page.wait("document.querySelector('.podium-list li')");
  check(await page.evaluate("document.querySelector('.podium-list li').textContent.includes('Team Gelb')"),'K.-o.-Sieger korrekt');
  await page.click('[data-view="archive"]');
  for(const width of[320,390,768,1440]){
    await page.viewport(width);
    check(await page.evaluate('document.documentElement.scrollWidth<=innerWidth'),`Header bei ${width}px ohne Überlauf`);
  }
  check(await page.evaluate("!document.querySelector('#event-eyebrow,#event-description,.brand strong,.brand span')"),'Zusatztexte aus dem Header entfernt');
  check(await page.evaluate("getComputedStyle(document.getElementById('event-title')).color==='rgb(255, 237, 0)'"),'Große Überschrift gelb');
  await page.screenshot('v12-header-desktop.png');await page.viewport(390,1000);await page.screenshot('v12-header-mobile.png');
  check(errors.length===0,'Keine JavaScriptfehler');
  console.log(`Header und variable Durchgänge im Browser bestanden: ${checks} Prüfungen, fünf reguläre Durchgänge sowie K.-o.-Entscheidung nach einem Durchgang.`);
}).catch(error=>{console.error(error);process.exitCode=1;});
