import {angleClient} from "./angle-view.js";
import {fieldStyles,fieldClient} from "./field-games.js";
import { games } from "../shelf/catalog.js";
const styles = `${fieldStyles}
*{box-sizing:border-box}body{margin:0;background:#f9f5eb;color:#233e36;font:16px/1.5 system-ui,sans-serif}main{width:min(100%,630px);margin:auto;padding:18px}h1{margin:4px 0;font:700 clamp(32px,7vw,52px)/1.12 Georgia}h2{font:700 21px Georgia}#meta{font-weight:bold}#message{font-weight:650;min-height:1.5em}#area{padding:15px;border-radius:16px;background:#fffdf7;border:1px solid #9ab4a5}button{font:inherit;color:inherit;cursor:pointer;border:1px solid #8ba498;border-radius:10px;background:transparent;min-height:40px;padding:7px 12px;margin:3px}button:disabled{cursor:default}.primary{background:#205747;color:white}.ocean,.dots,.pads{display:grid;gap:3px;max-width:360px;margin:12px auto}.ocean{grid-template-columns:repeat(6,1fr)}.ocean button,.pads button{margin:0;padding:0;aspect-ratio:1;min-height:0}.ocean button{background:#dfedf0;color:#183e4d;border-radius:5px}.ocean .ship{background:#657f94;color:white}.ocean .hit{background:#a94028;color:white}.ocean .miss{background:#bad1d6}.dots{grid-template-columns:12px 1fr 12px 1fr 12px 1fr 12px;grid-template-rows:12px 1fr 12px 1fr 12px 1fr 12px;aspect-ratio:1;gap:0;padding:6px}.dot{border-radius:50%;background:currentColor}.edge{position:relative;margin:0;padding:0;min-height:0;border:0;border-radius:4px;background:#9bada54d}.edge:after{content:'';position:absolute;inset:-6px}.box{display:grid;place-items:center;margin:5px;border-radius:5px}.blue{background:#275c9d!important;color:white}.orange{background:#a34d18!important;color:white}.pads{grid-template-columns:1fr 1fr;max-width:270px}.pads button{background:#53676b;color:white;font-size:30px}.pads button.lit{background:#ffd063;color:#202b29;outline:4px solid #b77521;transform:scale(.94)}.symbols{font-size:24px}.bid{display:flex;align-items:center;gap:8px;margin:8px 0}.bid strong{min-width:8em}.roll{font:700 48px Georgia}.history{padding-left:1.5em}html[data-theme=dark] #area{background:#243a32;color:#f5f5e9}button:focus-visible{outline:3px solid #db9939}
`;
const client = String.raw`
const box=document.querySelector('#area'),msg=document.querySelector('#message'),meta=document.querySelector('#meta');
const key=localStorage.getItem('player'),room=location.hash.slice(1),kind=room[0],names=['Blue','Orange'],symbols=['●','▲','◆','★','☀','☂'];
let s,last='',busy=false,draft=[],ships=[],vertical=false,bids=[0,0,0],anim=0,phase='watch',previousRound;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
function button(label,fn,parent=box,cls='',disabled=false){const b=node('button',label,cls);b.type='button';b.onclick=fn;b.disabled=disabled;parent.append(b);return b;}
function grid(cls){const e=node('div',undefined,cls);box.append(e);return e;}
function reset(){draft=[];ships=[];vertical=false;bids=[0,0,0];phase='watch';anim++;}
let queued=null;function move(action,value){const cmd={action,value,round:s.round,sequence:s.sequenceNumber};if(busy){queued??=cmd;}else sync(cmd);}
const say=t=>{msg.textContent=t;};
const turn=()=>say(s.turn===s.p?'Your turn.':names[s.turn]+' is playing.');
function sea(label,used,shots,click){
 box.append(node('h2',label));const g=grid('ocean');
 for(let i=0;i<36;i++){const coord='ABCDEF'[i%6]+(1+Math.floor(i/6)),shot=shots.find(x=>x.cell===i),ship=used.includes(i);
 const b=button(shot?(shot.hit?'✹':'·'):ship?'▰':'',()=>click(i),g,shot?(shot.hit?'hit':'miss'):ship?'ship':'',!click||!!shot);
 b.setAttribute('aria-label',coord+(shot?(shot.hit?' hit':' miss'):ship?' ship':''));}
}
function fleet(){
 const used=(s.fleet||ships).flat();
 if(!s.fleet){
  say(ships.length===3?'Your fleet is ready.':'Place a ship of length '+[3,2,2][ships.length]+'.');
  button(vertical?'Direction ↓':'Direction →',()=>{vertical=!vertical;draw();});
  button('Undo ship',()=>{ships.pop();draw();},box,'',!ships.length);
  sea('Place your fleet',used,[],i=>{const n=[3,2,2][ships.length];if(!n)return;
   const cells=Array.from({length:n},(_,j)=>i+j*(vertical?6:1));
   if(cells.some(c=>c>35||used.includes(c)||(!vertical&&Math.floor(c/6)!==Math.floor(i/6))))return say('Choose clear water with enough space.');
   ships.push(cells);draw();});
  button('Lock fleet',()=>move('place',ships),box,'primary',ships.length!==3);return;
 }
 if(!s.ready)say('Fleet locked. Waiting for your friend.');else turn();
 sea('Target waters · '+s.sunk+' of 3 ships sunk',[],s.shots,s.ready&&s.turn===s.p&&s.winner===null?i=>move('fire',i):null);
 sea('Your fleet',used,s.incoming.map(cell=>({cell,hit:used.includes(cell)})),null);
}
function dots(){
 turn();box.append(node('p','Boxes · Blue '+s.boxes.filter(x=>x===0).length+' — '+s.boxes.filter(x=>x===1).length+' Orange'));
 const g=grid('dots');
 for(let r=0;r<7;r++)for(let c=0;c<7;c++){
  if(!(r%2)&&!(c%2)){g.append(node('span','','dot'));continue;}
  if(r%2&&c%2){const owner=s.boxes[(r>>1)*3+(c>>1)];g.append(node('span',owner===null?'':names[owner][0],'box '+(names[owner]||'').toLowerCase()));continue;}
  const i=r%2?12+(r>>1)*4+(c>>1):(r>>1)*3+(c>>1),owner=s.edges[i];
  button('',()=>move('line',i),g,'edge '+(names[owner]||'').toLowerCase(),owner!==null||s.turn!==s.p||s.winner!==null).setAttribute('aria-label',(r%2?'Vertical':'Horizontal')+' line '+(i+1));
 }
}
function code(){
 const secret=!s.code;
 say(secret?'Choose four symbols for your secret code. Repeats are allowed.':!s.ready?'Code locked. Waiting for your friend.':s.locked?'Guess locked. Waiting for your friend.':'Guess your friend’s four symbols.');
 if(s.code)box.append(node('p','Your code · '+s.code.map(n=>symbols[n]).join(' ')));
 if((secret||s.ready&&!s.locked)&&s.winner===null){
  box.append(node('p',Array.from({length:4},(_,i)=>symbols[draft[i]]||'＿').join(' '),'symbols'));
  symbols.forEach((v,i)=>button(v,()=>{draft.push(i);draw();},box,'symbols',draft.length===4));
  button('Undo',()=>{draft.pop();draw();},box,'',!draft.length);
  button(secret?'Lock code':'Submit guess',()=>move(secret?'code':'guess',draft),box,'primary',draft.length!==4);
 }
 const list=node('ol',undefined,'history');s.log.forEach(pair=>{const entry=pair[s.p];list.append(node('li',entry.guess.map(n=>symbols[n]).join(' ')+' · '+entry.exact+' exact, '+entry.near+' misplaced'));});box.append(list);
}
function dice(){
 turn();box.append(node('p','Banked · Blue '+s.totals[0]+' — '+s.totals[1]+' Orange'),node('p','Turns used · '+s.turns[0]+' / 5 Blue · '+s.turns[1]+' / 5 Orange'));
 if(s.last)box.append(node('p',names[s.last.p]+(s.last.bank!==undefined?' banked '+s.last.bank:' rolled '+s.last.value+(s.last.value===1?' and lost the turn total.':''))));
 box.append(node('p',String(s.pot),'roll'),node('p','Points at risk'));
 button('Roll die',()=>move('roll'),box,'primary',s.turn!==s.p||s.winner!==null);
 button('Bank points',()=>move('bank'),box,'',s.turn!==s.p||!s.pot||s.winner!==null);
}
function treasure(){
 const left=10-bids.reduce((a,b)=>a+b,0),islands=['Coral','Palm','Pearl'];
 if(s.bids){islands.forEach((n,i)=>box.append(node('p',n+' · Blue '+s.bids[0][i]+' — '+s.bids[1][i]+' Orange')));return;}
 if(s.locked){say('Coins locked. Waiting for your friend.');return;}
 say('Divide ten coins between three islands. '+left+' remaining.');
 islands.forEach((n,i)=>{const row=node('div',undefined,'bid');row.append(node('strong',n+' · '+bids[i]));
 button('−',()=>{bids[i]--;draw();},row,'',!bids[i]).setAttribute('aria-label','Remove coin from '+n);
 button('+',()=>{bids[i]++;draw();},row,'',!left).setAttribute('aria-label','Add coin to '+n);box.append(row);});
 button('Lock coins',()=>move('allocate',bids),box,'primary',!!left);
}
function relay(){
 if(s.winner!==null){box.append(node('p','Correct prefix · Blue '+s.last[0]+' — '+s.last[1]+' Orange'));return;}
 if(s.locked){say('Pattern locked. Waiting for your friend.');return;}
 const pads=grid('pads'),marks=['●','▲','◆','★'];
 marks.forEach((v,i)=>button(v,()=>{draft.push(i);if(draft.length===s.sequence.length){phase='sending';move('repeat',draft);}draw();},pads,'',phase!=='input'));
 if(phase==='watch'){
  say('Memorize '+s.sequence.length+' flashes in order.');
  button('Show pattern',async()=>{const run=++anim;phase='show';draw();const tiles=[...box.querySelectorAll('.pads button')];
   const wait=ms=>new Promise(r=>setTimeout(r,ms));await wait(350);
   for(const i of s.sequence){if(run!==anim)return;tiles[i].classList.add('lit');await wait(580);tiles[i].classList.remove('lit');await wait(210);}
   if(run===anim){phase='input';draw();}
  },box,'primary');
 }else say(phase==='show'?'Watch the tiles.':phase==='sending'?'Submitting…':'Repeat the pattern · '+draft.length+' of '+s.sequence.length);
 if(phase==='sending'&&!busy)button('Retry submission',()=>move('repeat',draft));
}
${fieldClient}
${angleClient}
function draw(){box.replaceChildren();({e:angleGame,f:pinGame,j:bridgeGame,q:pawnGame,l:lanternGame,a:golfGame,b:fleet,d:dots,u:code,g:dice,i:treasure,p:relay})[kind]();
 const title=s.winner===null?'':s.winner==='draw'?'Draw!':names[s.winner]+' wins!';
 if(title)say(title);meta.textContent='Match '+s.round+' · You are '+names[s.p];document.getElementById('again').hidden=!title;
 window.shelfResult?.(s.round,title||null,kind==='e'&&title?angleResult():kind==='p'&&title?'Correct tiles · Blue '+s.last[0]+' — '+s.last[1]+' Orange':'');}
async function sync(cmd={action:'read'}){
 if(busy)return;busy=true;
 try{const res=await fetch('/table-action',{method:'POST',body:JSON.stringify({key,room,...cmd})});const data=await res.json();
 if(data.error){say(data.error);return;}
 const signature=JSON.stringify(data);
 if(signature!==last){const stageChange=previousRound!==data.round||kind==='p'&&data.sequence.length!==s?.sequence?.length;
 if(stageChange)reset();else if(kind==='u'&&s?.sequenceNumber!==data.sequenceNumber)draft=[];
 previousRound=data.round;s=data;last=signature;draw();}
 }catch{say('Connection interrupted. Reconnecting…');}finally{busy=false;if(queued){const cmd=queued;queued=null;sync(cmd);}if(phase==='sending'&&s&&!s.locked&&s.winner===null)draw();}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='show'){anim++;phase='watch';draw();}});
async function poll(){if(!document.hidden)await sync();setTimeout(poll,750);}
if(key&&room)poll();else say('Choose this game from your shared room.');
`;
export function tablePage(path) {
  const g = games.find((x) => x.url === path);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${g.title}</title><style>${styles}</style><main><span id="meta"></span><h1>${g.title}</h1><p>${g.description}</p><p role="status" id="message"></p><section id="area"></section><button id="again" hidden>Play again</button></main><script>${client}</script></html>`;
}
