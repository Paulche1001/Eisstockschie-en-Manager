'use strict';
async function stepTo(page, index) {
  await page.wait("!document.body.hasAttribute('aria-busy')");
  for (let guard=0;guard<256;guard++) {
    const current=await page.evaluate("Number(document.querySelector('#score-fields fieldset').dataset.scoreIndex)");
    if(current===index)return;
    const selector=current<index?'[data-score-next]':'[data-score-prev]';
    const matchId=await page.evaluate("document.getElementById('score-dialog').dataset.matchId");
    if(!await page.evaluate(`Boolean(document.querySelector('${selector}'))&&!document.querySelector('${selector}').disabled`))throw Error(`Durchgang ${index+1} noch nicht freigegeben`);
    await page.click(selector);
    await page.wait(`(!document.getElementById('score-dialog').open||Number(document.querySelector('#score-fields fieldset').dataset.scoreIndex)!==${current})&&!document.body.hasAttribute('aria-busy')`);
    if(await page.evaluate("!document.getElementById('score-dialog').open"))await page.click(`.match-card [data-edit="${matchId}"]`);
  }
  throw Error('Zu viele Schritte');
}
async function selectPoints(page,index,side,value){await stepTo(page,index);await page.click(`[data-end="${index}"][data-side="${side}"][data-value="${value}"]`);}
module.exports={stepTo,selectPoints};
