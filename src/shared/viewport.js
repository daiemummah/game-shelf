export const viewportStyles=`
body.shelfHome{height:100vh;height:100dvh;display:flex;flex-direction:column;box-sizing:border-box;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
body.shelfHome header{flex:none;height:46px}
body.shelfHome{height:var(--visible-height,100dvh)}
body.shelfHome main,body.shelfHome.playing main{margin:0 auto;flex:1;min-height:0;display:flex;flex-direction:column;padding:6px 0;gap:6px}
body.shelfHome main>h1{font-size:clamp(25px,4vh,42px);margin:0}
body.shelfHome .room{margin:0;padding:6px 10px;flex:none}
body.shelfHome.playing .room{gap:3px 10px;font-size:14px}
body.shelfHome.playing #overall,body.shelfHome.playing #visitScore{margin:0}
body.shelfHome.playing .room span{padding:2px 5px;margin:1px}
body.shelfHome.playing #switchGame{padding:4px 8px;min-height:32px}
body.shelfHome.playing #arena{flex:1;min-height:0;width:100%;height:0;box-sizing:border-box}
body.shelfHome .library{--cols:3;--rows:2;--gap:8px;display:grid;flex:1;min-height:0;gap:var(--gap);grid-auto-flow:column;grid-template-columns:none;grid-template-rows:repeat(var(--rows),minmax(0,1fr));grid-auto-columns:calc((100% - (var(--cols) - 1)*var(--gap))/var(--cols));overflow-x:auto;overflow-y:hidden;scrollbar-width:none;scroll-snap-type:x proximity}
body.shelfHome .library::-webkit-scrollbar{display:none}
body.shelfHome .library .card{min-height:0;scroll-snap-align:start;box-shadow:none}
body.shelfHome .library .cover{min-height:0;flex:1;height:auto;max-height:150px;padding:4px}
body.shelfHome .library .details{padding:8px 12px;flex:none}
body.shelfHome .library .details h2{font-size:clamp(19px,3vh,30px);margin:0}
body.shelfHome .library .details p{font-size:14px;margin:4px 0;line-height:1.25}
body.shelfHome .library .play{font-size:13px;padding:2px 8px}
body.shelfHome .library .details small{font-size:11px}
.shelfPages{display:flex;align-items:center;justify-content:center;gap:12px;font:600 14px system-ui}
.shelfPages button{min-height:32px;padding:4px 12px;border-radius:8px;border:1px solid #88a196;background:transparent;color:inherit;cursor:pointer}
.playing .shelfPages{display:none}
@media(max-width:700px){body.shelfHome header,body.shelfHome main{width:97%}body.shelfHome .library{--cols:2}body.shelfHome.playing .room{font-size:12px}}
@media(max-width:530px){body.shelfHome .library{--cols:1}body.shelfHome .library .card{display:grid;grid-template-columns:26% 1fr;align-items:center}body.shelfHome .library .cover{width:100%;height:100%;max-height:none}body.shelfHome header{height:42px}}
@media(max-height:480px){body.shelfHome header{height:36px}body.shelfHome header>button{min-height:28px;padding:2px 8px}body.shelfHome.playing .room{font-size:12px}body.shelfHome .room{padding:3px 8px}body.shelfHome .library .card{display:flex;flex-flow:row}body.shelfHome .library .cover{display:none}body.shelfHome .library .details{flex:1}body.shelfHome .library .details small{display:none}}
html.gameViewport{overflow:clip}html.gameViewport body{margin:0 auto;padding:3px 6px;box-sizing:border-box}html.gameViewport main{display:flow-root;transform:scale(var(--game-scale,1));transform-origin:top center;margin-top:0;margin-bottom:0;box-sizing:border-box}
html.gameViewport main h1{font-size:clamp(21px,4.6vh,36px);margin:2px 0}
html.gameViewport main p,html.gameViewport main h2{margin-block:.35em}
html.gameViewport main{padding-block:4px}
html.gameViewport #area{padding:6px 10px}
html.gameViewport .field{margin:5px auto;max-height:52vh}
html.gameViewport .ocean{max-width:min(100%,34vh);margin:4px auto}
html.gameViewport #grid,html.gameViewport #tiles,html.gameViewport .board-wrap{width:min(100%,64vh);margin:4px auto}
html.gameViewport .board-wrap #board{width:100%}
html.gameViewport #area .roll{font-size:34px}
@media(max-height:350px){html.gameViewport .shelfDialog{padding:8px 12px}html.gameViewport .shelfDialog h2{font-size:22px;margin:2px}html.gameViewport .shelfDialog p{margin:4px 0}html.gameViewport .shelfDialog button{min-height:30px;padding:3px 8px}}
`;
export const viewportScript=String.raw`
document.addEventListener('DOMContentLoaded',()=>{
 const main=document.querySelector('main');if(!main)return;
 const shelf=document.querySelector('.library');
 if(shelf){
  const viewport=window.visualViewport;
  function visibleHeight(){if(viewport&&viewport.scale===1)document.body.style.setProperty('--visible-height',viewport.height+'px');}
  viewport?.addEventListener('resize',visibleHeight);visibleHeight();
  const nav=document.createElement('nav');nav.className='shelfPages';nav.setAttribute('aria-label','Game shelf pages');
  const prev=document.createElement('button'),next=document.createElement('button'),count=document.createElement('span');
  prev.textContent='← Previous';next.textContent='Next →';nav.append(prev,count,next);shelf.after(nav);
  const cards=[...shelf.querySelectorAll('.card')];let size=1;
  function update(){
   if(!shelf.clientWidth)return;
   const rows=Math.max(1,Math.min(innerWidth<530?4:3,Math.floor(shelf.clientHeight/(innerWidth<530?112:173))));
   shelf.style.setProperty('--rows',rows);
   size=rows*Number(getComputedStyle(shelf).getPropertyValue('--cols'));
   const pages=Math.ceil(cards.length/size);
   const page=shelf.scrollLeft+shelf.clientWidth>=shelf.scrollWidth-2?pages:Math.min(pages,1+Math.round(shelf.scrollLeft/(shelf.clientWidth+8)));
   count.textContent='Page '+page+' of '+pages;prev.disabled=page<=1;next.disabled=page>=pages;
  }
  function step(direction){
   const index=Number(count.textContent.split(' ')[1])-1+direction,card=cards[Math.min(cards.length-1,index*size)];
   if(card)shelf.scrollLeft+=card.getBoundingClientRect().left-shelf.getBoundingClientRect().left;
   update();
  }
  prev.onclick=()=>step(-1);next.onclick=()=>step(1);
  new ResizeObserver(update).observe(shelf);shelf.addEventListener('scroll',update,{passive:true});update();return;
 }
 document.documentElement.classList.add('gameViewport');
 let scheduled=false;
 function fit(){
  scheduled=false;
  const top=main.getBoundingClientRect().top;
  const available=(window.visualViewport?.height||innerHeight)-top-4;
  const scale=Math.min(1,Math.max(1,available)/Math.max(1,main.offsetHeight,main.scrollHeight),innerWidth/Math.max(1,main.scrollWidth));
  main.style.setProperty('--game-scale',String(scale));
 }
 function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(fit);}}
 new ResizeObserver(schedule).observe(main);new ResizeObserver(schedule).observe(document.body);
 window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);
 document.fonts?.ready.then(schedule);schedule();
});`;
