import { questionDeck, answerOptions } from "../games/math-sprint.js";
import { validHand, blueBeatsOrange } from "../games/rock-paper-scissors.js";
function newDuel(math) {
  const deck = math ? questionDeck() : [];
  return {
    deck,
    index: 0,
    attempt: 0,
    points: { blue: 0, orange: 0 },
    picks: {},
    last: null,
    ended: false,
    deadline: null,
  };
}
export async function duelAction(db, request) {
  const { room, key, action, round, index, attempt, value, elapsed, choice } =
    await request.json();
  const fail = (error) => Response.json({ error });
  if (typeof room !== "string" || !/^([hn])-[a-f0-9-]{36}$/.test(room))
    return fail("Open this game from your room.");
  const math = room.startsWith("n-");
  for (let retry = 0; retry < 6; retry++) {
    const row = await db
      .prepare("SELECT * FROM series WHERE id=?")
      .bind(room)
      .first();
    if (!row || !key || ![row.blue, row.orange].includes(key))
      return fail("Join your room first.");
    const seat = key === row.blue ? "blue" : "orange";
    let p = row.board ? JSON.parse(row.board) : newDuel(math);
    let changed = !row.board,
      advance = 0,
      winner = null;
    const question = math && !p.ended ? p.deck[p.index] : null;
    if(question && !question.options){question.options=answerOptions(question.answer,p.index);changed=true;}
    const expired=!math && !p.ended && p.deadline!=null && Date.now()>=p.deadline;
    if (action === "again" && p.ended && round === row.round) {
      p = newDuel(math);
      advance = 1;
      changed = true;
    } else if (
      (action === "pick" || expired) &&
      !p.ended &&
      (expired || (round === row.round && index === p.index && attempt === p.attempt && p.picks[seat] === undefined))
    ) {
      if (math) {
        if (
          !Number.isSafeInteger(elapsed) ||
          elapsed < 0 ||
          (!Number.isInteger(choice) || question.options[choice]?.value !== question.answer)
        )
          return fail("Try that calculation again.");
        p.picks[seat] = elapsed;
      } else if(expired){
        p.picks.blue ??= "Missed";p.picks.orange ??= "Missed";
      } else {
        if (value !== "Missed" && !validHand(value)) return fail("Choose a hand.");
        p.picks[seat] = value;
        p.deadline ??= Date.now()+18000;
      }
      changed = true;
      const { blue, orange } = p.picks;
      if (blue !== undefined && orange !== undefined) {
        const who =
          blue === orange
            ? null
            : (math ? blue < orange : orange==="Missed" || (blue!=="Missed" && blueBeatsOrange(blue, orange)))
              ? "blue"
              : "orange";
        p.last = { blue, orange, who, index: p.index };
        if (math) {
          if (who) {
            p.points[who]++;
            p.index++;
          }
          p.attempt++;
          p.ended = !!who && p.points[who] === 5;
        } else {
          if(who)p.points[who]++;
          p.index++;p.attempt++;
          p.ended=!!who && p.points[who]>=3;
          p.deadline=null;
        }
        if (p.ended) winner = who;
        p.picks = {};
      }
    }
    if (changed) {
      await db
        .prepare(
          "UPDATE series SET board=?,round=round+?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?",
        )
        .bind(
          JSON.stringify(p),
          advance,
          Number(winner === "blue"),
          Number(winner === "orange"),
          room,
          row.round,
          row.board,
        )
        .run();
      continue;
    }
    return Response.json({
      round: row.round,
      seat,
      math,
      index: p.index,
      attempt: p.attempt,
      points: p.points,
      locked: p.picks[seat] !== undefined,
      last: p.last,
      ended: p.ended,
      question: question?.label,
      options:question?.options.map(o=>o.label),
    });
  }
  return fail("Please try again.");
}

const client = String.raw`(function duelClient(){
  const el=id=>document.getElementById(id), room=location.hash.slice(1),key=localStorage.getItem('player');
  const cap=s=>s[0].toUpperCase()+s.slice(1);
  let state, token='', start=0, closing=0, choice=null, pending=null, writing=false, serial=0, alarm, frame, painted=false;
  const drawings={
    Rock:'<path d="M25 60 18 46q-5-9 2-13 5-3 10 4l3 4-6-15q-2-8 5-10 6-1 9 7-2-10 5-11 7-1 9 10 0-8 6-8 7 0 8 11 2-6 7-5 6 1 6 10l-1 16q-1 11-14 19l-2 8H35l-2-8z"/><path class="fold" d="m33 41 10 7q8 4 9-3l-7-11m-4-13 6 13m8-13 4 11m9-8 2 9"/>',
    Paper:'<path d="m28 58-14-17q-4-7 1-10 4-3 9 2l11 10-9-29q-2-7 4-9 5-2 8 6l8 23-5-27q-1-7 5-8 6 0 7 7l5 27-1-23q0-8 6-8 5 0 6 7l2 26 3-14q2-7 7-5 5 1 3 8l-5 28q-2 9-13 17l-2 7H37l-3-9z"/><path class="fold" d="M35 43q16 1 20 13"/>',
    Scissors:'<path d="M27 59 17 45q-4-7 2-10 4-2 10 6l7 4L19 13q-4-7 2-10 5-3 9 4l20 29-7-30q-1-7 5-8 6-1 8 7l9 34q-1-12 6-12 6 1 7 12 1-8 6-7 7 2 2 18l-3 8q-3 7-16 14l-1 6H38l-4-9z"/><path class="fold" d="m35 45 12 6q9 4 9-4l-7-8m15-1 4 9m9-10 2 7"/>'
  };
  function hand(name){
    if(!Object.hasOwn(drawings,name))return '—';
    return '<svg viewBox="0 -5 100 94" role="img" aria-label="'+name+'"><g fill="#f1bd89" stroke="#352e32" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">'+drawings[name]+'<path fill="currentColor" d="M33 71h36v12H33z"/></g></svg>';
  }
  const board=el('hands'), answers=el('answers');
  function post(action,extras={}) {
    if(!state||pending||state.locked)return;
    pending={round:state.round,index:state.index,attempt:state.attempt,action,...extras};
    sync();
  }
  function pickMath(i,event) {
    if(!painted||pending||state.locked||state.ended)return;
    const elapsed=window.shelfClock.elapsed(start,event);
    const numeric = expression => {
      const [x,op,y]=expression.split(' ');if(!op)return Number(x);
      return op==='+'?Number(x)+Number(y):op==='−'?x-y:op==='×'?x*y:x/y;
    };
    if(numeric(state.options[i])!==numeric(state.question)){
      answers.children[i].disabled=true;el('hint').textContent='Try another choice. Your timer is running.';return;
    }
    post('pick',{choice:i,elapsed});
  }
  function paintQuestion(id) {
    if(document.hidden || state.locked || state.ended)return;
    cancelAnimationFrame(frame);
    frame=window.shelfClock.paint(onset=>{
      if(token!==id||document.hidden)return;
      const saved=Number(sessionStorage.getItem(id));
      start=saved||onset;sessionStorage.setItem(id,String(start));
      el('question').textContent=state.question+' = ?'; answers.replaceChildren();
      state.options.forEach((opt,i)=>{
        const b=document.createElement('button');b.textContent=opt;
        b.onclick=e=>pickMath(i,e);answers.append(b);
      });
      painted=true;
    });
  }
  function showClash(last) {
    const stage=el('stage');
    stage.className='stage reveal';
    const blue=el('blueHand'),orange=el('orangeHand');
    blue.innerHTML=hand(last.blue);orange.innerHTML=hand(last.orange);
    blue.className=orange.className='gesture';
    if(last.who){
      const w=last.who==='blue'?blue:orange,l=last.who==='blue'?orange:blue;
      const winner=last[last.who];w.classList.add('strike');l.classList.add(winner==='Scissors'?'cut':winner==='Paper'?'covered':'crushed');
      if(winner==='Scissors' && last[last.who==='blue'?'orange':'blue']==='Paper'){l.classList.add('split');l.insertAdjacentHTML('beforeend',hand('Paper'));}
    }
  }
  function beginHands(id) {
    if(token!==id||state.locked||state.ended)return;
    el('stage').className='stage counting';el('blueHand').className=el('orangeHand').className='gesture';
    el('blueHand').innerHTML=el('orangeHand').innerHTML=hand('Rock');
    board.hidden=false;choice=null;painted=true;
    for(const b of board.children)b.setAttribute('aria-pressed','false');
    const saved=Number(sessionStorage.getItem(id));
    closing=saved||window.shelfClock.now()+3000;sessionStorage.setItem(id,String(closing));
    choice=sessionStorage.getItem(id+'/hand');
    function tick(){
      if(token!==id||state.locked||state.ended)return;
      const left=closing-window.shelfClock.now();
      el('count').textContent=String(Math.max(0,Math.ceil(left/1000)));
      if(left<=0){board.hidden=true;painted=false;post('pick',{value:choice||'Missed'});return;}
      alarm=setTimeout(tick,Math.min(100,left));
    }
    tick();
  }
  for(const b of board.children)b.querySelector('i').innerHTML=hand(b.value);
  for(const b of board.children)b.onclick=()=>{
    if(!painted||pending||window.shelfClock.now()>=closing)return;
    choice=b.value;sessionStorage.setItem(token+'/hand',choice);
    for(const opt of board.children)opt.setAttribute('aria-pressed',String(opt===b));
    el('hint').textContent=choice+' selected';
  };
  function render(d) {
    const next=[room,d.round,d.index,d.attempt].join('/'),fresh=token!==next;
    const endChange=d.ended && (!state?.ended||fresh);
    state=d;token=next;
    el('meta').textContent='Match '+d.round+' · You are '+cap(d.seat);
    document.body.dataset.seat=d.seat;
    el('points').textContent='Blue '+d.points.blue+' — '+d.points.orange+' Orange';
    el('again').hidden=!d.ended;
    el('stage').hidden=d.math;el('calc').hidden=!d.math||d.locked||d.ended;
    if(!d.ended)window.shelfResult?.(d.round,null);
    if(fresh||endChange){
      clearTimeout(alarm);cancelAnimationFrame(frame);painted=false;board.hidden=true;el('hint').textContent='';
      el('count').textContent='';answers.replaceChildren();el('question').textContent='';
      const last=d.last;
      el('result').textContent=last?'Blue '+last.blue+(d.math?' ms':'')+' · Orange '+last.orange+(d.math?' ms':'')+' · '+(last.who?cap(last.who)+' wins':'Tie'):'';
      if(!d.math && last)showClash(last);
      if(d.ended){
        const title=d.last.who?cap(d.last.who)+' wins the match!':'Draw!';
        el('msg').textContent=title;
        alarm=setTimeout(()=>{if(token===next){window.shelfResult?.(d.round,title,el('points').textContent+' · '+el('result').textContent);window.shelfCue?.('finish');}},d.math?80:1150);
      }else if(!d.locked){
        el('msg').textContent=d.math?'Question '+(d.index+1)+' of 9 · First to five':'First to three · Choose before zero or lose the throw';
        if(d.math)paintQuestion(next);else alarm=setTimeout(()=>beginHands(next),last?1450:0);
      }
    }
    if(d.locked&&!d.ended){board.hidden=true;el('msg').textContent='Locked in · Waiting for your friend';}
  }
  async function sync(){
    if(writing)return;
    const cmd=pending||{action:'read'},write=!!pending,id=++serial;
    if(write)writing=true;
    try{
      const r=await fetch('/duel-action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,key,...cmd})});
      const d=await r.json();if(id!==serial)return;
      if(write)pending=null;
      if(d.error){el('hint').textContent=d.error;if(state?.math&&Number.isInteger(cmd.choice))answers.children[cmd.choice]?.setAttribute('disabled','');return;}
      render(d);
    }catch{el('hint').textContent='Reconnecting…';}finally{if(write)writing=false;}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state?.math&&!painted&&!state.locked&&!state.ended)paintQuestion(token);});
  el('again').onclick=()=>{if(state?.ended){pending={action:'again',round:state.round};sync();}};
  async function poll(){if(!document.hidden || pending)await sync();setTimeout(poll,400);}
  if(key&&room)poll();else el('msg').textContent='Choose this game in your shared room.';
})();`;
export function duelPage(path) {
  const math = path === "/math-sprint",
    title = math ? "Math Sprint" : "Rock Paper Scissors";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>*{box-sizing:border-box}body{margin:0;color:#213931;background:#f7f4ea;font:17px/1.45 system-ui;--ink:#21538c}body[data-seat=orange]{--ink:#894014}main{max-width:620px;margin:auto;padding:22px 14px}h1{font:bold clamp(36px,6vw,56px)/1 Georgia;margin:.3em 0}#meta{font-weight:700;color:var(--ink)}section{padding:20px;border:1px solid #c9ccbc;background:#fffdf7;border-radius:16px}button,input{font:inherit;border-radius:10px;padding:12px}button{background:var(--ink);color:white;border:0;font-weight:700;cursor:pointer}#hands{display:flex;flex-wrap:wrap;gap:8px}#hands button{flex:1}#question{font:700 44px Georgia;display:block;margin:10px 0}input{width:8em;border:1px solid #8c998d}p:empty{display:none}#result{font-weight:600}.stage{display:flex;align-items:center;justify-content:space-around;background:linear-gradient(100deg,#dbeaff 49%,#ffe2c7 51%);padding:22px 6px;border-radius:16px;margin:14px 0;color:#193b35}.gesture{display:inline-block;font:clamp(48px,10vw,84px)/1.3 system-ui}.counting .gesture{animation:shake .52s ease-in-out infinite alternate}.stage strong{font:700 34px Georgia}.strike{animation:strike .7s ease both}.crushed{animation:crush .8s ease both}.covered{animation:cover .9s ease both}.cut{animation:cut .85s ease both}.split{position:relative;color:transparent}.gesture svg{display:block;width:clamp(66px,16vw,104px);overflow:visible}.fold{fill:none}.gesture{color:#416daf}#orangeHand{color:#c76c35}.split svg:first-child{clip-path:polygon(0 0,100% 0,0 100%)}.split svg+svg{position:absolute;inset:0;clip-path:polygon(100% 0,100% 100%,0 100%);animation:part .8s both}#hands i svg{display:block;width:48px;margin:0 auto;color:#86add9}.stage .gesture{position:relative}#hands i{font:32px system-ui;display:block}#hands [aria-pressed=true]{outline:3px solid #e6a625;outline-offset:2px}#answers{display:grid;grid-template-columns:1fr 1fr;gap:10px}#answers button{min-height:58px;font-variant-numeric:tabular-nums}@keyframes shake{to{transform:translateY(-10px) rotate(-12deg)}}@keyframes strike{45%{transform:scale(1.25) rotate(-12deg)}}@keyframes cut{80%,100%{transform:rotate(10deg)}}@keyframes part{to{transform:translate(12px,12px)}}@keyframes crush{to{transform:scale(1.12,.48)}}@keyframes cover{to{transform:scale(.68);opacity:.35}}</style><main><div id="meta"></div><h1>${title}</h1><p id="points"></p><section><p role="status" id="msg">Opening room…</p><p id="result"></p><div class="stage" id="stage" hidden aria-label="Blue hand versus Orange hand"><span class="gesture" id="blueHand">✊</span><strong id="count"></strong><span class="gesture" id="orangeHand">✊</span></div><div id="hands" hidden><button value="Rock"><i>✊</i>Rock</button><button value="Paper"><i>✋</i>Paper</button><button value="Scissors"><i>✌️</i>Scissors</button></div><section id="calc" hidden><h2 id="question"></h2><div id="answers"></div></section><p role="status" id="hint"></p><button id="again" hidden>Play again</button></section></main><script>${client}</script></html>`;
}
