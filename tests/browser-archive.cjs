'use strict';
const {withBrowser}=require('./browser-tools.cjs');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'../.qa/http-fixture.json'),'utf8'));
const base='http://127.0.0.1:8765/eisstock/';let checks=0;
function check(value,message){checks++;assert.ok(value,message);}
withBrowser(async({newPage,errors})=>{
 const admin=await newPage();await admin.navigate(base+'?ansicht=admin');await admin.wait("document.getElementById('login-form')");
 await admin.evaluate(`document.querySelector('#login-form [name=username]').value=${JSON.stringify(fixture.username)};document.querySelector('#login-form [name=password]').value=${JSON.stringify(fixture.password)};document.getElementById('login-form').requestSubmit()`);
 await admin.wait("!document.getElementById('logout-button').hidden&&!document.body.hasAttribute('aria-busy')");
 const csrf=await admin.evaluate("fetch('api/index.php?action=session').then(r=>r.json()).then(s=>s.csrf)");
 async function api(action,body){return admin.evaluate(`fetch('api/index.php?action=${action}',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':${JSON.stringify(csrf)}},body:${JSON.stringify(JSON.stringify(body))}}).then(async r=>{const s=await r.json();if(!r.ok)throw Error(s.error);return s;})`);}
 async function state(id){return admin.evaluate(`fetch('api/index.php?action=admin_state&id=${id}').then(r=>r.json())`);}
 const cups=[];
 for(const [name,mode,hidden]of[['Archiv Ligacup','round_robin',false],['Archiv K.-o.-Cup','knockout',false],['Archiv verborgen','round_robin',true]]){
  const n=mode==='knockout'?4:2;
  const {id}=await api('create',{name,date:'2026-12-08',lanes:2,mode,teams:Array.from({length:n},(_,i)=>'Team '+(i+1))});
  let s=await state(id);await api('generate',{id,version:s.tournament.version});s=await state(id);await api('start',{id,version:s.tournament.version});
  for(let guard=0;guard<10;guard++){
   s=await state(id);if(s.tournament.status==='completed')break;
   for(const m of s.matches.filter(m=>m.status==='live'))await api('score',{id,matchId:m.id,matchVersion:m.version,ends:[[6,0],[0,0],[0,0]],finish:true});
   s=await state(id);await api(s.tournament.current_round===s.rounds.length?'finish':'next',{id,version:s.tournament.version});
  }
  s=await state(id);if(s.tournament.status!=='completed')throw Error('Testcup nicht abgeschlossen');
  if(hidden)await api('visibility',{id,version:s.tournament.version,hidden:true});
  cups.push({id,name,mode,hidden});
 }
 const viewer=await newPage(true);await viewer.viewport(1440,1000);await viewer.navigate(base+'?ansicht=archive');await viewer.wait(`document.querySelector('[data-archive="${cups[0].id}"]')`);
 for(const cup of cups){
  await viewer.click(`[data-archive="${cup.id}"]`);await viewer.wait(`document.querySelector('[data-archive-back]')&&document.getElementById('event-title').textContent===${JSON.stringify(cup.name)}`);
  check(await viewer.evaluate("document.querySelector('.nav-links [aria-current=page]').dataset.view==='archive'"),'Archiv-Reiter bleibt ausgewaehlt');
  check(await viewer.evaluate("new URLSearchParams(location.search).get('ansicht')==='archive-detail'"),'Eigene Archiv-Detailadresse');
  check(await viewer.evaluate("document.querySelector('.tournament-picker').hidden&&document.querySelector('main').firstElementChild.contains(document.querySelector('[data-archive-back]'))"),'Zurueck-Button oben links, kein aktiver Turnierwaehler');
  if(cup.hidden)check(await viewer.evaluate("!!document.querySelector('.privacy-note')&&!document.querySelector('table,.bracket-game,.schedule-match,.score')"),'Verborgene Ergebnisse bleiben auch auf eigener Detailseite verborgen');
  else if(cup.mode==='knockout')check(await viewer.evaluate("document.querySelectorAll('.podium-list li').length===4&&document.querySelectorAll('.bracket-game').length===4&&document.querySelectorAll('.schedule-match').length===4"),'K.-o.-Detail zeigt Platzierungen, Baum und alle Ergebnisse');
  else check(await viewer.evaluate("document.querySelectorAll('tbody tr').length===2&&document.querySelectorAll('.schedule-match').length===1&&!document.querySelector('.next-game')"),'Ligadetail zeigt Abschlusstabelle und alle Begegnungen');
  await viewer.reload();await viewer.wait(`document.querySelector('[data-archive-back]')&&document.getElementById('event-title').textContent===${JSON.stringify(cup.name)}`);
  check(await viewer.evaluate("document.querySelector('.nav-links [aria-current=page]').dataset.view==='archive'"),'Neuladen erhaelt Detailansicht und ausgewaehlten Reiter');
  if(cup.mode==='round_robin'&&!cup.hidden)await viewer.evaluate("document.querySelector('tbody tr td:nth-child(2)').textContent='Stockschuetzen'+ 'A'.repeat(90);document.querySelector('tbody tr td:last-child').textContent='11340';document.querySelector('tbody tr td:nth-child(3)').textContent='63';document.querySelector('tbody tr td:nth-child(4)').textContent='63';");
  for(const width of[320,390,768,1440]){
   await viewer.viewport(width);check(await viewer.evaluate('document.documentElement.scrollWidth<=innerWidth'),`Archivdetail bei ${width}px ohne Ueberlauf`);
   if(cup.mode==='round_robin'&&!cup.hidden){
    check(await viewer.evaluate("Array.from(document.querySelectorAll('.table-scroll')).every(e=>e.scrollWidth<=e.clientWidth+1)"),`Alle fuenf Tabellenspalten bei ${width}px ohne horizontales Scrollen`);
    check(await viewer.evaluate("document.querySelectorAll('thead th').length===5&&Array.from(document.querySelectorAll('thead th')).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})"),`Alle Spaltenkoepfe bei ${width}px sichtbar`);
    if(width===390)await viewer.screenshot('v14-table-phone.png');
   }
  }
  if(!cup.hidden){await viewer.screenshot(cup.mode==='knockout'?'v14-archive-knockout.png':'v14-archive-league.png');}
  await viewer.click('[data-archive-back]');await viewer.wait(`document.querySelector('[data-archive="${cup.id}"]')&&!document.querySelector('[data-archive-back]')`);
  check(await viewer.evaluate("document.querySelector('.nav-links [aria-current=page]').dataset.view==='archive'&&!new URLSearchParams(location.search).has('turnier')"),'Zurueck zeigt alle abgeschlossenen Turniere mit sauberer Adresse');
 }
 await viewer.navigate(base+'?turnier='+cups[0].id);await viewer.wait("document.querySelector('[data-archive-back]')");
 check(await viewer.evaluate("new URLSearchParams(location.search).get('ansicht')==='archive-detail'"),'Alte Direktlinks oeffnen ebenfalls Archivdetails');
 await viewer.click('[data-view=live]');await viewer.wait("document.querySelector('.nav-links [aria-current=page]').dataset.view==='live'&&!document.querySelector('[data-archive-back]')");
 check(true,'Bewusster Klick auf Live kehrt zu aktuellen Turnieren zurueck');
 await viewer.click('[data-view=archive]');await viewer.wait(`document.querySelector('[data-archive="${cups[1].id}"]')`);
 await viewer.command('Network.enable');await viewer.command('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:-1,uploadThroughput:-1});
 await viewer.evaluate("window.dispatchEvent(new Event('online'))");await viewer.click(`[data-archive="${cups[1].id}"]`);
 await viewer.wait(`document.querySelector('[data-archive-back]')&&document.getElementById('event-title').textContent===${JSON.stringify(cups[1].name)}`);
 check(await viewer.evaluate("document.querySelector('.nav-links [aria-current=page]').dataset.view==='archive'"),'Laufende Hintergrundabfrage ueberschreibt angeklickte Archivdetails nicht');
 check(errors.length===0,'Keine JavaScriptfehler');
 console.log(`Archiv-Detailseiten bestanden: ${checks} Browserpruefungen, beide Modi, Ergebnissperre, Zurueck, Neuladen und Hintergrundabfragen.`);
}).catch(error=>{console.error(error);process.exitCode=1;});
