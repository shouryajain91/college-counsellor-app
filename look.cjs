const {chromium}=require('playwright-core');
(async()=>{const b=await chromium.launch({channel:'chrome'});const u='http://127.0.0.1:8123/';
const run=async(n,w,h,dark)=>{const c=await b.newContext({viewport:{width:w,height:h},colorScheme:dark?'dark':'light'});const p=await c.newPage();p.on('pageerror',e=>console.log(n,'ERR',e.message));await p.goto(u);await p.waitForTimeout(800);
 console.log(n,'wider by',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
 await p.evaluate(async()=>{for(const i of document.images){i.loading='eager'}await Promise.all([...document.images].map(i=>i.decode().catch(()=>console.log('bad'+i.src))))});
 await p.screenshot({path:n+'-full.png',fullPage:true});
 for(const v of['live','v2']){await p.click(`[data-v=${v}]`);await p.click('#try');const f=p.frameLocator('#phone iframe');await f.locator('.welcome-cta .btn-primary').click({timeout:40000});await f.locator('.es-input').fill('Asha');const P=(r)=>f.locator('.es-pick').filter({hasText:r}).click();const N=()=>f.locator('.wizard-foot .btn-primary').click();await P(/^Class 12/);await P(/^Engineering/);await N();await f.locator('.state-picker input').fill('Maha');await f.locator('.state').filter({hasText:'Maharashtra'}).click();await P(/^General/);await N();await N();if(await f.locator('.sch-hook').count())await f.locator('.sch-hook').click();else await N();await f.locator('.phone-input input').fill('+91 98765 43210');await f.locator('.es-wa-card').click();await p.waitForTimeout(900);await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${n}-try-${v}.png`});console.log(n,v,'opens and taps')}
 await c.close()};
await run('wide',1200,900,false);await run('phone',375,780,true);await b.close()})().catch(e=>{console.log('FAILED',e.message);process.exit(1)});
