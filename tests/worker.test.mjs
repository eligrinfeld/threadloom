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
vm.runInContext(geometryCode + validateCode + tileCode, geom);
const { normalizeFrame, innerFrame, perimeter, nailPoint, chordLength, canvasGeometry, pixelPoint, tilePlan, validateProject } = geom;
const near=(actual,expected,tol=1e-7)=>assert.ok(Math.abs(actual-expected)<=tol,`${actual} != ${expected}`);

function runWorker(frame, { n = 160, max = 1500, alpha = .105, blank = false } = {}) {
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
 vm.runInContext(worker+';generateWorker()',sandbox);
 self.onmessage({data:{target,width,height,points,physicalPoints,n,max,alpha}});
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
 assert.equal(p.version,2);assert.equal(p.frame.shape,'circle');near(p.frame.width,50);near(p.frame.inset,2);near(p.threadCm,46+46/Math.sqrt(2));assert.equal(p.completed,1);assert.equal(p.path.join(','),'0,100,50');
});

test('rectangular projects restore exact dimensions, progress and computed length',()=>{
 const frame={shape:'rectangle',width:40.64,height:50.8,inset:1.905};
 const p=validateProject({version:2,n:200,alpha:.105,frame,path:[0,100],completed:1});
 near(p.frame.width,frame.width);near(p.frame.height,frame.height);near(p.frame.inset,frame.inset);near(p.threadCm,frame.height-2*frame.inset);assert.equal(p.completed,1);
 assert.throws(()=>validateProject({version:2,n:200,alpha:.105,frame:{...frame,inset:30},path:[0,100]}));
});
