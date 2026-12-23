// npm install --no-save playwright && node tests/play.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1360,height:850}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(process.argv[2]||pathToFileURL(process.cwd()+'/index.html').href);
 const ready=()=>p.waitForSelector('#reroll',{timeout:15000});
 await ready();
 const game=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('afterbloom-1')));
 const placeAt=async(q,r)=>{
  const [x,y]=await p.evaluate(([q,r])=>pos(world.cells.find(c=>c.q===q&&c.r===r)),[q,r]);
  await p.mouse.click(x,y);
 };
 await placeAt(1,0);
 let w=await game();
 assert.deepEqual(w.combos,[5]);assert.deepEqual(w.finds,[0]);assert.equal(w.hand.length,4);
 await p.getByRole('button',{name:/Solar/}).click();await placeAt(-2,-1);
 w=await game();assert.deepEqual(w.combos,[5,6]);
 await p.reload();await ready();assert.deepEqual((await game()).cells,w.cells);
 await p.evaluate(()=>{for(let i=0;i<30;i++)tick()});
 assert.ok((await game()).cells.filter(c=>c.t).length>7);
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(200);
 assert.ok(await p.evaluate(()=>document.querySelector('footer').getBoundingClientRect().left>=0));
 for(let i=0;i<50;i++){
   w=await game();if(w.done)break;
   let c=w.cells.find(c=>!c.t)||w.cells[18];
   let index=w.hand.findIndex(a=>a.rare>=0);
   await p.locator('#choices button').nth(Math.max(0,index)).click();
   await placeAt(c.q,c.r);
   await p.evaluate(()=>{if(!world.done)tick()});
 }
 w=await game();assert.ok(w.done);assert.equal(w.finds.length,4);
 await p.click('#back');await p.click('#book');await p.click('#new');await p.click('#back');
 assert.equal((await game()).done,true);
 await p.click('#book');await p.click('#new');await p.click('#reset');
 assert.equal((await game()).turn,0);
 assert.deepEqual(errors,[]);
 console.log('PASS · both combos, rare rewards, local reload, spread, mobile, superintelligence, cancel and reset');
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
