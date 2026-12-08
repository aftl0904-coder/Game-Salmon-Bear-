import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const OUT=process.env.QA_OUT, BASE=process.env.QA_BASE_URL??'http://127.0.0.1:47313/';
fs.mkdirSync(OUT,{recursive:true});
const names=['huihui','guard','denim','brownie','shiba','snowcat','ginger','fleecy','kuro','gnome','tigercub'];
const browser=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
for(const mode of ['desktop','mobile']) {
 const config=mode==='desktop'?{viewport:{width:1280,height:720}}:{viewport:{width:750,height:342},isMobile:true,hasTouch:true};
 const ctx=await browser.newContext(config),page=await ctx.newPage(); const errors=[];
 page.on('pageerror',e=>errors.push(e.message)); page.on('response',r=>{if(r.url().includes('/art/friends-hd/')&&r.status()!==200)errors.push(`${r.status()} ${r.url()}`)});
 try {
  await page.goto(BASE,{waitUntil:'domcontentloaded'});
  await page.setContent(`<style>body{margin:0;background:#d8e9e2;font:14px sans-serif}nav{position:sticky;top:0;background:#fff;padding:5px;z-index:10;display:flex;gap:8px}button{font-size:14px;padding:10px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:5px}section{background:#f5ead8;text-align:center}canvas{width:165px;height:180px;object-fit:contain;image-rendering:pixelated}</style><nav><button id='b0'>caged</button><button id='b1'>cheer</button><button id='b2'>wave</button><button id='b3'>sit</button></nav><main></main>`);
  const details=await page.evaluate(async(names)=>{
   const list=[]; const main=document.querySelector('main');
   for(const id of names){
    const r=await fetch(`/art/friends-hd/${id}.json`);if(!r.ok)throw new Error('json '+id+' '+r.status); const m=await r.json();
    const img=new Image(); img.src=`/art/friends-hd/${id}.png`; await img.decode();
    if(img.naturalWidth!==4*m.frameWidth||img.naturalHeight!==m.frameHeight)throw new Error('dimensions '+id);
    const section=document.createElement('section'),cap=document.createElement('div'),canvas=document.createElement('canvas');cap.textContent=id;canvas.width=200;canvas.height=200;section.append(cap,canvas);main.append(section);list.push({id,m,img,canvas});
   }
   let frame=0; function render(f){frame=f;for(const {m,img,canvas} of list){const c=canvas.getContext('2d');c.clearRect(0,0,200,200);c.imageSmoothingEnabled=false;const scale=Math.min(200/m.frameWidth,200/m.frameHeight),w=m.frameWidth*scale,h=m.frameHeight*scale;c.drawImage(img,f*m.frameWidth,0,m.frameWidth,m.frameHeight,(200-w)/2,(200-h)/2,w,h)}};
   for(let i=0;i<4;i++)document.getElementById('b'+i).onclick=()=>render(i);
   document.addEventListener('keydown',e=>{if(e.key==='ArrowRight')render((frame+1)%4)});render(0);
   window.__test={frame:()=>frame,hash:()=>list.map(x=>x.canvas.toDataURL()),names:list.map(x=>x.id)};
   return list.map(x=>({id:x.id,width:x.img.naturalWidth,height:x.img.naturalHeight,frameWidth:x.m.frameWidth,frameHeight:x.m.frameHeight}));
  },names);
  const prev=await page.evaluate(()=>window.__test.hash());
  if(mode==='desktop')for(let i=0;i<3;i++)await page.keyboard.press('ArrowRight');
  else await page.locator('#b3').tap();
  assert.equal(await page.evaluate(()=>window.__test.frame()),3);
  const cur=await page.evaluate(()=>window.__test.hash());
  assert.equal(details.length,11); assert.ok(cur.every((x,i)=>x!==prev[i])); assert.deepEqual(errors,[]);
  await page.screenshot({path:`${OUT}/friends-preview-${mode}.png`});
  results.push({mode,input:mode==='desktop'?'keyboard ArrowRight':'touch tap',viewport:config.viewport,loaded:details,poseChanged:true,errors,passed:true});
 }catch(e){results.push({mode,errors,error:e.stack??String(e),passed:false}); await page.screenshot({path:`${OUT}/friends-preview-${mode}-failure.png`}).catch(()=>{});}
 await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/friends-preview-results.json`,JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results));if(results.some(x=>!x.passed))process.exitCode=1;
