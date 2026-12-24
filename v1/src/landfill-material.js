// Original texture for exhausted refuse. Layered fragment silhouette, shadow,
// torn edge, folded highlights and height field are deterministic and seamless.
// No photo, external asset, simulation load or separately rendered object.
export function landfillTextures(THREE){
 const N=512,canvas=document.createElement('canvas'),depth=document.createElement('canvas');canvas.width=canvas.height=depth.width=depth.height=N;
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),hctx=depth.getContext('2d',{willReadFrequently:true});
 let seed=0x57a49bcd;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const palette=[[112,111,100],[148,150,142],[177,177,163],[194,193,180],[113,132,137],[67,93,112],[85,114,134],[119,137,141],[129,111,87],[116,82,61],[75,67,51],[54,66,63],[156,158,145],[185,180,165],[97,101,94],[145,138,119]];
 const css=(rgb,s=1)=>`rgb(${rgb.map(v=>clamp(Math.round(v*s),0,255)).join(',')})`;
 function polygon(q,pts,x=0,y=0){q.beginPath();q.moveTo(pts[0][0]+x,pts[0][1]+y);for(let j=1;j<pts.length;j++)q.lineTo(pts[j][0]+x,pts[j][1]+y);q.closePath();}
 function eachCopy(x,y,span,cb){for(const i of (x<span?[0,N]:x>N-span?[0,-N]:[0]))for(const j of (y<span?[0,N]:y>N-span?[0,-N]:[0]))cb(x+i,y+j);}
 ctx.fillStyle='#54564c';ctx.fillRect(0,0,N,N);hctx.fillStyle='#3a3a3a';hctx.fillRect(0,0,N,N);
 // Damp dirt peeks through compressed fragments at irregular pockets.
 for(let k=0;k<360;k++){const x=rnd()*N,y=rnd()*N,r=2+Math.pow(rnd(),2)*29,g=35+Math.floor(rnd()*36);eachCopy(x,y,r,(u,v)=>{ctx.fillStyle=css([g+12,g+12,g+5]);ctx.beginPath();ctx.ellipse(u,v,r,r*(.43+rnd()*.57),rnd()*6.28,0,6.28);ctx.fill();});}
 // A mound comprises thousands of differently-sized fragments, rather than
 // tiles or homogeneous gravel. Shapes include folded paper, torn plastic,
 // painted metal, pale masonry shards, dark rubber and rust-stained straps.
 for(let k=0;k<2400;k++){
  const x=rnd()*N,y=rnd()*N,t=rnd(),rx=1.6+Math.pow(rnd(),2.5)*(k<550?24:13),ry=rx*(.28+rnd()*.72),a=rnd()*6.283,cos=Math.cos(a),sin=Math.sin(a),n=4+Math.floor(rnd()*5);
  const col=palette[Math.floor(rnd()*palette.length)],pts=Array.from({length:n},(_,j)=>{const p=j*6.283/n+(rnd()-.5)*.25,r=.56+rnd()*.46,u=Math.cos(p)*rx*r,v=Math.sin(p)*ry*r;return [cos*u-sin*v,sin*u+cos*v];});
  const middle=[(rnd()-.5)*rx*.28,(rnd()-.5)*ry*.24],lit=.88+rnd()*.40,height=90+Math.floor(rnd()*90+rx*2.4);
  eachCopy(x,y,rx+6,(u,v)=>{
    polygon(ctx,pts,u+1.2,v+1.8);ctx.fillStyle='rgba(27,29,26,.75)';ctx.fill();
    polygon(hctx,pts,u,v);hctx.fillStyle=`rgb(${height},${height},${height})`;hctx.fill();
    // Crumpled faces mostly share the same colour with localized folds,
    // so a chip reads as a broken object rather than a painted confetti spot.
    for(let j=0;j<n;j++){const q=[pts[j],pts[(j+1)%n],middle],shade=lit*(j%3===0?.70:j%3===1?1.04:.94);polygon(ctx,q,u,v);ctx.fillStyle=css(col,shade);ctx.fill();}
    if(rx>8){ctx.beginPath();ctx.moveTo(u+pts[0][0],v+pts[0][1]);ctx.lineTo(u+pts[1][0],v+pts[1][1]);ctx.strokeStyle=css(col,lit*1.16);ctx.lineWidth=.95;ctx.stroke();}
  });
 }
 // Snapped insulation/cable and darker tyre sections thread across heaps.
 for(let k=0;k<116;k++){const x=rnd()*N,y=rnd()*N,r=3+rnd()*14,a=rnd()*6.28,w=.8+rnd()*2.0;eachCopy(x,y,r*2+3,(u,v)=>{
   ctx.beginPath();ctx.moveTo(u-Math.cos(a)*r,v-Math.sin(a)*r);ctx.quadraticCurveTo(u+Math.sin(a)*r*.45,v-Math.cos(a)*r*.45,u+Math.cos(a)*r,v+Math.sin(a)*r);ctx.strokeStyle=k%6?'#414743':'#866a53';ctx.lineWidth=w;ctx.stroke();
   ctx.beginPath();ctx.moveTo(u-Math.cos(a)*r,v-Math.sin(a)*r-.6);ctx.quadraticCurveTo(u+Math.sin(a)*r*.45,v-Math.cos(a)*r*.45-.6,u+Math.cos(a)*r,v+Math.sin(a)*r-.6);ctx.strokeStyle=k%6?'#646b62':'#9d866c';ctx.lineWidth=.60;ctx.stroke();
 });}
 // Pixel-scale weathered surface variation, independent from macro moss.
 const data=ctx.getImageData(0,0,N,N),height=hctx.getImageData(0,0,N,N).data,norm=new Uint8Array(N*N*4);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const o=(j*N+i)*4,g=(rnd()-.5)*15;for(let k=0;k<3;k++)data.data[o+k]=clamp(data.data[o+k]+g,0,255);
   const h=(x,y)=>height[((y+N)%N*N+(x+N)%N)*4]/255,dx=(h(i+1,j)-h(i-1,j))*1.10,dy=(h(i,j+1)-h(i,j-1))*1.10,l=Math.hypot(dx,dy,1);
   norm[o]=Math.round((.5-.5*dx/l)*255);norm[o+1]=Math.round((.5-.5*dy/l)*255);norm[o+2]=Math.round((.5+.5/l)*255);norm[o+3]=255;
 }
 ctx.putImageData(data,0,0);
 const map=new THREE.CanvasTexture(canvas),normalMap=new THREE.DataTexture(norm,N,N);map.colorSpace=THREE.SRGBColorSpace;
 for(const texture of [map,normalMap]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;}
 return {map,normalMap};
}
