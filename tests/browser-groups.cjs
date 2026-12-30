'use strict';
const {withBrowser}=require('./browser-tools.cjs');
const assert=require('node:assert/strict');
const fixture=require('../.qa/http-fixture.json');
const base='http://127.0.0.1:8765/eisstock/';
withBrowser(async({newPage,errors,dialogs})=>{
  const admin=await newPage(), viewer=await newPage(true);
  const wait=expr=>admin.wait("!document.body.hasAttribute('aria-busy') && ("+expr+")");
  const action=async key=>{
    await wait("document.querySelector('[data-action="+key+"]:not(:disabled)')");
    await admin.click('[data-action='+key+']');
    await wait('true');
  };
  await admin.viewport(1440);
  await admin.navigate(base+'?ansicht=admin');
  await wait("document.querySelector('#login-form')");
  await admin.evaluate(`document.querySelector('#login-form [name=username]').value=${JSON.stringify(fixture.username)};document.querySelector('#login-form [name=password]').value=${JSON.stringify(fixture.password)};document.getElementById('login-form').requestSubmit()`);
  await wait("!document.querySelector('#logout-button').hidden");
  await admin.click('[data-create]');
  await admin.evaluate(`const form=document.querySelector('#manage-form');form.elements.name.value='Gruppen-Cup';form.elements.mode.value='groups';form.elements.endsPerMatch.value=1;form.elements.mode.dispatchEvent(new Event('input',{bubbles:true}))`);
  assert.match(await admin.evaluate("document.querySelector('#round-preview').textContent"),/8, 10 oder 12/);
  for(const [n,games,rounds] of [[8,18,9],[10,25,13],[12,26,13]]) {
    const preview=await admin.evaluate(`form.elements.teams.value=Array.from({length:${n}},(_,i)=>'Eisstockmannschaft'+i).join(String.fromCharCode(10));form.elements.teams.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#round-preview').textContent`);
    assert.ok(preview.includes(games+' Spiele') && preview.includes(rounds+' Turnierrunden'));
  }
  await admin.evaluate('form.requestSubmit()');
  await wait("!document.querySelector('#manage-dialog').open");
  await action('generate');
  await wait("document.querySelectorAll('.group-panel').length===3");
  const id=await admin.evaluate("new URLSearchParams(location.search).get('turnier')");
  const fit=async page=>{
    for(const width of [320,390,768,1440]) {
      await page.viewport(width);
      const sizes=await page.evaluate("Array.from(document.querySelectorAll('html,.group-panel .table-scroll,.bracket-game')).filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth])");
      assert.deepEqual(sizes,[]);
    }
  };
  await fit(admin);
  await action('start');
  await viewer.navigate(base+'?turnier='+id);
  await viewer.wait("document.querySelector('.group-panel')");
  await fit(viewer);
  assert.equal(await viewer.evaluate("document.querySelectorAll('[data-edit],[data-action]').length"),0);
  await admin.evaluate(`(async()=>{
    const api='api/index.php?action=';
    const csrf=(await fetch(api+'session').then(r=>r.json())).csrf;
    const state=()=>fetch(api+'admin_state&id=${id}').then(r=>r.json());
    const send=async(a,p)=>{const r=await fetch(api+a,{method:'POST',headers:{'X-CSRF-Token':csrf,'Content-Type':'application/json'},body:JSON.stringify({id:${id},...p})});if(!r.ok)throw Error(await r.text())};
    for(let i=0;i<9;i++){
      const s=await state();
      for(const m of s.matches.filter(m=>m.status==='live')) await send('score',{matchId:m.id,matchVersion:m.version,ends:[[0,0]],finish:true});
      if(i<8)await send('next',{version:(await state()).tournament.version});
    }
  })()`);
  await admin.reload();
  for(const blocks of [3,4]){
    await wait("document.querySelector('[data-action=decide]')");
    await admin.click('[data-action=decide]');
    await wait("document.querySelectorAll('#order-fields fieldset').length==="+blocks);
    await admin.evaluate("document.querySelectorAll('#order-fields fieldset').forEach(el=>el.querySelectorAll('select').forEach((s,i)=>s.selectedIndex=i+1));document.querySelector('#order-dialog form').requestSubmit()");
    await wait("!document.querySelector('#order-dialog').open");
  }
  await action('finals');
  await wait("document.querySelector('#review-dialog').open");
  assert.ok(await admin.evaluate("document.querySelector('#review-list').textContent.includes('Sieger Halbfinale 1')"));
  await admin.click('#review-confirm');
  await wait("document.querySelector('.admin-toolbar').textContent.includes('Endrunde')");

  for(let i=0;i<8;i++){
    await wait("document.querySelector('.match-card .match-action.button-yellow')");
    await admin.click('.match-card .match-action.button-yellow');
    await admin.click('[data-end][data-value="0"]');
    await admin.evaluate("document.querySelector('#shootout').selectedIndex=1");
    await admin.click('#finish-match');
    await wait("!document.querySelector('#score-dialog').open");
    if(i%2 && i<7)await action('next');
  }
  await action('finish');
  await viewer.reload();
  await viewer.wait("document.querySelectorAll('#final-table li').length===12");
  await fit(viewer);
  assert.ok(await viewer.evaluate("document.querySelector('#final-games').textContent.includes('Stechen für')"));
  await viewer.navigate(base+'?ansicht=tv&turnier='+id);
  await viewer.wait("document.querySelectorAll('.tv-placements li').length===12");
  assert.deepEqual(errors,[]);
  console.log('Gruppen-Cup im Browser bestanden: Vorschau, 12 Teams, mobile Tabellen, Gleichstände, Endrunde, Stechen, Archiv und TV.');
}).catch(e=>{console.error(e);process.exitCode=1;});
