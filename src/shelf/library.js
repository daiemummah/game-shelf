import { games } from "./catalog.js";
function gameCard(game) {
  const art = game.icon ? '<span class="gameGlyph">'+game.icon+'</span>' : ["hands", "math"].includes(game.art)
    ? '<span style="font:700 clamp(34px,5vw,52px) Georgia;color:#fff6da;background:#365969;padding:10px 19px;border-radius:12px">' +
      (game.art === "hands" ? "✊ ✋ ✌" : "7 × 8") +
      "</span>"
    : game.art === "reaction"
      ? '<span aria-hidden="true" style="background:#24362f;border-radius:50px;padding:10px 17px;font:700 40px system-ui;color:#82ed9a;letter-spacing:4px">●●●</span>'
      : game.art === "memory"
        ? '<div class="pairart"><i>✿</i><i>✿</i></div>'
        : game.art === "clock"
          ? '<div class="dial"><i></i></div>'
          : game.art === "chess"
            ? '<div class="chessart"><i>♞</i></div>'
            : game.art === "grid"
              ? '<div class="tiles" aria-hidden="true"><i>O</i><i>X</i><i></i><i></i><i>O</i><i>X</i><i>X</i><i></i><i>O</i></div>'
              : '<div class="mini-four" aria-hidden="true">' +
                Array.from(
                  { length: 42 },
                  (_, i) =>
                    '<i class="' +
                    (i < 17 || (i < 30 && i % 3 === 0)
                      ? "hole"
                      : i % 4 === 0 || i % 4 === 1
                        ? "sky"
                        : "amber") +
                    '"></i>',
                ).join("") +
                "</div>";
  return (
    '<a class="card" href="' +
    game.url +
    '"><div class="cover ' +
    game.art +
    '" aria-hidden="true">' +
    art +
    '</div><div class="details"><small>' +
    game.players +
    "</small><h2>" +
    game.title +
    "</h2><p>" +
    game.description +
    '</p><span class="play">Play game <b aria-hidden="true">→</b></span></div></a>'
  );
}
export const hub = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Game Shelf</title>
<script>if (/^#(?:r-)?[0-9a-f-]{36}$/i.test(location.hash)) location.replace('/tic-tac-toe'+location.hash);</script>
<style>
.gameGlyph{display:grid;place-items:center;width:100px;height:100px;border:3px solid #f8d397;border-radius:22px;color:#ffdd98;background:#254641;font:64px Georgia;transform:rotate(-6deg)}#visitScore{margin-bottom:6px}#visitScore span{display:inline-block;border-radius:8px;padding:4px 10px;margin:3px;font-weight:700}#visitB{background:#dae9ff;color:#194b9a}#visitO{background:#ffe5ce;color:#8f3905}#overall{margin-bottom:6px}#overall span{display:inline-block;font-weight:700;padding:4px 10px;border-radius:8px;margin:3px}#scoreB{background:#dae9ff;color:#194b9a}#scoreO{background:#ffe5ce;color:#8f3905}.room{padding:20px;background:#e8efdf;border:1px solid #b6c8b3;border-radius:16px;margin-bottom:24px}.room p{margin:0 0 .6em;font-weight:600}.room button,.room input{font:inherit;padding:.5em .85em;border-radius:8px;border:1px solid #9aae9e}.room button{background:#173e36;color:white;cursor:pointer}.shareRow{display:flex;gap:.4em;flex-wrap:wrap}.room input{flex:1;min-width:10ch}.room label{font-size:.85em}.room #switchGame{margin-top:.8em}.library[hidden],iframe[hidden]{display:none}iframe{display:block;width:100%;height:850px;border:0;border-radius:16px;background:#f7f2e9}body.playing main{padding-top:20px}body.playing h1{display:none}body.playing .room{margin-bottom:10px}.mini-four{width:min(190px,100%);display:grid;grid-template-columns:repeat(7,1fr);gap:4px;padding:8px;background:#103a3b;border-radius:9px;transform:rotate(-6deg)}.mini-four i{aspect-ratio:1;background:#f6ecd5;border-radius:50%}.mini-four .sky{background:#79aafa}.mini-four .amber{background:#ffab68}*{box-sizing:border-box}body{margin:0;background:#faf7ee;color:#192c2b;font:17px/1.45 'Segoe UI',system-ui,sans-serif}header,main{width:min(1050px,90%);margin:auto}header{display:flex;align-items:center;gap:.6em;border-bottom:1px solid #bfc6b9;height:80px;font-weight:750}.brand{width:24px;height:24px;border-radius:6px;background:conic-gradient(#ecb557 25%,#226c60 0 50%,#e1784e 0 75%,#223a39 0)}main{padding:clamp(35px,7vw,85px) 0}h1,h2{font-family:Georgia,serif;letter-spacing:-.055em;line-height:1.04;margin:0}h1{font-size:clamp(3rem,8vw,6.4rem);margin-bottom:.45em}.library{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:22px}.card{display:flex;min-height:255px;align-items:stretch;border:1px solid #c6cabe;background:#fffdf6;border-radius:20px;overflow:hidden;color:inherit;text-decoration:none}.card:focus-visible{outline:4px solid #217568;outline-offset:5px}.cover{display:grid;place-items:center;flex:1.05;min-width:0;background-color:#184d46;background-image:radial-gradient(#427369 1px,transparent 1px);background-size:16px 16px;overflow:hidden;padding:32px}.tiles{width:min(210px,100%);aspect-ratio:1;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);gap:5px;transform:rotate(-10deg);transition:transform .22s}.tiles i{background:#fcf2d8;border-radius:10%;display:grid;place-items:center;font:bold clamp(18px,4vw,42px)/1 Georgia;color:#a94a25;box-shadow:0 3px 0 #a4b6a2}.tiles i:nth-child(4n+1){color:#156052;background:#ffcf79}.card:hover .tiles{transform:rotate(-6deg)}.details{flex:1;align-self:center;padding:clamp(20px,4vw,48px)}small{font-weight:650;color:#4f685e}h2{font-size:clamp(2rem,4.5vw,3.8rem);margin:.15em 0}.details p{max-width:32ch;margin:.7em 0 1.4em}.play{display:inline-flex;gap:20px;align-items:center;border-radius:99px;background:#173e36;color:white;padding:.55em 1.1em;font-weight:650}@media(max-width:590px){header{height:60px}.card{display:block}.cover{height:200px}.tiles{width:145px}.details{padding:24px}}@media(prefers-reduced-motion:reduce){.tiles{transition:none}}
</style></head><body><header><span class="brand" aria-hidden="true"></span>Game Shelf</header><main><h1>Game library</h1><section class="room" aria-label="Shared room"><div id="overall" hidden aria-label="Room scoreboard"><strong>Room score</strong> <span id="scoreB"></span> <span id="scoreO"></span></div><div id="visitScore" hidden aria-label="Current game score"><strong id="visitTitle"></strong> <span id="visitB"></span> <span id="visitO"></span></div><p id="roomStatus" role="status">Create a room and invite a friend to play together.</p><button id="enter">Create room</button><div id="sharing" hidden><details id="shareDisclosure" open><summary>Room invitation</summary><div class="shareRow"><input id="roomLink" aria-label="Room invitation" readonly><button id="copy">Copy link</button></div></details></div><div id="proposal" hidden role="status"><strong id="proposalText"></strong> <button id="accept">Agree</button> <button id="decline">Decline</button></div><button id="switchGame" hidden>← Choose another game</button></section><div class="library">${games.map(gameCard).join("")}</div><iframe id="arena" title="Shared game" hidden></iframe><script>
const el=id=>document.getElementById(id), library=document.querySelector('.library'), arena=el('arena');
let id=location.hash.startsWith('#s-') ? location.hash.slice(3) : '', key=localStorage.getItem('player');
if(!key){key=crypto.randomUUID();localStorage.setItem('player',key);}
let state=null, busy=false, loaded='', desired='';
async function api(action,game='') {
  const response=await fetch('/shelf-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,key,action,game,revision:state?.revision,ticket:state?.offer?.ticket})});
  const data=await response.json();if(data.error) throw Error(data.error);return data;
}
function show(data){
  if(state && (data.revision<state.revision || (data.revision===state.revision && (state.ready&&!data.ready || data.blueWins<state.blueWins || data.orangeWins<state.orangeWins)))) return;
  el('overall').hidden=false;el('scoreB').textContent='Blue'+(data.blue?' (you)':'')+' · '+data.blueWins;el('scoreO').textContent='Orange'+(!data.blue?' (you)':'')+' · '+data.orangeWins;
  el('visitScore').hidden=!data.game||data.home;
  if(data.game){el('visitTitle').textContent=(library.querySelector('[href="'+data.game+'"] h2')?.textContent||'Game')+' wins';el('visitB').textContent='Blue · '+data.gameBlue;el('visitO').textContent='Orange · '+data.gameOrange;}
  document.documentElement.dataset.roomReady=String(data.ready);
  const viewing=data.home?'':data.game;const changedVisit=state?.match!==data.match;
  const newProposal=data.offer && data.offer.ticket!==state?.offer?.ticket;
  el('proposal').hidden=!data.offer;
  if(data.offer){
    const invited=data.offer.kind.startsWith('invite:')&&library.querySelector('a[href="'+data.offer.kind.slice(7)+'"] h2')?.textContent;
    const label=invited?'play '+invited:{leave:'end the unfinished match',replay:'start a rematch',reset:'reset both scorecards'}[data.offer.kind];
    el('proposalText').textContent=data.offer.mine?'Waiting for your friend to '+label+'.':'Your friend wants to '+label+'.';
    el('accept').hidden=el('decline').hidden=data.offer.mine;
    if(newProposal)el('proposal').scrollIntoView({block:'nearest'});
  }
  state=data;history.replaceState(null,'','/#s-'+id);sessionStorage.setItem('shelf:'+id,'joined');
  el('enter').hidden=true;el('sharing').hidden=false;el('roomLink').value=location.href;
  el('roomStatus').textContent=desired && !data.ready?'Share the invitation. Your selected game invitation will be sent when both players join.':!data.ready?'Waiting for your friend. Share this room invitation.':viewing?(data.closed?'Match ended by agreement. You can review this screen or return to the shelf.':'You’re playing together.'):'Both players have joined. Pick a game to invite your friend.';
  arena.inert=!!data.closed;library.hidden=!!viewing;el('switchGame').hidden=!viewing;arena.hidden=!viewing;document.body.classList.toggle('playing',!!viewing);
  if(changedVisit || loaded!==viewing){el('shareDisclosure').open=!viewing;if(data.game && !library.querySelector('[href="'+data.game+'"]')){location.reload();return;}loaded=viewing;if(loaded){arena.title=library.querySelector('[href="'+loaded+'"]').querySelector('h2').textContent;arena.src=loaded+'?shelf=1#'+data.match;}else arena.removeAttribute('src');}
}
async function act(action,game=''){
  if(busy)return;busy=true;
  try {
    if(action==='create' && !id)id=crypto.randomUUID();
    const previous=state;
    show(await api(action,game));
    // Browsing independently can advance the room revision while a player picks a card.
    if(action==='select' && previous?.revision!==state.revision && previous?.match===state.match && !state.offer && (state.home||!state.game))show(await api(action,game));
  }
  catch(e){el('roomStatus').textContent=e.message;}finally{busy=false;}
}
el('enter').textContent=id?'Join room':'Create room';el('enter').onclick=()=>act(location.hash.startsWith('#s-')?'join':'create');
el('copy').onclick=async()=>{el('roomLink').select();try{await navigator.clipboard.writeText(el('roomLink').value);el('copy').textContent='Copied';setTimeout(()=>el('copy').textContent='Copy link',1500);}catch{el('roomStatus').textContent='Copy the selected invitation and send it to your friend.';}};
el('switchGame').onclick=()=>act('leave');
el('accept').onclick=()=>act('accept');
el('decline').onclick=()=>act('decline');
window.requestShelfAction=kind=>{if(state?.ready && ['leave','replay','reset'].includes(kind))act(kind);};
window.addEventListener('message',event=>{
  if(event.origin===location.origin && event.source===arena.contentWindow && event.data?.match===state?.match)window.requestShelfAction(event.data.request);
});
library.onclick=async e=>{const card=e.target.closest('a.card');if(!card)return;e.preventDefault();const choice=card.getAttribute('href');if(!state)await act(location.hash.startsWith('#s-')?'join':'create');if(state?.ready)await act('select',choice);else if(state){desired=choice;el('roomStatus').textContent='Share your invitation. Your match invitation will be sent when your friend joins.';}};
async function poll(){if(state && !busy && !document.hidden){try{show(await api('read'));if(desired && state.ready){const choice=desired;desired='';if(!state.game)await act('select',choice);}}catch{el('roomStatus').textContent='Reconnecting to the room…';}}setTimeout(poll,state?.game?1600:1000);}
if(id && sessionStorage.getItem('shelf:'+id))act('join');poll();
</script></main></body></html>`;
