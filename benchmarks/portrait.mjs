/**
 * Portrait regression benchmark. Requires Node 18+ and @napi-rs/canvas (dev-only).
 * Run: npm install --no-save @napi-rs/canvas && node benchmarks/portrait.mjs
 */
import fs from 'node:fs';
import vm from 'node:vm';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createRequire } from 'node:module';
const { createCanvas, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas');
import { performance } from 'node:perf_hooks';
import os from 'node:os';

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const helper=source.slice(source.indexOf('function normalizeFrame'),source.indexOf('function outline'))+source.slice(source.indexOf('function boxBlur'),source.indexOf('function getFocus'));
const ctx=vm.createContext({clamp:(v,a,b)=>Math.min(b,Math.max(a,v))});vm.runInContext(helper,ctx);
const { normalizeFrame,innerFrame,canvasGeometry,nailPoint,pixelPoint,enhanceGray,patternMetrics,photoStats }=ctx;
const workerCode=source.slice(source.indexOf('function generateWorker()'),source.indexOf('function cancelGeneration'));
const guide=Buffer.from(html.match(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/)[1],'base64');
const fixtures=[
 {name:'studio-square',tile:0,shape:'rectangle',width:50,height:50,mode:'portrait'},
 {name:'studio-round',tile:0,shape:'circle',width:50,height:50,mode:'portrait'},
 {name:'studio-rectangle',tile:0,shape:'rectangle',width:40.64,height:50.8,mode:'portrait'},
 {name:'cat-rectangle',tile:1,shape:'rectangle',width:40.64,height:50.8,mode:'portrait'},
 {name:'busy-square',tile:2,shape:'square',width:50,height:50,mode:'balanced'},
 {name:'soft-portrait',tile:3,shape:'rectangle',width:40.64,height:50.8,mode:'portrait'}
];
const settings=[
 {tier:'quick',max:1500,alpha:.10},
 {tier:'balanced',max:3500,alpha:.065},
 {tier:'detail',max:7000,alpha:.04},
];
const counts=[160,200,240,280];
const dark=a=>Float32Array.from(a,v=>1-v);
async function prepare(fixture){
 let img;
 if(fixture.path) img=await loadImage(fixture.path);
 else {let src=await loadImage(guide),size=Math.floor(src.width/2);img=createCanvas(size,size);img.getContext('2d').drawImage(src,(fixture.tile%2)*size,Math.floor(fixture.tile/2)*size,size,size,0,0,size,size)}
 const f=normalizeFrame({...fixture,inset:2}),g=canvasGeometry(f,224),{width:w,height:h}=g,d=innerFrame(f),iw=Math.max(2,Math.round(d.width*g.scale)),ih=Math.max(2,Math.round(d.height*g.scale)),canvas=createCanvas(w,h),p=canvas.getContext('2d');
 p.fillStyle='#fff';p.fillRect(0,0,w,h);const scale=Math.max(iw/img.width,ih/img.height);p.save();p.beginPath();p.rect(g.cx-iw/2+.5,g.cy-ih/2+.5,iw,ih);p.clip();p.drawImage(img,g.cx-img.width*scale/2+.5,g.cy-img.height*scale/2+.5,img.width*scale,img.height*scale);p.restore();
 const rgba=p.getImageData(0,0,w,h).data,gray=new Float32Array(w*h),mask=new Uint8Array(w*h),rx=d.width*g.scale/2,ry=d.height*g.scale/2;
 const focus={x:.5,y:(f.inset+.54*d.height)/f.height,size:.62*Math.min(d.width/f.width,d.height/f.height)};
 for(let i=0;i<gray.length;i++){const dx=(i%w-g.cx)/rx,dy=(Math.floor(i/w)-g.cy)/ry;mask[i]=f.shape==='circle'?dx*dx+dy*dy<=1:Math.abs(dx)<=1&&Math.abs(dy)<=1;gray[i]=mask[i]?(.2126*rgba[4*i]+.7152*rgba[4*i+1]+.0722*rgba[4*i+2])/255:1}
 return {f,g,w,h,mask,focus,original:dark(gray),target:dark(enhanceGray(gray,w,h,mask,{auto:true,mode:fixture.mode,focus})),suitability:photoStats(gray,w,h,mask,focus).grade};
}
// Independent 1200 px artwork raster, matching the UI's physical line width and
// compositing; downsampled before scoring, rather than inspecting the solver's loss.
function render(path,n,alpha,f,g,colors){
 const wide=canvasGeometry(f,1200),canvas=createCanvas(wide.width,wide.height),p=canvas.getContext('2d');
 p.fillStyle='#fff';p.fillRect(0,0,wide.width,wide.height);p.strokeStyle='rgba(0,0,0,'+alpha+')';p.lineWidth=1200/224*.90;p.lineCap='butt';
 const pts=Array.from({length:n},(_,i)=>pixelPoint(i,n,f,wide));for(let i=1;i<path.length;i++){if(colors)p.strokeStyle=colors[i]?'rgba(255,255,255,'+alpha+')':'rgba(0,0,0,'+alpha+')';p.beginPath();p.moveTo(...pts[path[i-1]]);p.lineTo(...pts[path[i]]);p.stroke()}
 const small=createCanvas(g.width,g.height),c=small.getContext('2d');c.drawImage(canvas,0,0,g.width,g.height);const image=c.getImageData(0,0,g.width,g.height).data;
 return Float32Array.from({length:g.width*g.height},(_,i)=>1-image[4*i]/255);
}
async function run({fixture,n,tier,max,alpha,variant='base'}){
 const {f,g,w,h,mask,focus,original,target,suitability}=await prepare(fixture);
 const points=Array.from({length:n},(_,i)=>pixelPoint(i,n,f,g).map(Math.round)),physicalPoints=Array.from({length:n},(_,i)=>nailPoint(i,n,f));let result;
 const self={postMessage(m){if(m.type==='done'||m.type==='error')result=m}};const c=vm.createContext({self,Float32Array,Uint16Array,Uint32Array,Math,Array});const name=variant==='layered'?'generateLayeredWorker':variant==='feature'?'generateFeatureWorker':'generateWorker';vm.runInContext(workerCode+';'+name+'()',c);
 const start=performance.now();self.onmessage({data:{target,width:w,height:h,points,physicalPoints,n,max,alpha,frame:f,mode:fixture.mode,focus}});const ms=Math.round(performance.now()-start);if(result?.type!=='done')throw Error(result?.message||'No result');
 const out=render(result.path,n,alpha,f,g,result.colors),quality=patternMetrics(original,out,w,h,mask,focus,fixture.mode),prepared=patternMetrics(target,out,w,h,mask,focus,fixture.mode);
 return {fixture:fixture.name,suitability,tier,n,max,alpha,variant,passes:result.path.length-1,whitePasses:result.colors?.filter(x=>x===1).length||0,metres:Math.round(result.length/100*1.15),score:quality.score,detail:+quality.detailMatch.toFixed(4),focus:+quality.focusFit.toFixed(4),tone:+quality.toneFit.toFixed(4),preparedScore:prepared.score,ms};
}
if(!isMainThread){
 parentPort.on('message',async job=>{try{parentPort.postMessage(await run(job))}catch(e){parentPort.postMessage({error:String(e.stack||e),job})}});
}else{
 const profiles=[{tier:'coarse-reference',n:280,max:1500,alpha:.18,variant:'base'},{tier:'v4-high',n:240,max:7000,alpha:.04,variant:'base'},{tier:'v5-high',n:240,max:7000,alpha:.04,variant:'feature'},{tier:'v5-fine',n:280,max:8000,alpha:.025,variant:'feature'},{tier:'v5-layered',n:240,max:8000,alpha:.04,variant:'layered'}];
 const jobs=fixtures.slice(0,4).flatMap(fixture=>profiles.map(p=>({fixture,...p})));
 const poolSize=Math.min(Number(process.env.BENCH_JOBS)||4,os.availableParallelism?.()||4,jobs.length);
 const results=[];let cursor=0;
 await Promise.all(Array.from({length:poolSize},()=>new Promise((resolve,reject)=>{
  const worker=new Worker(new URL(import.meta.url));
  const next=()=>{if(cursor===jobs.length){worker.terminate().then(resolve,reject);return}worker.postMessage(jobs[cursor++])};
  worker.on('message',r=>{if(r.error){reject(Error(r.error));return}results.push(r);console.log(JSON.stringify(r));next()});worker.on('error',reject);next();
 })));
 if(results.length!==jobs.length)throw Error('Incomplete sweep');
}
