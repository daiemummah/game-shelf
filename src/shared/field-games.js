export const fieldStyles = `
.field{display:block;width:100%;max-width:440px;margin:12px auto;touch-action:none;border-radius:12px}.field text{font:600 4px system-ui;pointer-events:none}.field [role=button]{cursor:pointer}.field [role=button]:focus{outline:2px solid #ffd35b}.tools{display:flex;flex-wrap:wrap;align-items:center;gap:5px}.tools [aria-pressed=true]{background:#225742;color:white}.lampRow{display:flex;align-items:center;flex-wrap:wrap;gap:3px;margin:.7em 0}.lampRow button{margin:0;padding:3px;width:clamp(28px,8%,43px);font-size:21px;color:#5e3406;background:#ffdb8b}.lampRow button:disabled{opacity:.6}.lampRow strong{width:2em}.choiceHint{font-weight:600}.fieldControls input{vertical-align:middle;max-width:38vw}.fieldControls label{display:inline-block;margin:.3em .6em .3em 0}
`;
export const fieldClient = String.raw`
const seatPaint=['#2866ae','#a74c18'];
let bridgeTile=1,wallMode='walk',pinTimer=0,lastShot='',shotAngle=0,shotPower=65;
function svgNode(tag,attrs,parent){
 const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);parent.append(e);return e;
}
function field(w,h,label,bg){
 const svg=svgNode('svg',{viewBox:'0 0 '+w+' '+h,class:'field',role:'group','aria-label':label},box);
 svgNode('rect',{width:w,height:h,fill:bg},svg);return svg;
}
function active(el,label,fn){
 el.setAttribute('role','button');el.setAttribute('aria-label',label);el.setAttribute('tabindex','0');
 el.onclick=fn;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}};
}
function textAt(svg,x,y,txt,color){const t=svgNode('text',{x,y,fill:color,'text-anchor':'middle'},svg);t.textContent=txt;}
function point(e,svg){const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;return pt.matrixTransform(svg.getScreenCTM().inverse());}
function pinGame(){
 clearTimeout(pinTimer);
 box.append(node('p','Round '+s.hand+' · Blue '+s.points[0]+' — '+s.points[1]+' Orange'));
 const svg=field(100,100,'Pinpoint field','#d2e9db'),dot=(pos,color,r)=>svgNode('circle',{cx:pos[0]/10,cy:pos[1]/10,r,fill:color,stroke:'white','stroke-width':.5},svg);
 if(s.reveal){
  s.reveal.pins.forEach((pos,p)=>{svgNode('line',{x1:s.spot[0]/10,y1:s.spot[1]/10,x2:pos[0]/10,y2:pos[1]/10,stroke:seatPaint[p],'stroke-width':.7},svg);dot(pos,seatPaint[p],1.8);});dot(s.spot,'#24251d',1);
  say(s.reveal.winner===null?'Equal distance.':names[s.reveal.winner]+' placed the closer pin.');
  box.append(node('p','Distance from target · '+s.reveal.errors.map((n,p)=>names[p]+' '+(n/10).toFixed(1)+'% of field width').join(' · ')));
  if(s.winner===null)button(s.ready?'Waiting for your friend':'Next target',()=>move('next'),box,'primary',s.ready);return;
 }
 if(s.locked){say('Pin placed. Waiting for your friend.');return;}
 const id='pin/'+room+'/'+s.round+'/'+s.hand;
 const end=Number(sessionStorage.getItem(id));
 if(!end){say('Study the dot for two seconds, then mark where you saw it.');
  button('Show target',()=>{if(document.hidden)return;requestAnimationFrame(()=>{if(!document.hidden){sessionStorage.setItem(id,String(Date.now()+2000));draw();}});},box,'primary');return;}
 if(Date.now()<end){say('Remember the target.');dot(s.spot,'#c04436',2);
  pinTimer=setTimeout(()=>{if(s&&!s.reveal)draw();},Math.max(1,end-Date.now()));return;}
 say('Tap the field to place your pin.');
 svg.onclick=e=>{const pos=point(e,svg);move('pin',[pos.x,pos.y].map(n=>Math.min(1000,Math.max(0,Math.round(n*10)))));};
}
function lanternGame(){
 turn();if(s.last)box.append(node('p',names[s.last.p]+' took '+s.last.n+' from row '+(s.last.row+1)+'.'));
 s.rows.forEach((n,row)=>{const line=node('div',undefined,'lampRow');box.append(line);line.append(node('strong',String(row+1)));
  if(!n)line.append(node('span','Empty'));
  for(let i=1;i<=n;i++){const b=button('✦',()=>move('take',[row,i]),line,'',s.turn!==s.p||s.winner!==null);
   b.title='Take '+i+' from row '+(row+1);b.setAttribute('aria-label',b.title);}
 });box.append(node('p','Tap the third light to take three from that row. Whoever takes the last light loses.'));
}
function tilePath(svg,x,y,v){
 const ends=[[5,0],[10,5],[5,10],[0,5]],pair=[[0,2],[1,3],[0,1],[1,2],[2,3],[3,0]][v];
 const [a,b]=pair.map(i=>[x+ends[i][0],y+ends[i][1]]);
 const d='M '+a.join(' ')+' Q '+(x+5)+' '+(y+5)+' '+b.join(' ');
 for(const [color,width] of [['#473c2e',2.9],['#eac283',1.8]])svgNode('path',{d,fill:'none',stroke:color,'stroke-width':width,'pointer-events':'none'},svg);
}
function bridgeGame(){
 turn();const tools=grid('tools');
 ['│','─','└','┌','┐','┘'].forEach((symbol,i)=>{const b=button(symbol,()=>{bridgeTile=i;draw();},tools);b.setAttribute('aria-label',['North–south','West–east','North–east','East–south','South–west','West–north'][i]);b.setAttribute('aria-pressed',String(bridgeTile===i));});
 const svg=field(64,64,'River and four colored docks','#b2dcd7');
 [[2,29,5,6,0],[57,29,5,6,0],[29,2,6,5,1],[29,57,6,5,1]].forEach(([x,y,width,height,p])=>svgNode('rect',{x,y,width,height,fill:seatPaint[p]},svg));
 s.tiles.forEach((v,i)=>{const x=7+(i%5)*10,y=7+Math.floor(i/5)*10;
 const rect=svgNode('rect',{x,y,width:10,height:10,fill:(i%2?'#76bcb9':'#83c9c5'),stroke:'#bbe2d3','stroke-width':.25},svg);
 if(v!==null)tilePath(svg,x,y,v);else if(s.turn===s.p&&s.winner===null)active(rect,'Place bridge '+(i+1),()=>move('place',[i,bridgeTile]));});
 box.append(node('p','Blue connects the side docks. Orange connects the top and bottom docks. Both players can use every tile.'));
}
function pawnGame(){
 turn();box.append(node('p','Walls remaining · Blue '+s.left[0]+' — '+s.left[1]+' Orange'));
 const controls=grid('tools');for(const [mode,label] of [['walk','Move pawn'],['h','Horizontal wall'],['v','Vertical wall']]){
 const b=button(label,()=>{wallMode=mode;draw();},controls,'',mode!=='walk'&&!s.left[s.p]);b.setAttribute('aria-pressed',String(wallMode===mode));}
 const svg=field(58,62,'Pawn race board','#e5dbbb');textAt(svg,29,4,'ORANGE GOAL','#833900');textAt(svg,29,60,'BLUE GOAL','#174a80');
 for(let i=0;i<25;i++){const x=4+i%5*10,y=6+Math.floor(i/5)*10,ok=s.turn===s.p&&s.winner===null&&wallMode==='walk'&&s.moves.includes(i);
 const r=svgNode('rect',{x:x+.4,y:y+.4,width:9.2,height:9.2,rx:.8,fill:ok?'#98c9a0':'#fcf4dc'},svg);
 if(ok)active(r,'Move to '+(i+1),()=>move('walk',i));const p=s.pawns.indexOf(i);if(p>=0)svgNode('circle',{cx:x+5,cy:y+5,r:3.4,fill:seatPaint[p],'pointer-events':'none'},svg);}
 const wall=(w,select)=>{const x=4+(w%4)*10,y=6+Math.floor(w%16/4)*10,h=w<16;
 const r=svgNode('rect',{x:h?x+1:x+9,y:h?y+9:y+1,width:h?18:2,height:h?2:18,rx:.6,fill:'#654433'},svg);
 if(select)active(r,'Place wall '+(w+1),()=>move('wall',w));};
 s.walls.forEach(w=>wall(w,false));
 if(wallMode!=='walk'&&s.turn===s.p&&s.winner===null){for(const w of s.slots.filter(n=>(n<16)===(wallMode==='h'))){
 const x=14+(w%4)*10,y=16+Math.floor(w%16/4)*10;const r=svgNode('rect',{x:x-3.7,y:y-3.7,width:7.4,height:7.4,rx:2,fill:'#afce9d'},svg);
 svgNode('line',{x1:x-(w<16?3:0),y1:y-(w>=16?3:0),x2:x+(w<16?3:0),y2:y+(w>=16?3:0),stroke:'#294931','stroke-width':1,'pointer-events':'none'},svg);active(r,'Place wall '+(w+1),()=>move('wall',w));}}
}
function golfGame(){
 turn();const course=s.course;box.append(node('h2','Hole '+(s.hole+1)+' · '+course.name),node('p','Strokes · Blue '+s.totals[0]+' — '+s.totals[1]+' Orange'));
 const svg=field(160,100,'Mini golf course','#7ab88b');svgNode('rect',{x:1,y:1,width:158,height:98,rx:2,stroke:'#395c45','stroke-width':2,fill:'none'},svg);
 course.rails.forEach(([x,y,r,b])=>svgNode('rect',{x,y,width:r-x,height:b-y,fill:'#644c37'},svg));
 svgNode('circle',{cx:course.cup[0],cy:course.cup[1],r:4.2,fill:'#213c2d'},svg);
 const balls=s.balls.map(([cx,cy],p)=>svgNode('circle',{cx,cy,r:p===s.turn?2.2:2.9,fill:seatPaint[p],stroke:'white','stroke-width':.6},svg));
 svg.append(balls[s.turn]);
 const stamp=[room,s.round,s.shots].join('/');
 if(s.last&&s.last.hole===s.hole&&stamp!==lastShot){lastShot=stamp;
 const ball=balls[s.last.p],path=s.last.track,start=performance.now();function frame(t){
 if(!svg.isConnected)return;const i=Math.min(path.length-1,Math.max(0,Math.floor((t-start)/12)));ball.setAttribute('cx',path[i][0]);ball.setAttribute('cy',path[i][1]);if(i<path.length-1)requestAnimationFrame(frame);}requestAnimationFrame(frame);}
 if(s.turn!==s.p||s.winner!==null)return;
 const origin=s.balls[s.p],line=svgNode('line',{x1:origin[0],y1:origin[1],stroke:'#fff5b2','stroke-width':1,'stroke-dasharray':'2 1','pointer-events':'none'},svg);
 const panel=grid('fieldControls');function range(label,min,max,value,change){const l=node('label',label+' '),i=node('input');i.type='range';i.min=min;i.max=max;i.value=value;i.oninput=()=>{change(Number(i.value));aim();};l.append(i);panel.append(l);return i;}
 const angle=range('Angle',-180,180,shotAngle,v=>shotAngle=v),power=range('Power',1,100,shotPower,v=>shotPower=v);
 function vector(){const a=shotAngle*Math.PI/180;return [Math.round(Math.cos(a)*shotPower),Math.round(Math.sin(a)*shotPower)];}
 function aim(){const [x,y]=vector();line.setAttribute('x2',origin[0]+x*.38);line.setAttribute('y2',origin[1]+y*.38);}
 function shoot(){move('putt',vector());}
 aim();button('Putt',shoot,panel,'primary');box.append(node('p','Drag toward your target and release to putt, or set angle and power below the green.'));
 let originPointer=null;
 function drag(e){const pt=point(e,svg),dx=pt.x-originPointer.x,dy=pt.y-originPointer.y;
 shotAngle=Math.round(Math.atan2(dy,dx)*180/Math.PI);shotPower=Math.max(1,Math.min(100,Math.round(Math.hypot(dx,dy)*2)));angle.value=shotAngle;power.value=shotPower;aim();}
 svg.onpointerdown=e=>{originPointer=point(e,svg);svg.setPointerCapture(e.pointerId);};
 svg.onpointermove=e=>{if(originPointer)drag(e);};svg.onpointercancel=()=>originPointer=null;
 svg.onpointerup=e=>{if(!originPointer)return;const pt=point(e,svg),len=Math.hypot(pt.x-originPointer.x,pt.y-originPointer.y);drag(e);originPointer=null;if(len>1)shoot();};
}
`;
