import { chromium } from 'playwright';
import fs from 'node:fs';
const out='docs/qa-art-props-3/game';
const report={samples:[],errors:[],requests:[],console:[],crashed:false};
let browser;
try {
 browser=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--disk-cache-dir=/dev/shm/props3qa-2612/http']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 page.on('pageerror',e=>report.errors.push(e.stack||e.message));
 page.on('crash',()=>{report.crashed=true;console.log('PAGE CRASH')});
 page.on('requestfailed',r=>report.requests.push({url:r.url(),failure:r.failure()?.errorText}));
 page.on('response',r=>{if(r.status()>=400) report.requests.push({url:r.url(),status:r.status()})});
 page.on('console',m=>{if(['warning','error'].includes(m.type()))report.console.push({type:m.type(),text:m.text()})});
 await page.goto('http://127.0.0.1:5178/',{waitUntil:'domcontentloaded'});
 for (const sec of [2,5,10,20,40]) {
  await page.waitForTimeout((sec-(report.samples.at(-1)?.sec||0))*1000);
  const sample=await page.evaluate(()=>({game:!!window.__SAKE_GAME__,active:window.__SAKE_GAME__?.scene?.getScenes(true).map(x=>x.scene.key),all:window.__SAKE_GAME__?.scene?.scenes?.map(x=>({key:x.scene.key,status:x.scene.settings.status})),loading:window.__SAKE_LOADING__}));
  report.samples.push({sec,...sample});console.log(JSON.stringify(report.samples.at(-1)));
  if(sec===2)await page.screenshot({path:out+'/boot-diagnostic-shm-2s.png',timeout:3000}).catch(e=>console.log('screenshot error',e.message));
 }
} catch(e){report.failure=e.stack||String(e);console.log('DIAGNOSTIC FAILURE',report.failure);process.exitCode=1}
finally{fs.writeFileSync(out+'/boot-diagnostic-shm.json',JSON.stringify(report,null,2)+'\n');if(browser)await browser.close().catch(()=>{});}
