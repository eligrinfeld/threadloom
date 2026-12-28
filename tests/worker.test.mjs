import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const geometryCode = script.slice(script.indexOf('function normalizeFrame'), script.indexOf('function outline'));
const validateCode = script.slice(script.indexOf('function validateProject'), script.indexOf('function restore'));
const tileCode = script.slice(script.indexOf('function tilePlan'), script.indexOf('function updateMaterials'));
const geom = vm.createContext({ clamp: (v,a,b) => Math.min(b,Math.max(a,v)) });
vm.runInContext(geometryCode + validateCode + tileCode + script.slice(script.indexOf("function boxBlur"),script.indexOf("function getFocus")), geom);
const { normalizeFrame, innerFrame, perimeter, nailPoint, chordLength, canvasGeometry, pixelPoint, tilePlan, validateProject, benchmarkPreset, threadByColor, instructionForPass, isColorSwitch, passColor, photoStats, enhanceGray, patternMetrics } = geom;
const near=(actual,expected,tol=1e-7)=>assert.ok(Math.abs(actual-expected)<=tol,`${actual} != ${expected}`);

function runWorker(frame, { n = 160, max = 1500, alpha = .105, blank = false, solver = "generateWorker" } = {}) {
 const geo = canvasGeometry(frame,224);
 const {width,height,cx,cy} = geo;
 const target = new Float32Array(width*height);
 if(!blank)for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   if(((x-cx)/(width*.32))**2+((y-cy)/(height*.35))**2<1)target[y*width+x]=.85;
 }
 const points=Array.from({length:n},(_,i)=>pixelPoint(i,n,frame,geo).map(Math.round));
 const physicalPoints=Array.from({length:n},(_,i)=>nailPoint(i,n,frame));
 for(const [x,y] of points)assert.ok(x>=0&&x<width&&y>=0&&y<height);
 let result;
 const self={postMessage(m){if(m.type==='done'||m.type==='error')result=m}};
 const sandbox=vm.createContext({self,Float32Array,Uint16Array,Uint32Array,Math,Array});
 const worker=script.slice(script.indexOf('function generateWorker()'),script.indexOf('function cancelGeneration'));
 vm.runInContext(worker+';'+solver+'()',sandbox);
 self.onmessage({data:{target,width,height,points,physicalPoints,n,max,alpha,frame,mode:"portrait"}});
 assert.equal(result?.type,'done',result?.message);
 return result;
}

test('standalone script is valid JavaScript',()=>assert.doesNotThrow(()=>new vm.Script(script)));

test('round frame preserves the legacy 46 cm nail circle and orientation',()=>{
 const f=normalizeFrame({shape:'circle',width:50,height:70,inset:2});
 near(f.height,50);near(innerFrame(f).width,46);near(perimeter(f),Math.PI*46);
 const a=nailPoint(0,200,f),b=nailPoint(50,200,f);
 near(a[0],0);near(a[1],-23);near(b[0],23);near(b[1],0);
 near(chordLength([0,100],200,f),46);
});

test('16 × 20 in canvas has exact inset edges and a clockwise rectangular perimeter',()=>{
 const f=normalizeFrame({shape:'rectangle',width:16*2.54,height:20*2.54,inset:.75*2.54});
 const d=innerFrame(f);near(d.width,14.5*2.54);near(d.height,18.5*2.54);
 const n=200,points=Array.from({length:n},(_,i)=>nailPoint(i,n,f));
 near(points[0][0],0);near(points[0][1],-d.height/2);
 assert.ok(points[1][0]>0);
 for(const [x,y] of points){
   assert.ok(Math.abs(x)<=d.width/2+1e-7&&Math.abs(y)<=d.height/2+1e-7);
   assert.ok(Math.abs(Math.abs(x)-d.width/2)<1e-7||Math.abs(Math.abs(y)-d.height/2)<1e-7);
 }
 const g=canvasGeometry(f,224);
 assert.ok(g.height>g.width);
 near(g.height/g.width,20/16,.02);
 const wide=canvasGeometry({...f,width:f.height,height:f.width},224);
 assert.ok(wide.width>wide.height);
});

test('square is four straight sides, not a circle',()=>{
 const f=normalizeFrame({shape:'square',width:30,height:40,inset:2});
 near(f.height,30);near(perimeter(f),4*26);
 const corner=nailPoint(1,8,f);
 near(corner[0],13);near(corner[1],-13);
 near(chordLength([0,4],8,f),26);
});

test('tile plan covers the physical canvas on Letter and A4 paper',()=>{
 const f=normalizeFrame({shape:'rectangle',width:16*2.54,height:20*2.54,inset:1.9});
 for(const p of [{w:215.9,h:279.4},{w:210,h:297}]){
   const t=tilePlan(f,p);
   assert.ok(t.cols*t.ww>=f.width*10+24&&t.rows*t.hh>=f.height*10+24);
   assert.ok((t.cols-1)*t.ww<t.width && (t.rows-1)*t.hh<t.height);
 }
});

for(const frame of [
 normalizeFrame({shape:'circle',width:50,inset:2}),
 normalizeFrame({shape:'square',width:40,inset:2}),
 normalizeFrame({shape:'rectangle',width:40.64,height:50.8,inset:1.905}),
 normalizeFrame({shape:'rectangle',width:60.96,height:45.72,inset:1.905})
]){
 test(`generates valid continuous path and exact thread length: ${frame.shape} ${frame.width} × ${frame.height}`,()=>{
   const n=160,max=1500,{path,length}=runWorker(frame,{n,max});
   assert.equal(path[0],0);assert.ok(path.length>100&&path.length<=max+1);
   for(let i=0;i<path.length;i++){
    assert.ok(Number.isInteger(path[i])&&path[i]>=0&&path[i]<n);
    if(i){const gap=Math.min(Math.abs(path[i]-path[i-1]),n-Math.abs(path[i]-path[i-1]));assert.ok(gap>=Math.max(4,Math.round(n*.045)))}
   }
   near(length,chordLength(path,n,frame),1e-5);
 });
}

test('pure white target produces no unnecessary passes',()=>{
 const {path,length}=runWorker(normalizeFrame({shape:'rectangle',width:26,height:35,inset:1.5}),{n:80,max:500,blank:true});
 assert.equal(path.length,1);assert.equal(length,0);
});

test('legacy round projects migrate without changing nail path, progress, or length',()=>{
 const p=validateProject({version:1,n:200,alpha:.105,diam:46,path:[0,100,50],name:'old',completed:1});
 assert.equal(p.version,3);assert.equal(p.frame.shape,'circle');near(p.frame.width,50);near(p.frame.inset,2);near(p.threadCm,46+46/Math.sqrt(2));assert.equal(p.completed,1);assert.equal(p.path.join(','),'0,100,50');
});

test('rectangular projects restore exact dimensions, progress and computed length',()=>{
 const frame={shape:'rectangle',width:40.64,height:50.8,inset:1.905};
 const p=validateProject({version:2,n:200,alpha:.105,frame,path:[0,100],completed:1});
 near(p.frame.width,frame.width);near(p.frame.height,frame.height);near(p.frame.inset,frame.inset);near(p.threadCm,frame.height-2*frame.inset);assert.equal(p.completed,1);
 assert.throws(()=>validateProject({version:2,n:200,alpha:.105,frame:{...frame,inset:30},path:[0,100]}));
});

const focus={x:.5,y:.54,size:.62};
const w=64,h=64,mask=new Uint8Array(w*h).fill(1);
function fixture(fn){return Float32Array.from({length:w*h},(_,i)=>fn(i%w,Math.floor(i/w)))}
const portrait=fixture((x,y)=>{if(((x-32)/20)**2+((y-32)/27)**2>1)return .95;if((y>23&&y<29)&&(Math.abs(x-23)<6||Math.abs(x-41)<6))return .1;if(y>42&&y<46&&Math.abs(x-32)<11)return .2;return .55+.14*Math.cos((x-32)/10)});
test('suitability detects flat images and identifies useful contrast',()=>{
 const flat=fixture(()=>.7);
 assert.equal(photoStats(flat,w,h,mask,focus).level,'bad');
 const rich=photoStats(portrait,w,h,mask,focus);
 assert.ok(rich.range>.32);assert.notEqual(rich.level,'bad');
});
test('enhancement preserves white, bounds output and respects the nail mask',()=>{
 const white=fixture(()=>1);assert.ok(enhanceGray(white,w,h,mask).every(v=>v>.999));
 const m=mask.slice();m[0]=0;
 const enhanced=enhanceGray(portrait,w,h,m,{auto:true,mode:'portrait',focus,soft:true});
 assert.equal(enhanced[0],1);
 assert.ok(enhanced.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 assert.ok(enhanced.some((v,i)=>Math.abs(v-portrait[i])>.025));
});
test('peripheral lightening is optional and strongest away from the focus',()=>{
 const gray=fixture(()=>.3);
 const normal=enhanceGray(gray,w,h,mask,{auto:false,mode:'portrait',focus,soft:false});
 const soft=enhanceGray(gray,w,h,mask,{auto:false,mode:'portrait',focus,soft:true});
 assert.ok(soft[0]-normal[0]>.15);
 assert.ok(soft[35*w+32]-normal[35*w+32]<.01);
});
test('quality assessment distinguishes a matching pattern from blank or inverted art',()=>{
 const dark=Float32Array.from(portrait,v=>1-v);
 const good=patternMetrics(dark,dark,w,h,mask,focus,'portrait');
 const blank=patternMetrics(dark,new Float32Array(w*h),w,h,mask,focus,'portrait');
 const inverted=patternMetrics(dark,portrait,w,h,mask,focus,'portrait');
 assert.equal(good.score,100);assert.ok(good.detailMatch>.99);
 assert.ok(blank.score<good.score-50);assert.ok(inverted.score<good.score-50);
});
test('v3 project preserves portrait focus, prepared and original crops, settings and high-detail paths',()=>{
 const frame={shape:'rectangle',width:40.64,height:50.8,inset:1.905};
 const path=Array.from({length:7001},(_,i)=>i%2?100:0);
 const p=validateProject({version:3,n:200,alpha:.04,frame,path,completed:5500,optimization:'portrait',focus:{x:.4,y:.55,size:.5},enhanced:true,settings:{contrast:1.2,brightness:8,soft:true},target:'data:image/png;base64,AAAA',original:'data:image/png;base64,BBBB'});
 assert.equal(p.version,3);assert.equal(p.path.length,7001);assert.equal(p.completed,5500);assert.equal(p.optimization,'portrait');assert.equal(p.focus.x,.4);assert.equal(p.enhanced,true);assert.equal(p.settings.soft,true);assert.equal(p.original,'data:image/png;base64,BBBB');
});
test('rectangle excludes chords along a single straight side',()=>{
 const f=normalizeFrame({shape:'rectangle',width:40.64,height:50.8,inset:1.905}),n=160;
 const {path}=runWorker(f,{n,max:500});
 const rx=f.width/2-f.inset,ry=f.height/2-f.inset;
 for(let i=1;i<path.length;i++){const a=nailPoint(path[i-1],n,f),b=nailPoint(path[i],n,f);
 assert.ok(!(Math.abs(a[0]-b[0])<1e-7&&Math.abs(Math.abs(a[0])-rx)<1e-7)&&!(Math.abs(a[1]-b[1])<1e-7&&Math.abs(Math.abs(a[1])-ry)<1e-7));}
});

test('benchmarked presets select tested nail counts, pass budgets and opacities',()=>{
 const frame=normalizeFrame({shape:'rectangle',width:40.64,height:50.8,inset:2});
 const expected={quick:[200,1500,.10],efficient:[240,3000,.075],balanced:[240,4500,.055],detail:[240,7000,.04]};
 for(const [key,values] of Object.entries(expected)){
  const p=benchmarkPreset(key,frame);assert.deepEqual([p.n,p.max,p.alpha],values);assert.equal(p.limited,false);
 }
 assert.equal(benchmarkPreset('custom',frame),null);
});
test('recommended nail count respects nominal spacing where possible without changing measured frame',()=>{
 const frame=normalizeFrame({shape:'rectangle',width:20.32,height:25.4,inset:2});
 const before=JSON.stringify(frame),p=benchmarkPreset('detail',frame);
 assert.ok(p.n<240&&p.n>=80&&p.n%10===0);assert.ok(perimeter(frame)*10/p.n>=5);
 assert.equal(JSON.stringify(frame),before);assert.equal(p.limited,true);
 const tiny=normalizeFrame({shape:'circle',width:10,inset:2});
 assert.equal(benchmarkPreset('balanced',tiny).n,80);
});
test('original-photo provenance is retained and legacy fallback not mislabeled',()=>{
 const frame={shape:'rectangle',width:40.64,height:50.8,inset:2};
 const o={version:3,n:240,alpha:.055,frame,path:[0,120],original:'data:image/png;base64,AAAA',target:'data:image/png;base64,BBBB'};
 assert.equal(validateProject(o).originalAvailable,true);assert.equal(validateProject({...o,originalAvailable:false}).originalAvailable,false);
 assert.equal(validateProject({...o,version:2,original:undefined}).originalAvailable,false);
});

test('feature-aware portrait worker returns a valid continuous path within the budget',()=>{
 const f=normalizeFrame({shape:'rectangle',width:40.64,height:50.8,inset:2});
 const r=runWorker(f,{n:120,max:950,alpha:.04,solver:'generateFeatureWorker'});
 assert.ok(r.path.length>2&&r.path.length<=951);near(r.length,chordLength(r.path,120,f),1e-5);
});
test('layered worker produces aligned color data and valid continuous geometry',()=>{
 const f=normalizeFrame({shape:'rectangle',width:40.64,height:50.8,inset:2});
 const r=runWorker(f,{n:120,max:1500,alpha:.10,solver:'generateLayeredWorker'});
 assert.ok(r.path.length>2&&r.path.length<=1501);assert.equal(r.colors.length,r.path.length);
 assert.equal(r.colors[0],0);assert.equal(r.colors[1],0);assert.ok(r.colors.every(c=>c===0||c===1));
 let switches=0;for(let i=2;i<r.colors.length;i++)if(r.colors[i]!==r.colors[i-1])switches++;
 assert.ok(switches<=2);near(r.length,chordLength(r.path,120,f),1e-5);
});
test('layered project preserves both thread lengths and correct switch instructions',()=>{
 const frame=normalizeFrame({shape:'rectangle',width:40.64,height:50.8,inset:2}),o={version:4,n:200,alpha:.04,frame,path:[0,100,1,101,2],colors:[0,0,1,1,0],completed:1};
 const p=validateProject(o),lengths=threadByColor(p);
 assert.equal(p.version,4);assert.equal(p.colors.join(','),'0,0,1,1,0');near(lengths[0]+lengths[1],p.threadCm/100*1.15,1e-8);
 assert.equal(isColorSwitch(p,2),true);assert.equal(isColorSwitch(p,3),false);assert.equal(isColorSwitch(p,4),true);
 assert.match(instructionForPass(p,2),/SWITCH TO WHITE.*nail 101.*nail 2/);
 assert.match(instructionForPass(p,4),/SWITCH TO BLACK/);
 assert.throws(()=>validateProject({...o,colors:[0,0,1]}));assert.throws(()=>validateProject({...o,colors:[0,1,0,1,0]}));
});
test('new profiles preserve geometry and explicitly opt into layers',()=>{
 const f=normalizeFrame({shape:'rectangle',width:40.64,height:50.8,inset:2});
 const fine=benchmarkPreset('fine',f),layered=benchmarkPreset('layered',f);assert.equal(fine.n,280);assert.equal(fine.alpha,.025);assert.equal(fine.layered,false);assert.equal(layered.layered,true);assert.equal(layered.max,8000);assert.equal(layered.alpha,.04);
});
