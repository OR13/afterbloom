// Review evidence only: arrange exact game screenshots into one image so a
// model with a small multimodal input budget sees both orders and all views.
// No generative changes or retouching; optional owner reference is local only.
const {chromium}=require("playwright"),fs=require("fs"),path=require("path");
const [dir,out,order="forward",reference]=process.argv.slice(2);
if(!dir||!out||!["forward","reverse"].includes(order))throw Error("Usage: node tools/contact-sheet.cjs CAPTURES OUTPUT.jpg [forward|reverse] [REFERENCE.jpg]");
const names=order==="forward"?["baseline","candidate"]:["candidate","baseline"];
const images=names.map(n=>Object.fromEntries(["1200","390","detail"].map(k=>[k,"data:image/png;base64,"+fs.readFileSync(path.join(dir,n+"-"+k+".png")).toString("base64")])));
const ref=reference?"data:image/jpeg;base64,"+fs.readFileSync(reference).toString("base64"):null;
const height=1330+(ref?455:0);
(async()=>{const b=await chromium.launch({channel:"chrome"});try{
 const p=await b.newPage({viewport:{width:2000,height}});
 await p.setContent('<body style="margin:0;background:#101316"><canvas width="2000" height="'+height+'"></canvas>');
 await p.evaluate(async ({data,ref})=>{
   const c=document.querySelector("canvas"),g=c.getContext("2d");g.imageSmoothingEnabled=false;
   g.fillStyle="#121518";g.fillRect(0,0,c.width,c.height);
   const draw=async(src,x,y,w,h)=>{const im=new Image();im.src=src;await im.decode();g.drawImage(im,x,y,w,h)};
   if(ref){
     g.fillStyle="#ededed";g.font="bold 30px monospace";g.fillText("OWNER STYLE REFERENCE (not game)",20,38);
     const im=new Image();im.src=ref;await im.decode();let maxW=1200,maxH=395,scale=Math.min(maxW/im.width,maxH/im.height);
     g.drawImage(im,(2000-im.width*scale)/2,47,im.width*scale,im.height*scale);
     g.translate(0,455);
   }
   for(let i=0;i<2;i++){
     let x=i*1000+8, d=data[i], label=i?"B":"A";
     g.fillStyle="#ededed";g.font="bold 30px monospace";g.fillText(label+"  /  OVERVIEW",x+8,38);
     await draw(d["1200"],x,47,984,697);
     g.fillStyle="#ededed";g.font="bold 22px monospace";
     g.fillText(label+" / ZOOMED INSPECTION",x+5,773);g.fillText(label+" / PHONE",x+735,773);
     await draw(d.detail,x,784,718,509);
     await draw(d["390"],x+730,784,250,541);
   }
   g.fillStyle="#788997";g.fillRect(999,0,2,1330);
 },{data:images,ref});
 await p.locator("canvas").screenshot(/\.jpe?g$/i.test(out)?{path:out,type:"jpeg",quality:89}:{path:out,type:"png"});
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
