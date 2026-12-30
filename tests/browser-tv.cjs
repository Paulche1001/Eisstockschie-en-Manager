'use strict';
const {withBrowser}=require('./browser-tools.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const http=require('node:http');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const html=execFileSync(path.join(root,'.qa/runtime/php/php.exe'),['public/index.php'],{cwd:root,windowsHide:true,encoding:'utf8'});
function fixture(id,n,lanes){
 const teams=Array.from({length:n},(_,i)=>({id:i+1,name:'Team '+(i+1)}));
 const tournament={id,name:'SSC Eisstockcup',event_date:'2026-12-08',lane_count:lanes,current_round:1,status:'running',mode:'round_robin',scores_hidden:false,ends_per_match:3,version:1};
 const matches=Array.from({length:2*lanes},(_,i)=>{const a=(2*i)%n+1,b=(2*i+1)%n+1;return{id:i+1,a,b,lane:i%lanes+1,round:i<lanes?1:2,status:i<lanes?'live':'planned',version:1,ends:[[i===0?6:null,i===0?0:null],[null,null],[null,null]],colors:i===0?['green','pink']:[null,null],startingTeam:i===0?b:a};});
 return{tournament,adminView:false,teams,matches,rounds:Array.from({length:n-1},(_,i)=>({number:i+1,label:'Turnierrunde '+(i+1),status:i===0?'running':'planned'})),standings:teams.map((team,i)=>({...team,rank:i+1,played:3,wins:n-i,points:54-i})),placements:[],bracket:[]};
}
const normal=fixture(1,6,2),ko=fixture(2,4,2),hidden=fixture(3,6,2),dense=fixture(4,64,32);
ko.tournament.mode='knockout';ko.tournament.name='K.-o.-Cup';ko.standings=[];ko.matches=ko.matches.slice(0,2);ko.rounds=[{number:1,label:'Halbfinale'},{number:2,label:'Finale & Spiel um Platz 3'}];
hidden.tournament.scores_hidden=true;hidden.tournament.name='Verborgener Cup';hidden.standings=[];hidden.matches.forEach(m=>{m.ends=null;delete m.version});
dense.tournament.name='Großer Cup';dense.teams[0].name='Stockschuetzen'+ 'A'.repeat(70);dense.standings[0].name=dense.teams[0].name;dense.standings[0].points=11340;
const states={1:normal,2:ko,3:hidden,4:dense};let revision=1,offline=false,noTournament=false,posts=0,privateReads=0,checks=0;
function check(value,message){checks++;assert.ok(value,message);}
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname.endsWith('/api/index.php')){
  if(req.method!=='GET')posts++;
  const action=url.searchParams.get('action');if(action==='admin_state')privateReads++;
  res.setHeader('Content-Type','application/json');
  if(offline){res.writeHead(503);res.end(JSON.stringify({error:'Test-Verbindungsfehler'}));return;}
  if(action==='session'){res.end(JSON.stringify({user:{username:'spielleitung'},csrf:'tv-fixture',setupRequired:false}));return;}
  const id=Number(url.searchParams.get('id')||1),tag=`"tv-${revision}-${id}-${noTournament}"`;
  if(req.headers['if-none-match']===tag){res.writeHead(304);res.end();return;}
  res.setHeader('ETag',tag);
  const value=noTournament?{tournament:null,teams:[],matches:[],rounds:[],standings:[],placements:[],bracket:[]}:structuredClone(states[id]||normal);
  value.adminView=false;value.tournaments=noTournament?[]:Object.values(states).map(s=>({...s.tournament,team_count:s.teams.length})).filter(t=>t.status!=='completed');value.archives=[];
  res.end(JSON.stringify(value));return;
 }
 if(url.pathname==='/eisstock/'||url.pathname==='/eisstock/index.php'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
 const asset=url.pathname.match(/^\/eisstock\/assets\/([a-z0-9.-]+)$/i);
 if(asset){const file=path.join(root,'public/assets',asset[1]);if(fs.existsSync(file)){res.setHeader('Content-Type',asset[1].endsWith('.js')?'text/javascript':asset[1].endsWith('.css')?'text/css':'image/svg+xml');res.end(fs.readFileSync(file));return;}}
 res.writeHead(404);res.end();
});
async function run(){
 await new Promise(resolve=>server.listen(8766,'127.0.0.1',resolve));
 try{await withBrowser(async({newPage,errors})=>{
  const page=await newPage();const base='http://127.0.0.1:8766/eisstock/';await page.viewport(1920,1080);await page.navigate(base);await page.wait("document.querySelector('[data-tv-open]')");
  check(await page.evaluate("!!document.querySelector('[data-tv-open] svg')&&!document.querySelector('[data-tv-open]').textContent.includes('📺')"),'Vollbild-Symbol oben in der Liveansicht');
  check(await page.evaluate("(()=>{const rows=document.querySelectorAll('.table-scroll tbody tr');return getComputedStyle(rows[0]).backgroundColor!==getComputedStyle(rows[1]).backgroundColor&&getComputedStyle(rows[0]).backgroundColor===getComputedStyle(rows[2]).backgroundColor})()"),'Abwechselnde Zeilenfarben in normaler Tabelle');
  await page.click('[data-tv-open]');await page.wait("document.querySelectorAll('.tv-match').length===2");
  check(await page.evaluate("document.body.classList.contains('tv-mode')&&new URLSearchParams(location.search).get('ansicht')==='tv'"),'Eigene bildschirmfuellende TV-Ansicht');
  async function fit(width,height){
   await page.viewport(width,height);
   await page.wait("(()=>{const b=document.getElementById('tv-board')?.getBoundingClientRect();return b&&b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1})()");
   check(await page.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1'),`TV bei ${width}x${height} ohne Scrollen`);
   check(await page.evaluate("(()=>{const controls=Array.from(document.querySelectorAll('button,a,input,select,textarea,summary')).filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');return controls.length===1&&controls[0].hasAttribute('data-tv-close')})()"),`Nur X bei ${width}x${height} bedienbar`);
   check(await page.evaluate("(()=>{const b=document.querySelector('[data-tv-close]').getBoundingClientRect(),s=document.querySelector('[data-tv-close] svg').getBoundingClientRect();return Math.abs(b.x+b.width/2-s.x-s.width/2)<.5&&Math.abs(b.y+b.height/2-s.y-s.height/2)<.5})()"),`Schliessen-Symbol bei ${width}x${height} zentriert`);
   check(await page.evaluate("(()=>{const portrait=innerHeight>innerWidth,m=new DOMMatrix(getComputedStyle(document.getElementById('tv-board')).transform);return document.body.classList.contains('tv-portrait')===portrait&&(portrait?Math.abs(m.b)>Math.abs(m.a):Math.abs(m.a)>Math.abs(m.b))})()"),`TV bleibt bei ${width}x${height} im Querformat`);
  }
  for(const [w,h]of[[1280,720],[1920,1080],[3840,2160],[390,844],[720,1280],[1080,1920]]){
   await fit(w,h);
   if(w===390){
    await page.screenshot('v15-tv-portrait.png');await page.click('[data-tv-close]');
    await page.wait("document.querySelector('[data-tv-open]')&&!document.body.classList.contains('tv-mode')");
    check(await page.evaluate("!document.body.classList.contains('tv-portrait')"),'Schliessen im Hochformat stellt die normale Ansicht wieder her');
    await page.click('[data-tv-open]');await page.wait("document.querySelectorAll('.tv-match').length===2");await fit(w,h);
   }
  }
  check(await page.evaluate("document.querySelectorAll('.tv-next-game').length===2&&document.querySelectorAll('.tv-table tbody tr').length===6"),'Aktuelle Spiele, naechste Paarungen und vollstaendige Tabelle sichtbar');
  check(await page.evaluate("(()=>{const rows=document.querySelectorAll('.tv-table tbody tr');return getComputedStyle(rows[0]).backgroundColor!==getComputedStyle(rows[1]).backgroundColor&&getComputedStyle(rows[0]).backgroundColor===getComputedStyle(rows[2]).backgroundColor})()"),'Abwechselnde Zeilenfarben auch in TV-Tabelle');
  check(await page.evaluate("!!document.querySelector('.tv-team-dot.team-color-green')&&!!document.querySelector('.tv-team-dot.team-color-pink')"),'Teamfarben in TV-Ansicht');
  await fit(1920,1080);await page.screenshot('v15-tv-desktop.png');
  normal.matches[0].ends[0]=[0,6];normal.standings[0].points=99;revision++;
  await page.wait("Array.from(document.querySelectorAll('.tv-match:first-child .tv-points')).map(e=>e.textContent).join(':')==='0:6'");
  check(await page.evaluate("document.querySelector('.tv-table tbody tr td:last-child').textContent==='99'"),'Ergebnisse und Tabelle aktualisieren ohne Bedienung');
  offline=true;await page.wait("document.getElementById('tv-connection')&&!document.getElementById('tv-connection').hidden");
  check(await page.evaluate("document.querySelectorAll('.tv-match').length===2"),'Verbindungsfehler sichtbar, letzter Stand bleibt erhalten');
  offline=false;await page.wait("document.getElementById('tv-connection').hidden");
  check(true,'Wiederverbindung ohne weiteren Button');
  await page.reload();await page.wait("document.querySelectorAll('.tv-match').length===2");check(await page.evaluate("document.body.classList.contains('tv-mode')"),'Neuladen erhaelt TV-Ansicht');
  await page.click('[data-tv-close]');await page.wait("document.querySelector('[data-tv-open]')&&!document.body.classList.contains('tv-mode')");check(true,'X kehrt zur Liveansicht zurueck');
  await page.navigate(base+'?ansicht=tv&turnier=3');await page.wait("document.querySelector('.tv-privacy')");
  check(await page.evaluate("!document.querySelector('.tv-points,.tv-ranking,table,.tv-placements')&&document.querySelectorAll('.tv-match').length===2&&document.querySelectorAll('.tv-next-game').length===2"),'Ergebnissperre auch fuer TV: nur Paarungen und Teamfarben');await fit(1280,720);await page.screenshot('v15-tv-hidden.png');
  await page.navigate(base+'?ansicht=tv&turnier=2');await page.wait("document.querySelector('.tv-ranking')&&document.querySelectorAll('.tv-match').length===2");
  ko.tournament.status='completed';ko.tournament.current_round=2;ko.placements=ko.teams.map((team,i)=>({...team,rank:i+1}));ko.matches.forEach(m=>{m.round=2;m.status='completed';m.ends=[[6,0],[0,0],[0,0]]});revision++;
  await page.wait("document.querySelectorAll('.tv-placements li').length===4");
  check(await page.evaluate("document.body.classList.contains('tv-mode')&&new URLSearchParams(location.search).get('ansicht')==='tv'"),'TV bleibt bei Turnierabschluss offen und zeigt Platzierungen');await fit(1920,1080);
  await page.navigate(base+'?ansicht=tv&turnier=4');await page.wait("document.querySelectorAll('.tv-match').length===32");
  for(const [w,h]of[[1280,720],[1920,1080],[3840,2160]])await fit(w,h);
  check(await page.evaluate("document.querySelectorAll('.tv-next-game').length===32&&document.querySelectorAll('.tv-table tbody tr').length===64"),'Auch 32 Bahnen und 64 Teams ohne abgeschnittene Datensaetze');
  check(await page.evaluate("Array.from(document.querySelectorAll('.tv-team-name,.tv-table tr,.tv-next-game')).every(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})"),'Spielinfos und Tabellenzeilen liegen vollstaendig im Bildschirm');await fit(1920,1080);await page.screenshot('v15-tv-dense.png');
  noTournament=true;revision++;await page.navigate(base+'?ansicht=tv');await page.wait("document.querySelector('.tv-no-tournament')?.textContent.includes('Zurzeit')");check(true,'TV auch ohne aktuelles Turnier bedienbar');
  offline=true;await page.reload();await page.wait("document.querySelector('[data-tv-close]')&&document.querySelector('.tv-no-tournament')?.textContent.includes('Verbindung unterbrochen')");check(true,'X bleibt auch beim Start ohne Serververbindung erhalten');
  offline=false;await page.wait("document.querySelector('.tv-no-tournament')?.textContent.includes('Zurzeit')");
  check(posts===0&&privateReads===0,'TV verwendet ausschliesslich oeffentliche Lesezugriffe');check(errors.length===0,'Keine JavaScriptfehler');
  console.log(`TV-Ansicht bestanden: ${checks} Browserpruefungen, 720p/1080p/4K, 32 Bahnen/64 Teams, Live-Aktualisierung, Ergebnissperre und nur X als Bedienelement.`);
 });}finally{await new Promise(resolve=>server.close(resolve));}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
