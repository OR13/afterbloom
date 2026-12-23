'use strict';
const $=id=>document.getElementById(id),map=$('map'),sky=$('sky'),pen=map.getContext('2d'),sea=sky.getContext('2d');
const names=['Scrap','Water','Algae','Moss','Solar','Reef','Garden','Prism'],cost=[0,2,2,3,4,4,4,6],key='afterbloom-1';
let W,H,Z,X,Y,u,hover=-1,chosen=0,sfx=false,audio,timer,particles=[],world;
const rand=()=>{world.seed=(Math.imul(world.seed,1664525)+1013904223)>>>0;return world.seed/4294967296};
function fresh(){
 world={seed:crypto.getRandomValues(new Uint32Array(1))[0],cells:[],scrap:16,xp:0,turn:0,finds:[],combos:[],hand:[],auto:false,hue:false,done:false};
 for(let r=-3;r<=3;r++)for(let q=-3;q<=3;q++)if(Math.abs(q+r)<=3){
 let t=({'0,0':1,'-1,-1':3,'1,1':1,'-2,2':2,'2,-2':3})[q+','+r]||0;
 world.cells.push({q,r,t,s:style(),life:t?1:0})}
 deal();save()
}
function style(){return Math.floor(rand()*8)+(rand()-.5)*.46}
function save(){try{localStorage.setItem(key,JSON.stringify(world))}catch{$('note').textContent='Storage unavailable'}}
function neighbors(c){return world.cells.filter(b=>{let q=c.q-b.q,r=c.r-b.r;return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))===1})}
const rare=['Solar cell','Seed vault','Catalyst','Datacore'],benefit=['Fourth render and dusk palette','Garden and reef renders','Double recycling','Prism renders and optional autopilot'];
function deal(shuffle=false){
 let pool=[1,2,3,4,...(world.finds.includes(1)?[5,6]:[]),...(world.finds.includes(3)?[7]:[])];
 let first=world.turn===0&&!shuffle;
 let types=first?[2,4,1]:pool.map(t=>[t,rand()]).sort((a,b)=>a[1]-b[1]).slice(0,world.finds.includes(0)?4:3).map(a=>a[0]);
 if(world.turn===1&&!shuffle&&!types.includes(4))types[0]=4;
 let n=world.finds.length,glint=n<4&&world.turn>=[0,3,7,12][n]?first?0:Math.floor(rand()*types.length):-1;
 world.hand=types.map((t,i)=>({t,s:style(),rare:i===glint?n:-1}));chosen=0
}
const living=()=>world.cells.filter(c=>c.t).length,mind=()=>Math.min(5,1+Math.floor(world.xp/15)),rate=()=>mind()*(world.finds.includes(2)?2:1);
function sound(n=0){
 if(!sfx)return;
 audio??=new AudioContext();audio.resume();
 for(let j=0;j<3;j++){let a=audio.createOscillator(),b=audio.createGain(),t=audio.currentTime+j*.083;
 a.frequency.value=220*Math.pow(2,(n+[0,7,12][j])/12);a.type='sine';b.gain.setValueAtTime(.075,t);b.gain.exponentialRampToValueAtTime(.0001,t+.8);a.connect(b).connect(audio.destination);a.start(t);a.stop(t+.85)}
}
function say(s){clearTimeout(timer);$('msg').textContent=s;$('msg').hidden=false;timer=setTimeout(()=>$('msg').hidden=true,3600)}
function icon(c,i){
 c.width=c.height=16;let p=c.getContext('2d'),b=(x,y,w,h,k)=>{p.fillStyle=k;p.fillRect(x,y,w,h)};
 if(i===0){b(7,6,2,7,'#65cf86');b(2,4,4,4,'#65cf86');b(4,6,4,3,'#45ad7b');b(2,4,4,1,'#caff91');b(9,3,4,5,'#70e690');b(11,2,4,4,'#b4ff95');b(9,7,2,2,'#4fb77c');b(4,12,8,2,'#f5bf82');b(2,14,12,1,'#99677c')}
 if(i===1){b(2,6,12,7,'#bb5d47');b(4,4,8,9,'#e69b5c');b(6,6,4,4,'#6b4162');b(4,4,8,2,'#ffdd89');b(7,1,2,3,'#ffd678');b(7,12,2,3,'#e18c46')}
 if(i===2){b(3,3,10,10,'#966ae9');b(5,5,6,6,'#4c408a');for(let j of [5,9]){b(1,j,14,2,'#ce98ff');b(j,1,2,14,'#ce98ff')}b(6,6,4,4,'#8355e0');b(7,7,2,2,'#fff')}
}
function hud(){
 let n=living(),l=mind();
 $('metrics').innerHTML=['Healed','Recycled alloy','Intelligence'].map((s,i)=>'<span title="'+s+'"><canvas></canvas>'+[Math.round(n/37*100)+'%',world.scrap,'×'+l][i]+'</span>').join('');
 document.querySelectorAll('#metrics canvas').forEach(icon);
 let task=!world.combos.includes(5)?['Grow a reef','Place Algae beside Water.'] :!world.combos.includes(6)?['Solar garden','Place Solar beside Moss.']:n<37?['Heal the sea','Restore '+(37-n)+' more hexes. Neighbors help.']:l<5?['Grow your mind','Create more combos to reach ×5.']:['Afterbloom','Your ocean is alive. Keep designing.'];
 $('objective').textContent=task[0];$('help').textContent=task[1];$('progress').style.width=(l===5?100:world.xp%15/15*100)+'%';$('level').textContent=['','Instinct','Learning','Insight','Symbiosis','Superintelligence'][l]+' · '+(l===5?'MAX':world.xp%15+'/15');
 $('note').textContent=world.auto?'Autopilot on':'Turn '+(world.turn+1)+'  ·  '+(gpu?'GPU':'CPU');
}
function cards(){
 hud();let deck=$('choices');deck.replaceChildren();
 world.hand.forEach((a,i)=>{
 let b=document.createElement('button');b.innerHTML='<canvas width="74" height="82"></canvas><b>'+names[a.t]+'</b><em>◆ '+cost[a.t]+' alloy</em>'+(a.rare>=0?'<i>✦</i>':'');
 b.querySelector('canvas').getContext('2d').drawImage(tile(a.t,a.s),5,0);
 b.className=chosen===i?'selected':'';b.setAttribute('aria-pressed',i===chosen);b.onclick=()=>{chosen=i;cards();sound(i)};deck.append(b)});
 let b=document.createElement('button');b.id='reroll';b.title='Render new choices for 1 alloy';b.innerHTML='⟳<em>◆ 1</em>';b.onclick=()=>{if(world.scrap<1)return say('Recycling more alloy…');world.scrap--;deal(true);cards();save();sound(2)};deck.append(b);
 $('label').textContent='Pick a render · Place on a hex';
 document.querySelectorAll('#map,#choices').forEach(el=>el.style.filter=world.hue?'hue-rotate(36deg)':'none')
}
function pos(c){return [X+(c.q+c.r/2)*65*Z,Y+c.r*33*Z]}
function burst(c){for(let i=0;i<22;i++)particles.push({c,t:performance.now(),x:Math.random()-.5,y:Math.random()})}
function pair(t,b){return t===1&&b===2||t===2&&b===1?5:t===3&&b===4||t===4&&b===3?6:0}
function place(c){
 let a=world.hand[chosen];if(!c||!a)return;
 if(world.scrap<cost[a.t])return say('Recycling alloy · +'+rate()+' every 4 seconds');
 let before=c.t,near=neighbors(c),combo=near.map(b=>pair(a.t,b.t)).find(Boolean);
 let news=[];world.scrap-=cost[a.t];world.turn++;world.xp+=before?1:2;
 Object.assign(c,{t:a.t,s:a.s,life:1});
 if(combo){
 c.t=combo;world.xp+=4;world.scrap+=3;
 if(!world.combos.includes(combo))world.combos.push(combo);
 news.push(names[combo]+' combo! +3 alloy');
 for(let b of near)if(!b.t)b.life+=.34
 }
 if(a.rare>=0&&!world.finds.includes(a.rare)){world.finds.push(a.rare);news.push(rare[a.rare]+' ✦ '+benefit[a.rare])}
 if(news.length)say(news.join(' · '));burst(c);deal();cards();sound(combo?9:4);save();finish()
}
function finish(){
 if(!world.done&&living()===37&&mind()===5&&world.combos.length===2){
 world.done=true;world.auto=false;save();dialog('Afterbloom','<p>The last oil slick opens into leaves. Your first little machine can now imagine a forest in a drop of water.</p><b>Superintelligence · 37 habitats restored</b><p>'+world.turn+' placements · '+world.finds.length+' rare finds. Keep composing this world for as long as you like.</p>');sound(12)}
}
function tick(){
 if($('modal').open)return;
 world.scrap=Math.min(999,world.scrap+rate());
 let spread=0;
 for(let c of world.cells)if(!c.t){
 let growth=neighbors(c).reduce((s,b)=>s+(b.t>=5?2:b.t?1:0),0);
 c.life+=growth*mind()*.009;
 if(c.life>=1){c.t=rand()>.5?2:3;c.s=style();world.xp++;burst(c);spread++}
 }
 if(spread)say('Life spread to '+spread+' more hex'+(spread===1?'':'es'));
 if(world.auto){let c=world.cells.find(c=>!c.t);if(c)place(c);else world.auto=false}
 hud();save();finish()
}
function dialog(title,body){
 let m=$('modal');m.innerHTML='<small>Afterbloom / '+(gpu?'WebGL':'CPU')+'</small><h2>'+title+'</h2>'+body+'<button class="go" id="back">Continue</button>';$('back').onclick=()=>m.close();if(!m.open)m.showModal()
}
$('book').onclick=()=>{
 dialog('Field guide','<p>Choose an image, then tap a hex to reclaim it or redesign it. Your world saves on this browser. The circular arrow redraws your choices for one alloy.</p><b>Habitat recipes</b><p>Algae + Water → Reef<br>Moss + Solar → Garden<br>Place either beside its partner. The new hex blooms, refunds 3 alloy and speeds healing nearby.</p><b>Intelligence ×'+mind()+'</b><p>Recycle +'+rate()+' alloy every four seconds. Earn 2 insight for fresh land, 1 for redesigns and 4 extra per combo. Every 15 insight boosts recovery. Grow both combos, heal 37 hexes and reach ×5.</p><b>Rare finds · '+world.finds.length+'/4</b><p>Choose a ✦ render and place it to unlock its find.</p>'+world.finds.map(i=>rare[i]+' — '+benefit[i]+'<br>').join('')+'<p>Local radial-basis image model · one world · no uploads</p>'+(world.finds.includes(0)?'<button id="palette">Swap palette</button>':'')+(world.finds.includes(3)?'<button id="auto">Autopilot '+(world.auto?'off':'on')+'</button>':'')+'<button id="new">New world</button>');
 for(let id of ['auto','palette'])if($(id))$(id).onclick=()=>{let k=id==='auto'?'auto':'hue';world[k]=!world[k];cards();save();$('modal').close()};
 $('new').onclick=()=>{dialog('Abandon this ocean?','<p>This permanently replaces this browser’s only saved world.</p><button id="reset">Replace world</button>');$('back').textContent='Cancel';$('reset').onclick=()=>{fresh();cards();$('modal').close()}}
};
$('sound').onclick=()=>{sfx=!sfx;$('sound').textContent=sfx?'♬':'♫';say(sfx?'Sound on':'Sound off');sound(4)};
function resize(){
 W=map.width=innerWidth;H=map.height=innerHeight;
 let top=$('hint').getBoundingClientRect().bottom||48;
 if(W>950&&H>740)top=90;
 let bottom=document.querySelector('footer').getBoundingClientRect().top-10;
 Z=Math.max(.54,Math.min((W-14)/456,(bottom-top)/277,2.65));
 X=W/2;Y=(bottom+top)/2+11*Z;pen.imageSmoothingEnabled=false;
 u=Math.max(1.4,Math.min(3,W/490));let w=sky.width=Math.ceil(W/u),h=sky.height=Math.ceil(H/u),y=Math.floor(h*.325);
 let seed=1403,R=()=>((seed=seed*16807%2147483647)/2147483647),p=sea;
 function rect(x,y,w,h,k){p.fillStyle=k;p.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h))}
 function grad(a,b,colors){let g=p.createLinearGradient(0,a,0,b);colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));rect(0,a,w,b-a,g)}
 grad(0,y,['#28244f','#674885','#d7788c','#ffc28f']);grad(y,h,['#a67290','#405488','#214777','#142d59','#0c1c3c','#08152d']);
 let sun=w*.805;
 for(let i=0;i<100;i++)rect(R()*w,R()*y*.62,1,1,'#ffebc9aa');
 for(let j=-19;j<=19;j++){let l=Math.sqrt(375-j*j);rect(sun-l,y-24+j,2*l,1,j>8&&j%4===0?'#ffb884':'#fff0b1')}
 for(let i=0;i<26;i++){
 let x=R()*w,b=y*(.41+R()*.49),a=8+R()*35;
 for(let j=0;j<a;j+=3){let l=Math.floor(R()*3+Math.sin(j/a*Math.PI)*a*.19);
 rect(x+j,b-l,5,l+1,'#945788');rect(x+j,b-l,5,1,'#ffac91');rect(x+j,b+1,6,1,'#e48292')}
 }
 for(let k=0;k<3;k++)for(let i=0;i<w;i+=2){
 let tall=(.6+.3*Math.sin(i*.042+k*4)+.14*Math.sin(i*.25)+R()*.14)*(k===0?23:k===1?16:10)*Math.min(1,Math.abs(i-sun)/60);
 rect(i,y-tall,2,tall+2,['#ab6583','#775682','#4c4976'][k])}
 for(let i=0;i<1050;i++){let x=R()*w,b=R()*(h-y);rect(x,y+b+2,R()*12+1,1,R()<.6?'#9eace825':'#0f1e472e')}
 for(let i=0;i<120;i++){let b=R()**2*h*.43;rect(sun+(R()-.5)*(22+b*.52)-4,y+b+2,R()*14+1,1,b<20?'#ffcf9b99':'#ff978545')}
 // Distant abandoned turbine stations
 for(let x of [w*.08,w*.136,w*.925]){
 let z=x===w*.08?1:.64;rect(x-11,y-1,26,3,'#30365c');rect(x-5,y-5,11,6,'#393558');rect(x-1,y-30*z,2,30*z,'#353558');
 for(let j=0;j<3;j++)for(let i=0;i<15*z;i++)rect(x+Math.cos(j*2.094+x)*i,y-30*z+Math.sin(j*2.094+x)*i,i<8?2:1,1,'#37335a');
 rect(x-1,y-30*z,2,2,'#ff9169');rect(x-4,y-4,2,1,'#ffc775')}
 for(let i=0;i<9;i++){
 let x=(.61+R()*.13)*w,b=y*(.5+R()*.34);
 rect(x,b,1,1,'#432f58');rect(x-2,b-1,2,1,'#432f58');rect(x+1,b-1,2,1,'#432f58')}
}
function outline(x,y,k,width){
 pen.beginPath();for(let [a,b] of [[0,-21],[32,-10],[32,10],[0,21],[-32,10],[-32,-10]])pen.lineTo(x+a*Z,y+b*Z);
 pen.closePath();pen.strokeStyle=k;pen.lineWidth=width;pen.stroke()
}
function frame(ms){
 let p=pen,t=ms*.001;p.clearRect(0,0,W,H);
 for(let i=1;i<105;i++){p.fillStyle='rgba(168,227,255,'+(.15+.14*Math.sin(t*1.7+i))+')';p.fillRect((i*2137%997)/997*W+Math.sin(t+i)*4,H*(.35+.62*(i*123%101)/101),u*(1+i%6),u)}
 p.fillStyle='#09153780';p.beginPath();p.ellipse(X,Y+34*Z,209*Z,105*Z,0,0,7);p.fill();
 let selected=world.hand[chosen];
 world.cells.forEach((c,i)=>{
 let [x,y]=pos(c),on=hover===i,b=on?-5:0;y+=b*Z;
 let match=neighbors(c).some(n=>pair(selected.t,n.t));
 p.drawImage(tile(c.t,c.s),Math.round(x-32*Z),Math.round(y-47*Z),Math.ceil(64*Z),Math.ceil(80*Z));
 if(match||on)outline(x,y,on?'#fff6ae':'rgba(138,255,207,'+(.65+Math.sin(t*3)*.25)+')',Math.max(1.6,Z*1.3));
 if(!c.t&&c.life>.03){p.fillStyle='#162135';p.fillRect(x-9*Z,y+9*Z,18*Z,2*Z);p.fillStyle='#86ef99';p.fillRect(x-9*Z,y+9*Z,18*Z*c.life,2*Z)}
 if(c.t&&Math.sin(i*245+t*2)>.6){p.fillStyle='#fff8b0';p.fillRect(x+10*Z,y-(15+Math.sin(i+t)*7)*Z,2*Z,2*Z)}
 });
 particles=particles.filter(a=>ms-a.t<1100);
 for(let a of particles){let f=(ms-a.t)/1100,[x,y]=pos(a.c);p.fillStyle=a.y>.5?'#fff6af':'#75ffdb';p.fillRect(x+a.x*f*99*Z,y-70*f*a.y*Z,3*Z*(1-f),3*Z*(1-f))}
 if(hover!==-1){
 let c=world.cells[hover],[x,y]=pos(c),combo=neighbors(c).map(n=>pair(selected.t,n.t)).find(Boolean);
 let text=names[c.t]+' → '+names[combo||selected.t]+(combo?' ✦':'');
 p.font='bold 13px system-ui';p.textAlign='center';let w=p.measureText(text).width+20;
 x=Math.max(w/2+3,Math.min(W-w/2-3,x));y-=45*Z;p.fillStyle='#0a162ef5';p.fillRect(x-w/2,y-20,w,27);p.fillStyle='#fff7cd';p.fillText(text,x,y-2)}
 requestAnimationFrame(frame)
}
function hit(e){return world.cells.findIndex(c=>{let [x,y]=pos(c),dx=Math.abs(x-e.clientX)/Z,dy=Math.abs(y-e.clientY)/Z;return dx<=32.5&&dy<=22-dx*.34})}
map.onpointermove=e=>{if(e.pointerType==='mouse'){hover=hit(e);map.style.cursor=hover<0?'default':'pointer'}};
map.onpointerleave=()=>hover=-1;map.onclick=e=>place(world.cells[hit(e)]);
onkeydown=e=>{if($('modal').open)return;if(+e.key>0&&world.hand[e.key-1]){chosen=e.key-1;cards()}if(e.key==='?')$('book').click()};
atlas.onload=()=>{
 decoder();icon($('brand'),0);try{world=JSON.parse(localStorage.getItem(key))}catch{}
 if(!world)fresh();cards();resize();onresize=resize;setInterval(tick,4000);requestAnimationFrame(frame)
};atlas.src=weights;
