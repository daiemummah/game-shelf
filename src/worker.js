// The eight ways to get three squares in a row.
const winningLines = ["012", "345", "678", "036", "147", "258", "048", "246"];

function fourInARow(board) {
  for (let row = 0; row < 6; row++) for (let col = 0; col < 7; col++) {
    const start = row * 7 + col;
    if (board[start] === '-') continue;
    for (const [dy,dx] of [[0,1],[1,0],[1,1],[1,-1]]) {
      const y = row + 3*dy, x = col + 3*dx;
      if (y >= 6 || x < 0 || x >= 7) continue;
      const cells = [0,1,2,3].map(n => start + n*(7*dy + dx));
      if (cells.every(i => board[i] === board[start])) return cells;
    }
  }
  return [];
}
function landing(board,column) {
  if (!Number.isInteger(column) || column < 0 || column > 6) return -1;
  for (let i = 35 + column; i >= 0; i -= 7) if (board[i] === '-') return i;
  return -1;
}
function result(board) {
  if (board.length === 42) {
    const cells = fourInARow(board);
    return cells.length ? board[cells[0]] : board.includes('-') ? '' : 'draw';
  }
  for (const [a, b, c] of winningLines) {
    if (board[a] !== "-" && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return board.includes("-") ? "" : "draw";
}

function whoseTurn(board) {
  const moves = board.replaceAll("-", "").length;
  return moves % 2 === 0 ? "X" : "O";
}

const seriesSchema = "CREATE TABLE IF NOT EXISTS series (id TEXT PRIMARY KEY, blue TEXT, orange TEXT, board TEXT DEFAULT '---------', os TEXT, xs TEXT, offer TEXT, answer TEXT, round INTEGER DEFAULT 1, blueO INTEGER, blueWins INTEGER DEFAULT 0, orangeWins INTEGER DEFAULT 0, first TEXT DEFAULT 'O')";
let visitsInitialized;
async function shelfRequest(db,request) {
  await (visitsInitialized ||= db.prepare('CREATE TABLE IF NOT EXISTS shelf_visits (room TEXT NOT NULL, match TEXT NOT NULL, PRIMARY KEY(room,match))').run().catch(e=>{visitsInitialized=null;throw e}));
  const {action,id,key,game,revision} = await request.json();
  const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  if (!uuid.test(id) || !uuid.test(key)) return Response.json({error:'Invalid room link.'});
  if (action === 'create') {
    await db.prepare(seriesSchema).run();
    await db.prepare("CREATE TABLE IF NOT EXISTS shelf_rooms(id TEXT PRIMARY KEY, host TEXT NOT NULL, guest TEXT, seed TEXT NOT NULL, game TEXT DEFAULT '', revision INTEGER DEFAULT 0)").run();
    await db.prepare('INSERT OR IGNORE INTO shelf_rooms(id,host,seed) VALUES(?,?,?)').bind(id,key,crypto.randomUUID()).run();
  }
  const read = () => db.prepare('SELECT * FROM shelf_rooms WHERE id=?').bind(id).first();
  let room = await read();
  if (!room) return Response.json({error:'Room not found. Check the invitation link.'});
  if (action === 'join' && room.host !== key && !room.guest) {
    await db.prepare('UPDATE shelf_rooms SET guest=? WHERE id=? AND guest IS NULL AND host<>?').bind(key,id,key).run();room = await read();
  }
  if (key !== room.host && key !== room.guest) return Response.json({error:'Both places are taken.'});
  const chosen = games.find(g=>g.url===game);
  if(action==='select' && room.guest && (chosen || game==='') && revision===room.revision) {
    const match=chosen ? chosen.prefix+crypto.randomUUID() : '';
    const batch=[];
    if(chosen){
      batch.push(db.prepare('INSERT INTO series(id,blue,orange,board,blueO) SELECT ?,?,?,?,? FROM shelf_rooms WHERE id=? AND revision=?').bind(match,room.host,room.guest,'-'.repeat(chosen.cells),crypto.getRandomValues(new Uint8Array(1))[0]%2,id,revision));
      batch.push(db.prepare('INSERT INTO shelf_visits(room,match) SELECT ?,? FROM shelf_rooms WHERE id=? AND revision=?').bind(id,match,id,revision));
    }
    batch.push(db.prepare('UPDATE shelf_rooms SET game=?,revision=revision+1 WHERE id=? AND revision=?').bind(chosen?game+'|'+match:'',id,revision));
    await db.batch(batch);room = await read();
  }
  const [activePath,visitId]=room.game.split('|');
  const active=games.find(g=>g.url===activePath);
  const match=active ? visitId || active.prefix+room.seed : '';
  const totals=await db.prepare('SELECT COALESCE(SUM(blueWins),0) b, COALESCE(SUM(orangeWins),0) o, COALESCE(MAX(CASE WHEN id=? THEN blueWins END),0) gb, COALESCE(MAX(CASE WHEN id=? THEN orangeWins END),0) go FROM series WHERE id IN ('+games.map(()=>'?').join(',')+') OR id IN (SELECT match FROM shelf_visits WHERE room=?)').bind(match,match,...games.map(g=>g.prefix+room.seed),id).first();
  return Response.json({blue:room.host===key,blueWins:totals.b,orangeWins:totals.o,ready:!!room.guest, game:activePath, revision:room.revision, match,gameBlue:totals.gb,gameOrange:totals.go});
}

async function newRoomRequest(db, {action, room, key, cell, session, peer, sdp, round, expected}) {
  const fail = error => Response.json({error});
  const coin = () => crypto.getRandomValues(new Uint8Array(1))[0] % 2;
  const four = room.startsWith('c-'), empty = '-'.repeat(four ? 42 : 9);
  const schema = seriesSchema;
  const read = () => db.prepare('SELECT * FROM series WHERE id=?').bind(room).first();
  let row;
  try { row = await read(); } catch (err) {
    if (!String(err).includes('no such table')) throw err;
    await db.prepare(schema).run(); row = await read();
  }
  if (!row && action === 'create') {
    await db.prepare('INSERT INTO series(id,blue,os,blueO,board) VALUES(?,?,?,?,?)').bind(room,key,session,coin(),empty).run();
    row = await read();
  }
  if (!row) {
    if (four) return fail('Room not found. Ask for a fresh link.');
    // Import the saved board and seats when an older room is reopened.
    const modern = room.startsWith('r-');
    const saved = await db.prepare(modern ? 'SELECT * FROM matches WHERE id=?' : 'SELECT * FROM games WHERE id=?').bind(room).first();
    if (!saved) return fail('Room not found. Ask for a fresh link.');
    const win = result(saved.board);
    await db.prepare('INSERT OR IGNORE INTO series(id,blue,orange,board,os,xs,blueO,blueWins,orangeWins,first) VALUES(?,?,?,?,?,?,1,?,?,?)').bind(room,saved.o,saved.x,saved.board,saved.os || null,saved.xs || null,Number(win==='O'),Number(win==='X'),modern?'O':'X').run();
    row = await read();
  }
  if (action === 'join' && (!row.blue || !row.orange)) {
    await db.prepare('UPDATE series SET blue=COALESCE(blue,?), orange=COALESCE(orange,?) WHERE id=? AND blue IS NOT ? AND orange IS NOT ?').bind(key,key,room,key,key).run(); row = await read();
  }
  const blue = key === row.blue;
  if (!blue && key !== row.orange) return fail('Both seats are taken.');
  const own = blue ? 'os':'xs', other = blue ? 'xs':'os';
  if (action === 'join' && row[own] !== session) {
    await db.prepare('UPDATE series SET '+own+'=?, offer=NULL,answer=NULL WHERE id=?').bind(session,room).run(); row = await read();
  }
  if (action === 'signal' && typeof sdp === 'string' && sdp.length < 32000 && peer) {
    const field = blue ? 'offer':'answer';
    await db.prepare('UPDATE series SET '+field+'=? WHERE id=? AND '+own+'=? AND '+other+'=?').bind(sdp,room,session,peer).run(); return Response.json({ok:true});
  }
  const mark = () => blue === Boolean(row.blueO) ? 'O':'X';
  const turn = () => row.board.replaceAll('-','').length % 2 === 0 ? row.first : row.first === 'O' ? 'X':'O';
  if (action === 'again' && result(row.board) && round === row.round) {
    await db.prepare("UPDATE series SET board=?, round=round+1, blueO=?, first='O' WHERE id=? AND round=? AND board=?").bind(empty,coin(),room,round,row.board).run(); row = await read();
  }
  const target = four ? landing(row.board,cell) : cell;
  if (action === 'move' && (expected === undefined || expected === row.board) && (round ?? 1) === row.round && row.blue && row.orange && turn() === mark() && !result(row.board) && Number.isInteger(target) && row.board[target] === '-') {
    const next = row.board.slice(0,target)+mark()+row.board.slice(target+1);
    const won = result(next) === mark();
    await db.prepare('UPDATE series SET board=?, blueWins=blueWins+?, orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?').bind(next,Number(blue && won),Number(!blue && won),room,row.round,row.board).run(); row = await read();
  }
  return Response.json({winning:four ? fourInARow(row.board) : [],mark:mark(),board:row.board,ready:!!(row.blue && row.orange),turn:turn(),end:result(row.board),peer:row[other],signal:blue?row.answer:row.offer,blue,blueO:!!row.blueO,round:row.round,blueWins:row.blueWins,orangeWins:row.orangeWins});
}
// This part runs on Cloudflare and checks each move.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path=url.pathname.replace(/\/$/,'')||'/';
    if(path==='/' || games.some(g=>g.url===path)){
      const html=path==='/'?hub:path==='/math-sprint'||path==='/rock-paper-scissors'?duelPage(path):path==='/reaction-race'?reactionPage:path==='/chess'?chessPage:path==='/time-guess'?timerPage:path==='/tile-match'?memoryPage:gamePage(path==='/connect-four');
      return new Response(finishPage(html,path),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
    }
    if(url.pathname==='/duel-action' && request.method==='POST') return duelAction(env.DB,request);
    if(url.pathname==='/memory-action'&&request.method==='POST'){try{return await memoryAction(env.DB,request);}catch{return Response.json({error:'Could not open memory board.'});}}
    if(url.pathname==='/reaction-action'&&request.method==='POST'){try{return await timerAction(env.DB,request,true);}catch{return Response.json({error:'Could not reach this race.'});}}
    if(url.pathname==='/time-action'&&request.method==='POST'){try{return await timerAction(env.DB,request,false);}catch{return Response.json({error:'Could not reach the room.'});}}
    if(url.pathname==='/chess-action' && request.method==='POST'){try{return await chessAction(env.DB,request);}catch{return Response.json({error:'Connection interrupted. Please try again.'});}}
    if (url.pathname === '/shelf-room' && request.method === 'POST') {
      try { return await shelfRequest(env.DB,request); } catch { return Response.json({error:'Could not open the room. Check your link and try again.'}); }
    }
    if (url.pathname !== "/game" || request.method !== "POST") {
      return new Response("Page not found", { status: 404 });
    }

    const fail = message => Response.json({ error: message });
    try {
      const { action, room, key, cell, session, peer, sdp, round, expected } = await request.json();
      const validId = /^[0-9a-f-]{36}$/;
      if (typeof room === "string" && ((room.startsWith("r-") || room.startsWith("c-")) ? validId.test(room.slice(2)) : validId.test(room)) && validId.test(key) && validId.test(session)) {
        return await newRoomRequest(env.DB, {action, room, key, cell, session, peer, sdp, round, expected});
      }
      if (!validId.test(room) || !validId.test(key)) {
        return fail("Invalid link. Ask your friend to copy the full room link.");
      }

      const db = env.DB;
      if (action === "create") {
        await db.prepare(
          "CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, x TEXT, o TEXT, board TEXT)"
        ).run();
        await db.prepare(
          "INSERT INTO games VALUES (?, ?, NULL, '---------')"
        ).bind(room, key).run();
      }

      if (action === "join") {
        await db.prepare(
          "UPDATE games SET o=? WHERE id=? AND o IS NULL AND x<>?"
        ).bind(key, room, key).run();
      }

      const read = () => db.prepare(
        "SELECT * FROM games WHERE id=?"
      ).bind(room).first();

      let game = await read();
      if (!game) return fail("Room not found. Ask your friend for a fresh link.");

      const mark = game.x === key ? "X" : game.o === key ? "O" : "";
      if (!mark) return fail("Both seats in this room are taken.");

      if (action === "move" && game.o && !result(game.board) &&
          whoseTurn(game.board) === mark && Number.isInteger(cell) &&
          cell >= 0 && cell < 9 && game.board[cell] === "-") {
        const next = game.board.slice(0, cell) + mark + game.board.slice(cell + 1);
        await db.prepare(
          "UPDATE games SET board=? WHERE id=? AND board=?"
        ).bind(next, room, game.board).run();
        game = await read();
      }

      return Response.json({
        mark, board: game.board, ready: Boolean(game.o),
        turn: whoseTurn(game.board), end: result(game.board)
      });
    } catch {
      return fail("Could not reach the game database. Check the DB binding or try again later.");
    }
  }
};

// This part is the page that both players see.
function gamePage(four) { return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${four ? "Connect Four" : "Tic-tac-toe"}</title>
<style>
  body { background:#f7f2e9; color:#183331; font:18px system-ui;
         margin:8vh auto; width:min(90%,400px) }
  h1 { font:bold 3rem Georgia; margin-bottom:.4em }
  button,input { font:inherit; padding:.55em }
  button { cursor:pointer }
  #board { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin:1em 0 }
  #board button { aspect-ratio:1; font:bold 2.8rem Georgia; background:white;
                  color:#145e55; border:1px solid #75958d; border-radius:8px }
  #board button:disabled { cursor:default; opacity:1 }
  input { box-sizing:border-box; width:100% }
.board-wrap { position:relative; margin:1em 0 }
  .board-wrap #board { margin:0 }
  #strikes { position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
  #strikes line { stroke:var(--win-color,#c25028); stroke-width:5px; vector-effect:non-scaling-stroke; stroke-linecap:round; stroke-dasharray:1; animation:strike .5s ease-out both }
  @keyframes strike { from { stroke-dashoffset:1 } to { stroke-dashoffset:0 } }
  @media (prefers-reduced-motion:reduce) { #strikes line { animation:none } }
#scores { margin-top:1em } #scores div { display:flex; gap:.5em; margin-top:.45em } #scores span { flex:1; padding:.6em; border-radius:7px; font-weight:650; font-size:.9em } #blueScore { background:#deebff; color:#174e9d } #orangeScore { background:#ffeadb; color:#994012 }
  #board button[data-color="blue"] { color:#2059aa } #board button[data-color="orange"] { color:#aa440e }
body[data-turn=Blue]{--accent:#2355a1;--wash:#eaf2ff}body[data-turn=Orange]{--accent:#98410e;--wash:#fff0df}body[data-turn]{background:var(--wash)}#status{padding:.6em .8em;border-left:5px solid var(--accent,#356252);background:#fff9;border-radius:4px}#board button:enabled:hover{outline:2px solid var(--accent);outline-offset:-3px}body.embedded #scores div{display:none}.four{width:min(92%,550px);margin:4vh auto}.four #board{grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;padding:9px;background:#173d39;border-radius:14px}.four #board button{position:relative;display:grid;gap:5px;aspect-ratio:auto;min-width:0;border:0;border-radius:8px;padding:3px;background:transparent;color:white;font:600 14px system-ui}.four #board button:enabled:hover,.four #board button:focus-visible{background:#426a60}.disc{display:block;aspect-ratio:1;border-radius:50%;background:#f3eedf;box-shadow:inset 0 2px 3px #0004}.disc[data-color=blue]{background:#669df2}.disc[data-color=orange]{background:#ff9b58}.disc.win{outline:3px solid white;outline-offset:-5px}.four #strikes{display:none}
</style>
</head>
<body class="${four ? 'four' : 'three'}">
<main>
  <nav><a href="/" style="color:#245e52">← Game library</a></nav>
  <h1>${four ? "Connect Four" : "Tic-tac-toe"}</h1>${four ? "<p>Choose a column to drop a disc. Connect four across, down, or diagonally to win.</p>" : ""}
  <button id="start">Create game</button>
  <section id="scores" hidden aria-label="Room scores"><strong id="roundNo"></strong><div><span id="blueScore"></span><span id="orangeScore"></span></div></section>
  <p id="status" role="status"></p>
  <label id="invite" hidden>Share this link with your friend
    <input id="link" readonly>
  </label>
  <div class="board-wrap"><div id="board"></div>
    <svg id="strikes" viewBox="0 0 3 3" preserveAspectRatio="none" aria-hidden="true"></svg>
  </div>
  <button id="again" hidden>Play again</button>
</main>
<script>
  const four = ${four};
  const get = id => document.getElementById(id);
  let room = location.hash.slice(1);
  let state;
  let busy = false;

  // Remember this browser's seat if the player refreshes.
  let key = localStorage.getItem("player");
  if (!key) {
    key = crypto.randomUUID();
    localStorage.setItem("player", key);
  }

  const session = crypto.randomUUID();
  let connection, channel, partner, negotiating = false;
  async function request(action, extra = {}) {
    const response = await fetch('/game', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action,room,key,session,...extra})});
    return response.json();
  }
  function discColor(mark,data) { return (mark === 'O') === data.blueO ? 'Blue' : 'Orange'; }
  function accept(data) {
    if (state && data.round < state.round) return;
    if (state && data.round > state.round) { pendingInk = null; get('strikes').replaceChildren(); }
    if (state && state.round === data.round && (data.board.split('-').length > state.board.split('-').length || (state.ready && !data.ready))) return;
      if (pendingInk && (pendingInk.board !== data.board || state?.round !== data.round)) pendingInk = null;
      if(state && state.round===data.round && state.board!==data.board) shelfCue(data.end?'finish':'move');
      state = data;
      history.replaceState(null, "", "#" + room);
      get("start").hidden = true;
      get("invite").hidden = data.ready;
      get("link").value = location.href;

      get('scores').hidden = false;
      get('roundNo').textContent = 'Round ' + data.round;
      for (const color of ['Blue','Orange']) {
        const isBlue = color === 'Blue', wins = isBlue ? data.blueWins : data.orangeWins;
        const symbol = isBlue === data.blueO ? 'O':'X';
        get(isBlue?'blueScore':'orangeScore').textContent = color + (isBlue === data.blue ? ' (you)' : '') + (four ? '' : ' · ' + symbol) + ' · ' + wins + (wins === 1 ? ' win':' wins');
      }
      document.body.dataset.turn=discColor(data.end==='X'||data.end==='O'?data.end:data.turn,data);
      let message;
      if (!data.ready) message = "Waiting for your friend.";
      else if (data.end === "draw") message = "It’s a draw!";
      else if (data.end) message = (four ? discColor(data.end,data) : data.end) + " wins!";
      else message = data.turn === data.mark ? "Your turn." : "Your friend’s turn.";
      get("status").textContent = 'You are '+discColor(data.mark,data)+(four?'':' ('+data.mark+')')+'. '+message+(data.ready && !data.end ? ' '+discColor(data.turn,data)+' to move.' : '');

      if (four) {
        [...get('board').children].forEach((button,col) => {
          button.disabled = !data.ready || !!data.end || data.turn !== data.mark || data.board[col] !== '-';
          const contents = [];
          button.querySelectorAll('.disc').forEach((disc,row) => {
            const i = row*7+col, mark = data.board[i];
            const color = mark === '-' ? '' : discColor(mark,data);
            disc.dataset.color = color.toLowerCase(); disc.classList.toggle('win',data.winning.includes(i));
            if (color) contents.unshift(color);
          });
          button.setAttribute('aria-label','Column '+(col+1)+(contents.length ? ', bottom up: '+contents.join(', ') : ', empty'));
        });
      } else [...get("board").children].forEach((button, i) => {
        const square = data.board[i];
        button.textContent = square === "-" ? (pendingInk?.cell === i ? pendingInk.mark : "") : square;
        button.dataset.color = button.textContent === (data.blueO ? 'O':'X') ? 'blue':'orange';
        button.setAttribute("aria-label", "Square " + (i + 1) + ", " +
          (square === "-" ? "empty" : square));
        button.disabled = !data.ready || Boolean(data.end) ||
                          data.turn !== data.mark || square !== "-";
      });
      if (!four && (data.end === "X" || data.end === "O") && !get("strikes").childElementCount) {
        for (const cells of ${JSON.stringify(winningLines)}) {
          if (![...cells].every(i => data.board[i] === data.end)) continue;
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          const start = Number(cells[0]), end = Number(cells[2]);
          line.setAttribute("x1", start % 3 + .5);
          line.setAttribute("y1", Math.floor(start / 3) + .5);
          line.setAttribute("x2", end % 3 + .5);
          line.setAttribute("y2", Math.floor(end / 3) + .5);
          line.setAttribute("pathLength", "1");
          get("strikes").append(line);
        }
      }
      get('strikes').style.setProperty('--win-color',data.end === (data.blueO ? 'O':'X') ? '#2059aa':'#aa440e');
      get("again").hidden = !data.end;
    if (data.peer && !data.end) connect(data).catch(() => {});
  }
  async function sync() {
    if (!state) return;
    const data = await request('read');
    if (!data.error) accept(data);
  }
  function attach(ch) {
    channel = ch;
    ch.onmessage = e => {
      if (e.data === 'move') { sync().catch(() => {}); return; }
      if (typeof e.data !== 'string' || e.data.length !== 11 || !state || !state.ready || state.end || state.turn === state.mark) return;
      const cell = Number(e.data[10]);
      if (!e.data.startsWith(state.board + ':') || !Number.isInteger(cell) || state.board[cell] !== '-') return;
      preview(cell);
    };
    ch.onopen = () => sync().catch(() => {});
  }
  async function connect(data) {
    if (negotiating || !window.RTCPeerConnection) return;
    negotiating = true;
    try {
      if (partner !== data.peer) {
        connection?.close(); channel = null; partner = data.peer;
        connection = new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});
        connection.ondatachannel = e => attach(e.channel);
      }
      const pc = connection;
      if (data.blue && pc.localDescription) {
        if (data.signal && !pc.remoteDescription) await pc.setRemoteDescription({type:'answer',sdp:data.signal});
        return;
      }
      if (!data.blue) {
        if (!data.signal || pc.localDescription) return;
        await pc.setRemoteDescription({type:'offer',sdp:data.signal});
      } else attach(pc.createDataChannel('moves'));
      await pc.setLocalDescription(data.blue ? await pc.createOffer() : await pc.createAnswer());
      if (pc.iceGatheringState !== 'complete') await new Promise(resolve => {
        const done = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange',changed); resolve(); };
        const changed = () => { if (pc.iceGatheringState === 'complete') done(); };
        const timer = setTimeout(done,1500);
        pc.addEventListener('icegatheringstatechange',changed);
      });
      await request('signal',{peer:data.peer,sdp:pc.localDescription.sdp});
    } finally { negotiating = false; }
  }
  let pendingInk;
  function preview(cell) {
    const board = state.board, button = get('board').children[cell];
    const ink = {board,cell,mark:state.turn};
    pendingInk = ink;
    button.dataset.color = ink.mark === (state.blueO?'O':'X') ? 'blue':'orange';
    button.textContent = ink.mark;
    setTimeout(() => {
      if (pendingInk !== ink) return;
      pendingInk = null;
      button.textContent = state.board[cell] === '-' ? '' : state.board[cell];
      sync().catch(() => {});
    },1800);
  }
  async function play(action, cell) {
    if (busy) return;
    busy = true;
    try {
      if (!four && action === 'move' && state?.turn === state.mark && state.board[cell] === '-') {
        preview(cell);
        if (channel?.readyState === 'open') {
          try { channel.send(state.board + ':' + cell); } catch {}
        }
      }
      const data = await request(action,{cell,round:state?.round,expected:state?.board});
      if (data.error) {
        get("status").textContent = data.error;
        return;
      }

      accept(data);
      if ((action === 'move' || action === 'again') && channel?.readyState === 'open') { try {channel.send('move');} catch {} }
    } catch {
      get("status").textContent = "Connection interrupted. Check your internet and try again.";
    } finally {
      busy = false;
    }
  }

  for (let i = 0; i < (four ? 7 : 9); i++) {
    const button = document.createElement("button");
    button.disabled = true;
    button.setAttribute("aria-label", "Square " + (i + 1));
    if (four) {
      button.setAttribute('aria-label','Column '+(i+1)+', empty'); button.textContent = i+1;
      for(let r=0; r<6; r++) { const disc=document.createElement('span'); disc.className='disc'; button.append(disc); }
    }
    button.onclick = () => play("move", i);
    get("board").append(button);
  }

  get('again').onclick = () => play('again');
  get("start").textContent = room ? "Join game" : "Create game";
  get("start").onclick = () => {
    if (busy) return;
    if (location.hash) {
      play("join");
    } else {
      room = (four ? "c-" : "r-") + crypto.randomUUID();
      play("create");
    }
  };
  get("link").onclick = event => event.target.select();

  async function watch() {
    try { if (state && !document.hidden) await sync(); } catch {}
    setTimeout(watch, document.hidden || !state || state.end ? 1500 : channel?.readyState === 'open' ? 4000 : state.ready ? 300 : 800);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync().catch(() => {}); });
  if (window.parent !== window && new URLSearchParams(location.search).has('shelf') && room) {
    document.body.classList.add('embedded');document.querySelector('nav').hidden = true;
    get('start').hidden = true;
    play('join');
  }
  watch();
</script>
</body>
</html>`; }
// Add a title, description and playable URL here for each new game.
const games = [{ title: 'Tic-tac-toe', players: '2 players', description: 'Take turns, connect three, and challenge your friend to a rematch.', url: '/tic-tac-toe', prefix:'r-', cells:9, art: 'grid' }, { title:'Connect Four', players:'2 players', description:'Drop discs into the grid and line up four of your color.', url:'/connect-four', prefix:'c-', cells:42, art:'discs' }, {title:'Chess',players:'2 players',description:'Choose a piece, plan your move, and checkmate the other king.',url:'/chess',prefix:'k-',cells:0,art:'chess'},{title:'Time Guess',players:'2 players',description:'Race your inner clock. Stop closest to the hidden stopwatch target.',url:'/time-guess',prefix:'t-',cells:0,art:'clock'},{title:'Tile Match',players:'2 players',description:'Remember the pictures, find the pairs, and be first to eight.',url:'/tile-match',prefix:'m-',cells:0,art:'memory'},{title:'Reaction Race',players:'2 players',description:'Wait for green, then tap. The quickest reaction wins.',url:'/reaction-race',prefix:'v-',cells:0,art:'reaction'}, {title:'Rock Paper Scissors',players:'2 players',description:'Lock in a hand. Reveal both choices together.',url:'/rock-paper-scissors',prefix:'h-',cells:0,art:'hands'}, {title:'Math Sprint',players:'2 players',description:'Solve the same calculations. Race to five points.',url:'/math-sprint',prefix:'n-',cells:0,art:'math'}];
function gameCard(game) {
  const art = ['hands','math'].includes(game.art)?'<span style="font:700 clamp(34px,5vw,52px) Georgia;color:#fff6da;background:#365969;padding:10px 19px;border-radius:12px">'+(game.art==='hands'?'✊ ✋ ✌':'7 × 8')+'</span>':game.art==='reaction'?'<span aria-hidden="true" style="background:#24362f;border-radius:50px;padding:10px 17px;font:700 40px system-ui;color:#82ed9a;letter-spacing:4px">●●●</span>':game.art==='memory'?'<div class="pairart"><i>✿</i><i>✿</i></div>':game.art==='clock'?'<div class="dial"><i></i></div>':game.art==='chess'?'<div class="chessart"><i>♞</i></div>':game.art === 'grid' ? '<div class="tiles" aria-hidden="true"><i>O</i><i>X</i><i></i><i></i><i>O</i><i>X</i><i>X</i><i></i><i>O</i></div>' : '<div class="mini-four" aria-hidden="true">'+Array.from({length:42},(_,i)=>'<i class="'+(i<17 || (i<30 && i%3===0) ? 'hole' : (i%4===0 || i%4===1) ? 'sky' : 'amber')+'"></i>').join('')+'</div>';
  return '<a class="card" href="'+game.url+'"><div class="cover '+game.art+'" aria-hidden="true">'+art+'</div><div class="details"><small>'+game.players+'</small><h2>'+game.title+'</h2><p>'+game.description+'</p><span class="play">Play game <b aria-hidden="true">→</b></span></div></a>';
}
const hub = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Game Shelf</title>
<script>if (/^#(?:r-)?[0-9a-f-]{36}$/i.test(location.hash)) location.replace('/tic-tac-toe'+location.hash);</script>
<style>
#visitScore{margin-bottom:6px}#visitScore span{display:inline-block;border-radius:8px;padding:4px 10px;margin:3px;font-weight:700}#visitB{background:#dae9ff;color:#194b9a}#visitO{background:#ffe5ce;color:#8f3905}#overall{margin-bottom:6px}#overall span{display:inline-block;font-weight:700;padding:4px 10px;border-radius:8px;margin:3px}#scoreB{background:#dae9ff;color:#194b9a}#scoreO{background:#ffe5ce;color:#8f3905}.room{padding:20px;background:#e8efdf;border:1px solid #b6c8b3;border-radius:16px;margin-bottom:24px}.room p{margin:0 0 .6em;font-weight:600}.room button,.room input{font:inherit;padding:.5em .85em;border-radius:8px;border:1px solid #9aae9e}.room button{background:#173e36;color:white;cursor:pointer}.shareRow{display:flex;gap:.4em;flex-wrap:wrap}.room input{flex:1;min-width:10ch}.room label{font-size:.85em}.room #switchGame{margin-top:.8em}.library[hidden],iframe[hidden]{display:none}iframe{display:block;width:100%;height:850px;border:0;border-radius:16px;background:#f7f2e9}body.playing main{padding-top:20px}body.playing h1{display:none}body.playing .room{margin-bottom:10px}.mini-four{width:min(190px,100%);display:grid;grid-template-columns:repeat(7,1fr);gap:4px;padding:8px;background:#103a3b;border-radius:9px;transform:rotate(-6deg)}.mini-four i{aspect-ratio:1;background:#f6ecd5;border-radius:50%}.mini-four .sky{background:#79aafa}.mini-four .amber{background:#ffab68}*{box-sizing:border-box}body{margin:0;background:#faf7ee;color:#192c2b;font:17px/1.45 'Segoe UI',system-ui,sans-serif}header,main{width:min(1050px,90%);margin:auto}header{display:flex;align-items:center;gap:.6em;border-bottom:1px solid #bfc6b9;height:80px;font-weight:750}.brand{width:24px;height:24px;border-radius:6px;background:conic-gradient(#ecb557 25%,#226c60 0 50%,#e1784e 0 75%,#223a39 0)}main{padding:clamp(35px,7vw,85px) 0}h1,h2{font-family:Georgia,serif;letter-spacing:-.055em;line-height:1.04;margin:0}h1{font-size:clamp(3rem,8vw,6.4rem);margin-bottom:.45em}.library{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:22px}.card{display:flex;min-height:255px;align-items:stretch;border:1px solid #c6cabe;background:#fffdf6;border-radius:20px;overflow:hidden;color:inherit;text-decoration:none}.card:focus-visible{outline:4px solid #217568;outline-offset:5px}.cover{display:grid;place-items:center;flex:1.05;min-width:0;background-color:#184d46;background-image:radial-gradient(#427369 1px,transparent 1px);background-size:16px 16px;overflow:hidden;padding:32px}.tiles{width:min(210px,100%);aspect-ratio:1;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);gap:5px;transform:rotate(-10deg);transition:transform .22s}.tiles i{background:#fcf2d8;border-radius:10%;display:grid;place-items:center;font:bold clamp(18px,4vw,42px)/1 Georgia;color:#a94a25;box-shadow:0 3px 0 #a4b6a2}.tiles i:nth-child(4n+1){color:#156052;background:#ffcf79}.card:hover .tiles{transform:rotate(-6deg)}.details{flex:1;align-self:center;padding:clamp(20px,4vw,48px)}small{font-weight:650;color:#4f685e}h2{font-size:clamp(2rem,4.5vw,3.8rem);margin:.15em 0}.details p{max-width:32ch;margin:.7em 0 1.4em}.play{display:inline-flex;gap:20px;align-items:center;border-radius:99px;background:#173e36;color:white;padding:.55em 1.1em;font-weight:650}@media(max-width:590px){header{height:60px}.card{display:block}.cover{height:200px}.tiles{width:145px}.details{padding:24px}}@media(prefers-reduced-motion:reduce){.tiles{transition:none}}
</style></head><body><header><span class="brand" aria-hidden="true"></span>Game Shelf</header><main><h1>Game library</h1><section class="room" aria-label="Shared room"><div id="overall" hidden aria-label="Room scoreboard"><strong>Room score</strong> <span id="scoreB"></span> <span id="scoreO"></span></div><div id="visitScore" hidden aria-label="Current game score"><strong id="visitTitle"></strong> <span id="visitB"></span> <span id="visitO"></span></div><p id="roomStatus" role="status">Create a room and invite a friend to play together.</p><button id="enter">Create room</button><div id="sharing" hidden><details id="shareDisclosure" open><summary>Room invitation</summary><div class="shareRow"><input id="roomLink" aria-label="Room invitation" readonly><button id="copy">Copy link</button></div></details></div><button id="switchGame" hidden>← Choose another game</button></section><div class="library">${games.map(gameCard).join('')}</div><iframe id="arena" title="Shared game" hidden></iframe><script>
const el=id=>document.getElementById(id), library=document.querySelector('.library'), arena=el('arena');
let id=location.hash.startsWith('#s-') ? location.hash.slice(3) : '', key=localStorage.getItem('player');
if(!key){key=crypto.randomUUID();localStorage.setItem('player',key);}
let state=null, busy=false, loaded='', desired='';
async function api(action,game='') {
  const response=await fetch('/shelf-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,key,action,game,revision:state?.revision})});
  const data=await response.json();if(data.error) throw Error(data.error);return data;
}
function show(data){
  if(state && (data.revision<state.revision || (data.revision===state.revision && (state.ready&&!data.ready || data.blueWins<state.blueWins || data.orangeWins<state.orangeWins)))) return;
  el('overall').hidden=false;el('scoreB').textContent='Blue'+(data.blue?' (you)':'')+' · '+data.blueWins;el('scoreO').textContent='Orange'+(!data.blue?' (you)':'')+' · '+data.orangeWins;
  el('visitScore').hidden=!data.game;
  if(data.game){el('visitTitle').textContent=(library.querySelector('[href="'+data.game+'"] h2')?.textContent||'Game')+' wins';el('visitB').textContent='Blue · '+data.gameBlue;el('visitO').textContent='Orange · '+data.gameOrange;}
  const changedVisit=state?.match!==data.match;
  state=data;history.replaceState(null,'','/#s-'+id);sessionStorage.setItem('shelf:'+id,'joined');
  el('enter').hidden=true;el('sharing').hidden=false;el('roomLink').value=location.href;
  el('roomStatus').textContent=desired && !data.ready?'Share the invitation. Your selected game will open when both players join.':!data.ready?'Waiting for your friend. Share this room invitation.':data.game?'You’re playing together.':'Both players have joined. Either of you can choose a game.';
  library.hidden=!!data.game;el('switchGame').hidden=!data.game;arena.hidden=!data.game;document.body.classList.toggle('playing',!!data.game);
  if(changedVisit || loaded!==data.game){el('shareDisclosure').open=!data.game;if(data.game && !library.querySelector('[href="'+data.game+'"]')){location.reload();return;}loaded=data.game;if(loaded){arena.title=library.querySelector('[href="'+loaded+'"]').querySelector('h2').textContent;arena.src=loaded+'?shelf=1#'+data.match;}else arena.removeAttribute('src');}
}
async function act(action,game=''){
  if(busy)return;busy=true;
  try {if(action==='create' && !id)id=crypto.randomUUID(); show(await api(action,game));}
  catch(e){el('roomStatus').textContent=e.message;}finally{busy=false;}
}
el('enter').textContent=id?'Join room':'Create room';el('enter').onclick=()=>act(location.hash.startsWith('#s-')?'join':'create');
el('copy').onclick=async()=>{el('roomLink').select();try{await navigator.clipboard.writeText(el('roomLink').value);el('copy').textContent='Copied';setTimeout(()=>el('copy').textContent='Copy link',1500);}catch{el('roomStatus').textContent='Copy the selected invitation and send it to your friend.';}};
el('switchGame').onclick=()=>act('select','');
library.onclick=async e=>{const card=e.target.closest('a.card');if(!card)return;e.preventDefault();const choice=card.getAttribute('href');if(!state)await act(location.hash.startsWith('#s-')?'join':'create');if(state?.ready)await act('select',choice);else if(state){desired=choice;el('roomStatus').textContent='Share your invitation. The game will open when your friend joins.';}};
async function poll(){if(state && !busy && !document.hidden){try{show(await api('read'));if(desired && state.ready){const choice=desired;desired='';if(!state.game)await act('select',choice);}}catch{el('roomStatus').textContent='Reconnecting to the room…';}}setTimeout(poll,state?.game?1600:1000);}
if(id && sessionStorage.getItem('shelf:'+id))act('join');poll();
</script></main></body></html>`;
/*
 * Copyright (c) 2020, Jeff Hlywa (jhlywa@gmail.com)
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 *
 *----------------------------------------------------------------------------*/

/* minified license below  */

/* @license
 * Copyright (c) 2018, Jeff Hlywa (jhlywa@gmail.com)
 * Released under the BSD license
 * https://github.com/jhlywa/chess.js/blob/master/LICENSE
 */

var Chess = function(fen) {
  var BLACK = 'b'
  var WHITE = 'w'

  var EMPTY = -1

  var PAWN = 'p'
  var KNIGHT = 'n'
  var BISHOP = 'b'
  var ROOK = 'r'
  var QUEEN = 'q'
  var KING = 'k'

  var SYMBOLS = 'pnbrqkPNBRQK'

  var DEFAULT_POSITION =
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  var POSSIBLE_RESULTS = ['1-0', '0-1', '1/2-1/2', '*']

  var PAWN_OFFSETS = {
    b: [16, 32, 17, 15],
    w: [-16, -32, -17, -15]
  }

  var PIECE_OFFSETS = {
    n: [-18, -33, -31, -14, 18, 33, 31, 14],
    b: [-17, -15, 17, 15],
    r: [-16, 1, 16, -1],
    q: [-17, -16, -15, 1, 17, 16, 15, -1],
    k: [-17, -16, -15, 1, 17, 16, 15, -1]
  }

  // prettier-ignore
  var ATTACKS = [
    20, 0, 0, 0, 0, 0, 0, 24,  0, 0, 0, 0, 0, 0,20, 0,
     0,20, 0, 0, 0, 0, 0, 24,  0, 0, 0, 0, 0,20, 0, 0,
     0, 0,20, 0, 0, 0, 0, 24,  0, 0, 0, 0,20, 0, 0, 0,
     0, 0, 0,20, 0, 0, 0, 24,  0, 0, 0,20, 0, 0, 0, 0,
     0, 0, 0, 0,20, 0, 0, 24,  0, 0,20, 0, 0, 0, 0, 0,
     0, 0, 0, 0, 0,20, 2, 24,  2,20, 0, 0, 0, 0, 0, 0,
     0, 0, 0, 0, 0, 2,53, 56, 53, 2, 0, 0, 0, 0, 0, 0,
    24,24,24,24,24,24,56,  0, 56,24,24,24,24,24,24, 0,
     0, 0, 0, 0, 0, 2,53, 56, 53, 2, 0, 0, 0, 0, 0, 0,
     0, 0, 0, 0, 0,20, 2, 24,  2,20, 0, 0, 0, 0, 0, 0,
     0, 0, 0, 0,20, 0, 0, 24,  0, 0,20, 0, 0, 0, 0, 0,
     0, 0, 0,20, 0, 0, 0, 24,  0, 0, 0,20, 0, 0, 0, 0,
     0, 0,20, 0, 0, 0, 0, 24,  0, 0, 0, 0,20, 0, 0, 0,
     0,20, 0, 0, 0, 0, 0, 24,  0, 0, 0, 0, 0,20, 0, 0,
    20, 0, 0, 0, 0, 0, 0, 24,  0, 0, 0, 0, 0, 0,20
  ];

  // prettier-ignore
  var RAYS = [
     17,  0,  0,  0,  0,  0,  0, 16,  0,  0,  0,  0,  0,  0, 15, 0,
      0, 17,  0,  0,  0,  0,  0, 16,  0,  0,  0,  0,  0, 15,  0, 0,
      0,  0, 17,  0,  0,  0,  0, 16,  0,  0,  0,  0, 15,  0,  0, 0,
      0,  0,  0, 17,  0,  0,  0, 16,  0,  0,  0, 15,  0,  0,  0, 0,
      0,  0,  0,  0, 17,  0,  0, 16,  0,  0, 15,  0,  0,  0,  0, 0,
      0,  0,  0,  0,  0, 17,  0, 16,  0, 15,  0,  0,  0,  0,  0, 0,
      0,  0,  0,  0,  0,  0, 17, 16, 15,  0,  0,  0,  0,  0,  0, 0,
      1,  1,  1,  1,  1,  1,  1,  0, -1, -1,  -1,-1, -1, -1, -1, 0,
      0,  0,  0,  0,  0,  0,-15,-16,-17,  0,  0,  0,  0,  0,  0, 0,
      0,  0,  0,  0,  0,-15,  0,-16,  0,-17,  0,  0,  0,  0,  0, 0,
      0,  0,  0,  0,-15,  0,  0,-16,  0,  0,-17,  0,  0,  0,  0, 0,
      0,  0,  0,-15,  0,  0,  0,-16,  0,  0,  0,-17,  0,  0,  0, 0,
      0,  0,-15,  0,  0,  0,  0,-16,  0,  0,  0,  0,-17,  0,  0, 0,
      0,-15,  0,  0,  0,  0,  0,-16,  0,  0,  0,  0,  0,-17,  0, 0,
    -15,  0,  0,  0,  0,  0,  0,-16,  0,  0,  0,  0,  0,  0,-17
  ];

  var SHIFTS = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 }

  var FLAGS = {
    NORMAL: 'n',
    CAPTURE: 'c',
    BIG_PAWN: 'b',
    EP_CAPTURE: 'e',
    PROMOTION: 'p',
    KSIDE_CASTLE: 'k',
    QSIDE_CASTLE: 'q'
  }

  var BITS = {
    NORMAL: 1,
    CAPTURE: 2,
    BIG_PAWN: 4,
    EP_CAPTURE: 8,
    PROMOTION: 16,
    KSIDE_CASTLE: 32,
    QSIDE_CASTLE: 64
  }

  var RANK_1 = 7
  var RANK_2 = 6
  var RANK_3 = 5
  var RANK_4 = 4
  var RANK_5 = 3
  var RANK_6 = 2
  var RANK_7 = 1
  var RANK_8 = 0

  // prettier-ignore
  var SQUARES = {
    a8:   0, b8:   1, c8:   2, d8:   3, e8:   4, f8:   5, g8:   6, h8:   7,
    a7:  16, b7:  17, c7:  18, d7:  19, e7:  20, f7:  21, g7:  22, h7:  23,
    a6:  32, b6:  33, c6:  34, d6:  35, e6:  36, f6:  37, g6:  38, h6:  39,
    a5:  48, b5:  49, c5:  50, d5:  51, e5:  52, f5:  53, g5:  54, h5:  55,
    a4:  64, b4:  65, c4:  66, d4:  67, e4:  68, f4:  69, g4:  70, h4:  71,
    a3:  80, b3:  81, c3:  82, d3:  83, e3:  84, f3:  85, g3:  86, h3:  87,
    a2:  96, b2:  97, c2:  98, d2:  99, e2: 100, f2: 101, g2: 102, h2: 103,
    a1: 112, b1: 113, c1: 114, d1: 115, e1: 116, f1: 117, g1: 118, h1: 119
  };

  var ROOKS = {
    w: [
      { square: SQUARES.a1, flag: BITS.QSIDE_CASTLE },
      { square: SQUARES.h1, flag: BITS.KSIDE_CASTLE }
    ],
    b: [
      { square: SQUARES.a8, flag: BITS.QSIDE_CASTLE },
      { square: SQUARES.h8, flag: BITS.KSIDE_CASTLE }
    ]
  }

  var board = new Array(128)
  var kings = { w: EMPTY, b: EMPTY }
  var turn = WHITE
  var castling = { w: 0, b: 0 }
  var ep_square = EMPTY
  var half_moves = 0
  var move_number = 1
  var history = []
  var header = {}

  /* if the user passes in a fen string, load it, else default to
   * starting position
   */
  if (typeof fen === 'undefined') {
    load(DEFAULT_POSITION)
  } else {
    load(fen)
  }

  function clear(keep_headers) {
    if (typeof keep_headers === 'undefined') {
      keep_headers = false
    }

    board = new Array(128)
    kings = { w: EMPTY, b: EMPTY }
    turn = WHITE
    castling = { w: 0, b: 0 }
    ep_square = EMPTY
    half_moves = 0
    move_number = 1
    history = []
    if (!keep_headers) header = {}
    update_setup(generate_fen())
  }

  function reset() {
    load(DEFAULT_POSITION)
  }

  function load(fen, keep_headers) {
    if (typeof keep_headers === 'undefined') {
      keep_headers = false
    }

    var tokens = fen.split(/\s+/)
    var position = tokens[0]
    var square = 0

    if (!validate_fen(fen).valid) {
      return false
    }

    clear(keep_headers)

    for (var i = 0; i < position.length; i++) {
      var piece = position.charAt(i)

      if (piece === '/') {
        square += 8
      } else if (is_digit(piece)) {
        square += parseInt(piece, 10)
      } else {
        var color = piece < 'a' ? WHITE : BLACK
        put({ type: piece.toLowerCase(), color: color }, algebraic(square))
        square++
      }
    }

    turn = tokens[1]

    if (tokens[2].indexOf('K') > -1) {
      castling.w |= BITS.KSIDE_CASTLE
    }
    if (tokens[2].indexOf('Q') > -1) {
      castling.w |= BITS.QSIDE_CASTLE
    }
    if (tokens[2].indexOf('k') > -1) {
      castling.b |= BITS.KSIDE_CASTLE
    }
    if (tokens[2].indexOf('q') > -1) {
      castling.b |= BITS.QSIDE_CASTLE
    }

    ep_square = tokens[3] === '-' ? EMPTY : SQUARES[tokens[3]]
    half_moves = parseInt(tokens[4], 10)
    move_number = parseInt(tokens[5], 10)

    update_setup(generate_fen())

    return true
  }

  /* TODO: this function is pretty much crap - it validates structure but
   * completely ignores content (e.g. doesn't verify that each side has a king)
   * ... we should rewrite this, and ditch the silly error_number field while
   * we're at it
   */
  function validate_fen(fen) {
    var errors = {
      0: 'No errors.',
      1: 'FEN string must contain six space-delimited fields.',
      2: '6th field (move number) must be a positive integer.',
      3: '5th field (half move counter) must be a non-negative integer.',
      4: '4th field (en-passant square) is invalid.',
      5: '3rd field (castling availability) is invalid.',
      6: '2nd field (side to move) is invalid.',
      7: "1st field (piece positions) does not contain 8 '/'-delimited rows.",
      8: '1st field (piece positions) is invalid [consecutive numbers].',
      9: '1st field (piece positions) is invalid [invalid piece].',
      10: '1st field (piece positions) is invalid [row too large].',
      11: 'Illegal en-passant square'
    }

    /* 1st criterion: 6 space-seperated fields? */
    var tokens = fen.split(/\s+/)
    if (tokens.length !== 6) {
      return { valid: false, error_number: 1, error: errors[1] }
    }

    /* 2nd criterion: move number field is a integer value > 0? */
    if (isNaN(tokens[5]) || parseInt(tokens[5], 10) <= 0) {
      return { valid: false, error_number: 2, error: errors[2] }
    }

    /* 3rd criterion: half move counter is an integer >= 0? */
    if (isNaN(tokens[4]) || parseInt(tokens[4], 10) < 0) {
      return { valid: false, error_number: 3, error: errors[3] }
    }

    /* 4th criterion: 4th field is a valid e.p.-string? */
    if (!/^(-|[abcdefgh][36])$/.test(tokens[3])) {
      return { valid: false, error_number: 4, error: errors[4] }
    }

    /* 5th criterion: 3th field is a valid castle-string? */
    if (!/^(KQ?k?q?|Qk?q?|kq?|q|-)$/.test(tokens[2])) {
      return { valid: false, error_number: 5, error: errors[5] }
    }

    /* 6th criterion: 2nd field is "w" (white) or "b" (black)? */
    if (!/^(w|b)$/.test(tokens[1])) {
      return { valid: false, error_number: 6, error: errors[6] }
    }

    /* 7th criterion: 1st field contains 8 rows? */
    var rows = tokens[0].split('/')
    if (rows.length !== 8) {
      return { valid: false, error_number: 7, error: errors[7] }
    }

    /* 8th criterion: every row is valid? */
    for (var i = 0; i < rows.length; i++) {
      /* check for right sum of fields AND not two numbers in succession */
      var sum_fields = 0
      var previous_was_number = false

      for (var k = 0; k < rows[i].length; k++) {
        if (!isNaN(rows[i][k])) {
          if (previous_was_number) {
            return { valid: false, error_number: 8, error: errors[8] }
          }
          sum_fields += parseInt(rows[i][k], 10)
          previous_was_number = true
        } else {
          if (!/^[prnbqkPRNBQK]$/.test(rows[i][k])) {
            return { valid: false, error_number: 9, error: errors[9] }
          }
          sum_fields += 1
          previous_was_number = false
        }
      }
      if (sum_fields !== 8) {
        return { valid: false, error_number: 10, error: errors[10] }
      }
    }

    if (
      (tokens[3][1] == '3' && tokens[1] == 'w') ||
      (tokens[3][1] == '6' && tokens[1] == 'b')
    ) {
      return { valid: false, error_number: 11, error: errors[11] }
    }

    /* everything's okay! */
    return { valid: true, error_number: 0, error: errors[0] }
  }

  function generate_fen() {
    var empty = 0
    var fen = ''

    for (var i = SQUARES.a8; i <= SQUARES.h1; i++) {
      if (board[i] == null) {
        empty++
      } else {
        if (empty > 0) {
          fen += empty
          empty = 0
        }
        var color = board[i].color
        var piece = board[i].type

        fen += color === WHITE ? piece.toUpperCase() : piece.toLowerCase()
      }

      if ((i + 1) & 0x88) {
        if (empty > 0) {
          fen += empty
        }

        if (i !== SQUARES.h1) {
          fen += '/'
        }

        empty = 0
        i += 8
      }
    }

    var cflags = ''
    if (castling[WHITE] & BITS.KSIDE_CASTLE) {
      cflags += 'K'
    }
    if (castling[WHITE] & BITS.QSIDE_CASTLE) {
      cflags += 'Q'
    }
    if (castling[BLACK] & BITS.KSIDE_CASTLE) {
      cflags += 'k'
    }
    if (castling[BLACK] & BITS.QSIDE_CASTLE) {
      cflags += 'q'
    }

    /* do we have an empty castling flag? */
    cflags = cflags || '-'
    var epflags = ep_square === EMPTY ? '-' : algebraic(ep_square)

    return [fen, turn, cflags, epflags, half_moves, move_number].join(' ')
  }

  function set_header(args) {
    for (var i = 0; i < args.length; i += 2) {
      if (typeof args[i] === 'string' && typeof args[i + 1] === 'string') {
        header[args[i]] = args[i + 1]
      }
    }
    return header
  }

  /* called when the initial board setup is changed with put() or remove().
   * modifies the SetUp and FEN properties of the header object.  if the FEN is
   * equal to the default position, the SetUp and FEN are deleted
   * the setup is only updated if history.length is zero, ie moves haven't been
   * made.
   */
  function update_setup(fen) {
    if (history.length > 0) return

    if (fen !== DEFAULT_POSITION) {
      header['SetUp'] = '1'
      header['FEN'] = fen
    } else {
      delete header['SetUp']
      delete header['FEN']
    }
  }

  function get(square) {
    var piece = board[SQUARES[square]]
    return piece ? { type: piece.type, color: piece.color } : null
  }

  function put(piece, square) {
    /* check for valid piece object */
    if (!('type' in piece && 'color' in piece)) {
      return false
    }

    /* check for piece */
    if (SYMBOLS.indexOf(piece.type.toLowerCase()) === -1) {
      return false
    }

    /* check for valid square */
    if (!(square in SQUARES)) {
      return false
    }

    var sq = SQUARES[square]

    /* don't let the user place more than one king */
    if (
      piece.type == KING &&
      !(kings[piece.color] == EMPTY || kings[piece.color] == sq)
    ) {
      return false
    }

    board[sq] = { type: piece.type, color: piece.color }
    if (piece.type === KING) {
      kings[piece.color] = sq
    }

    update_setup(generate_fen())

    return true
  }

  function remove(square) {
    var piece = get(square)
    board[SQUARES[square]] = null
    if (piece && piece.type === KING) {
      kings[piece.color] = EMPTY
    }

    update_setup(generate_fen())

    return piece
  }

  function build_move(board, from, to, flags, promotion) {
    var move = {
      color: turn,
      from: from,
      to: to,
      flags: flags,
      piece: board[from].type
    }

    if (promotion) {
      move.flags |= BITS.PROMOTION
      move.promotion = promotion
    }

    if (board[to]) {
      move.captured = board[to].type
    } else if (flags & BITS.EP_CAPTURE) {
      move.captured = PAWN
    }
    return move
  }

  function generate_moves(options) {
    function add_move(board, moves, from, to, flags) {
      /* if pawn promotion */
      if (
        board[from].type === PAWN &&
        (rank(to) === RANK_8 || rank(to) === RANK_1)
      ) {
        var pieces = [QUEEN, ROOK, BISHOP, KNIGHT]
        for (var i = 0, len = pieces.length; i < len; i++) {
          moves.push(build_move(board, from, to, flags, pieces[i]))
        }
      } else {
        moves.push(build_move(board, from, to, flags))
      }
    }

    var moves = []
    var us = turn
    var them = swap_color(us)
    var second_rank = { b: RANK_7, w: RANK_2 }

    var first_sq = SQUARES.a8
    var last_sq = SQUARES.h1
    var single_square = false

    /* do we want legal moves? */
    var legal =
      typeof options !== 'undefined' && 'legal' in options
        ? options.legal
        : true

    /* are we generating moves for a single square? */
    if (typeof options !== 'undefined' && 'square' in options) {
      if (options.square in SQUARES) {
        first_sq = last_sq = SQUARES[options.square]
        single_square = true
      } else {
        /* invalid square */
        return []
      }
    }

    for (var i = first_sq; i <= last_sq; i++) {
      /* did we run off the end of the board */
      if (i & 0x88) {
        i += 7
        continue
      }

      var piece = board[i]
      if (piece == null || piece.color !== us) {
        continue
      }

      if (piece.type === PAWN) {
        /* single square, non-capturing */
        var square = i + PAWN_OFFSETS[us][0]
        if (board[square] == null) {
          add_move(board, moves, i, square, BITS.NORMAL)

          /* double square */
          var square = i + PAWN_OFFSETS[us][1]
          if (second_rank[us] === rank(i) && board[square] == null) {
            add_move(board, moves, i, square, BITS.BIG_PAWN)
          }
        }

        /* pawn captures */
        for (j = 2; j < 4; j++) {
          var square = i + PAWN_OFFSETS[us][j]
          if (square & 0x88) continue

          if (board[square] != null && board[square].color === them) {
            add_move(board, moves, i, square, BITS.CAPTURE)
          } else if (square === ep_square) {
            add_move(board, moves, i, ep_square, BITS.EP_CAPTURE)
          }
        }
      } else {
        for (var j = 0, len = PIECE_OFFSETS[piece.type].length; j < len; j++) {
          var offset = PIECE_OFFSETS[piece.type][j]
          var square = i

          while (true) {
            square += offset
            if (square & 0x88) break

            if (board[square] == null) {
              add_move(board, moves, i, square, BITS.NORMAL)
            } else {
              if (board[square].color === us) break
              add_move(board, moves, i, square, BITS.CAPTURE)
              break
            }

            /* break, if knight or king */
            if (piece.type === 'n' || piece.type === 'k') break
          }
        }
      }
    }

    /* check for castling if: a) we're generating all moves, or b) we're doing
     * single square move generation on the king's square
     */
    if (!single_square || last_sq === kings[us]) {
      /* king-side castling */
      if (castling[us] & BITS.KSIDE_CASTLE) {
        var castling_from = kings[us]
        var castling_to = castling_from + 2

        if (
          board[castling_from + 1] == null &&
          board[castling_to] == null &&
          !attacked(them, kings[us]) &&
          !attacked(them, castling_from + 1) &&
          !attacked(them, castling_to)
        ) {
          add_move(board, moves, kings[us], castling_to, BITS.KSIDE_CASTLE)
        }
      }

      /* queen-side castling */
      if (castling[us] & BITS.QSIDE_CASTLE) {
        var castling_from = kings[us]
        var castling_to = castling_from - 2

        if (
          board[castling_from - 1] == null &&
          board[castling_from - 2] == null &&
          board[castling_from - 3] == null &&
          !attacked(them, kings[us]) &&
          !attacked(them, castling_from - 1) &&
          !attacked(them, castling_to)
        ) {
          add_move(board, moves, kings[us], castling_to, BITS.QSIDE_CASTLE)
        }
      }
    }

    /* return all pseudo-legal moves (this includes moves that allow the king
     * to be captured)
     */
    if (!legal) {
      return moves
    }

    /* filter out illegal moves */
    var legal_moves = []
    for (var i = 0, len = moves.length; i < len; i++) {
      make_move(moves[i])
      if (!king_attacked(us)) {
        legal_moves.push(moves[i])
      }
      undo_move()
    }

    return legal_moves
  }

  /* convert a move from 0x88 coordinates to Standard Algebraic Notation
   * (SAN)
   *
   * @param {boolean} sloppy Use the sloppy SAN generator to work around over
   * disambiguation bugs in Fritz and Chessbase.  See below:
   *
   * r1bqkbnr/ppp2ppp/2n5/1B1pP3/4P3/8/PPPP2PP/RNBQK1NR b KQkq - 2 4
   * 4. ... Nge7 is overly disambiguated because the knight on c6 is pinned
   * 4. ... Ne7 is technically the valid SAN
   */
  function move_to_san(move, sloppy) {
    var output = ''

    if (move.flags & BITS.KSIDE_CASTLE) {
      output = 'O-O'
    } else if (move.flags & BITS.QSIDE_CASTLE) {
      output = 'O-O-O'
    } else {
      var disambiguator = get_disambiguator(move, sloppy)

      if (move.piece !== PAWN) {
        output += move.piece.toUpperCase() + disambiguator
      }

      if (move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
        if (move.piece === PAWN) {
          output += algebraic(move.from)[0]
        }
        output += 'x'
      }

      output += algebraic(move.to)

      if (move.flags & BITS.PROMOTION) {
        output += '=' + move.promotion.toUpperCase()
      }
    }

    make_move(move)
    if (in_check()) {
      if (in_checkmate()) {
        output += '#'
      } else {
        output += '+'
      }
    }
    undo_move()

    return output
  }

  // parses all of the decorators out of a SAN string
  function stripped_san(move) {
    return move.replace(/=/, '').replace(/[+#]?[?!]*$/, '')
  }

  function attacked(color, square) {
    for (var i = SQUARES.a8; i <= SQUARES.h1; i++) {
      /* did we run off the end of the board */
      if (i & 0x88) {
        i += 7
        continue
      }

      /* if empty square or wrong color */
      if (board[i] == null || board[i].color !== color) continue

      var piece = board[i]
      var difference = i - square
      var index = difference + 119

      if (ATTACKS[index] & (1 << SHIFTS[piece.type])) {
        if (piece.type === PAWN) {
          if (difference > 0) {
            if (piece.color === WHITE) return true
          } else {
            if (piece.color === BLACK) return true
          }
          continue
        }

        /* if the piece is a knight or a king */
        if (piece.type === 'n' || piece.type === 'k') return true

        var offset = RAYS[index]
        var j = i + offset

        var blocked = false
        while (j !== square) {
          if (board[j] != null) {
            blocked = true
            break
          }
          j += offset
        }

        if (!blocked) return true
      }
    }

    return false
  }

  function king_attacked(color) {
    return attacked(swap_color(color), kings[color])
  }

  function in_check() {
    return king_attacked(turn)
  }

  function in_checkmate() {
    return in_check() && generate_moves().length === 0
  }

  function in_stalemate() {
    return !in_check() && generate_moves().length === 0
  }

  function insufficient_material() {
    var pieces = {}
    var bishops = []
    var num_pieces = 0
    var sq_color = 0

    for (var i = SQUARES.a8; i <= SQUARES.h1; i++) {
      sq_color = (sq_color + 1) % 2
      if (i & 0x88) {
        i += 7
        continue
      }

      var piece = board[i]
      if (piece) {
        pieces[piece.type] = piece.type in pieces ? pieces[piece.type] + 1 : 1
        if (piece.type === BISHOP) {
          bishops.push(sq_color)
        }
        num_pieces++
      }
    }

    /* k vs. k */
    if (num_pieces === 2) {
      return true
    } else if (
      /* k vs. kn .... or .... k vs. kb */
      num_pieces === 3 &&
      (pieces[BISHOP] === 1 || pieces[KNIGHT] === 1)
    ) {
      return true
    } else if (num_pieces === pieces[BISHOP] + 2) {
      /* kb vs. kb where any number of bishops are all on the same color */
      var sum = 0
      var len = bishops.length
      for (var i = 0; i < len; i++) {
        sum += bishops[i]
      }
      if (sum === 0 || sum === len) {
        return true
      }
    }

    return false
  }

  function in_threefold_repetition() {
    /* TODO: while this function is fine for casual use, a better
     * implementation would use a Zobrist key (instead of FEN). the
     * Zobrist key would be maintained in the make_move/undo_move functions,
     * avoiding the costly that we do below.
     */
    var moves = []
    var positions = {}
    var repetition = false

    while (true) {
      var move = undo_move()
      if (!move) break
      moves.push(move)
    }

    while (true) {
      /* remove the last two fields in the FEN string, they're not needed
       * when checking for draw by rep */
      var fen = generate_fen()
        .split(' ')
        .slice(0, 4)
        .join(' ')

      /* has the position occurred three or move times */
      positions[fen] = fen in positions ? positions[fen] + 1 : 1
      if (positions[fen] >= 3) {
        repetition = true
      }

      if (!moves.length) {
        break
      }
      make_move(moves.pop())
    }

    return repetition
  }

  function push(move) {
    history.push({
      move: move,
      kings: { b: kings.b, w: kings.w },
      turn: turn,
      castling: { b: castling.b, w: castling.w },
      ep_square: ep_square,
      half_moves: half_moves,
      move_number: move_number
    })
  }

  function make_move(move) {
    var us = turn
    var them = swap_color(us)
    push(move)

    board[move.to] = board[move.from]
    board[move.from] = null

    /* if ep capture, remove the captured pawn */
    if (move.flags & BITS.EP_CAPTURE) {
      if (turn === BLACK) {
        board[move.to - 16] = null
      } else {
        board[move.to + 16] = null
      }
    }

    /* if pawn promotion, replace with new piece */
    if (move.flags & BITS.PROMOTION) {
      board[move.to] = { type: move.promotion, color: us }
    }

    /* if we moved the king */
    if (board[move.to].type === KING) {
      kings[board[move.to].color] = move.to

      /* if we castled, move the rook next to the king */
      if (move.flags & BITS.KSIDE_CASTLE) {
        var castling_to = move.to - 1
        var castling_from = move.to + 1
        board[castling_to] = board[castling_from]
        board[castling_from] = null
      } else if (move.flags & BITS.QSIDE_CASTLE) {
        var castling_to = move.to + 1
        var castling_from = move.to - 2
        board[castling_to] = board[castling_from]
        board[castling_from] = null
      }

      /* turn off castling */
      castling[us] = ''
    }

    /* turn off castling if we move a rook */
    if (castling[us]) {
      for (var i = 0, len = ROOKS[us].length; i < len; i++) {
        if (
          move.from === ROOKS[us][i].square &&
          castling[us] & ROOKS[us][i].flag
        ) {
          castling[us] ^= ROOKS[us][i].flag
          break
        }
      }
    }

    /* turn off castling if we capture a rook */
    if (castling[them]) {
      for (var i = 0, len = ROOKS[them].length; i < len; i++) {
        if (
          move.to === ROOKS[them][i].square &&
          castling[them] & ROOKS[them][i].flag
        ) {
          castling[them] ^= ROOKS[them][i].flag
          break
        }
      }
    }

    /* if big pawn move, update the en passant square */
    if (move.flags & BITS.BIG_PAWN) {
      if (turn === 'b') {
        ep_square = move.to - 16
      } else {
        ep_square = move.to + 16
      }
    } else {
      ep_square = EMPTY
    }

    /* reset the 50 move counter if a pawn is moved or a piece is captured */
    if (move.piece === PAWN) {
      half_moves = 0
    } else if (move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
      half_moves = 0
    } else {
      half_moves++
    }

    if (turn === BLACK) {
      move_number++
    }
    turn = swap_color(turn)
  }

  function undo_move() {
    var old = history.pop()
    if (old == null) {
      return null
    }

    var move = old.move
    kings = old.kings
    turn = old.turn
    castling = old.castling
    ep_square = old.ep_square
    half_moves = old.half_moves
    move_number = old.move_number

    var us = turn
    var them = swap_color(turn)

    board[move.from] = board[move.to]
    board[move.from].type = move.piece // to undo any promotions
    board[move.to] = null

    if (move.flags & BITS.CAPTURE) {
      board[move.to] = { type: move.captured, color: them }
    } else if (move.flags & BITS.EP_CAPTURE) {
      var index
      if (us === BLACK) {
        index = move.to - 16
      } else {
        index = move.to + 16
      }
      board[index] = { type: PAWN, color: them }
    }

    if (move.flags & (BITS.KSIDE_CASTLE | BITS.QSIDE_CASTLE)) {
      var castling_to, castling_from
      if (move.flags & BITS.KSIDE_CASTLE) {
        castling_to = move.to + 1
        castling_from = move.to - 1
      } else if (move.flags & BITS.QSIDE_CASTLE) {
        castling_to = move.to - 2
        castling_from = move.to + 1
      }

      board[castling_to] = board[castling_from]
      board[castling_from] = null
    }

    return move
  }

  /* this function is used to uniquely identify ambiguous moves */
  function get_disambiguator(move, sloppy) {
    var moves = generate_moves({ legal: !sloppy })

    var from = move.from
    var to = move.to
    var piece = move.piece

    var ambiguities = 0
    var same_rank = 0
    var same_file = 0

    for (var i = 0, len = moves.length; i < len; i++) {
      var ambig_from = moves[i].from
      var ambig_to = moves[i].to
      var ambig_piece = moves[i].piece

      /* if a move of the same piece type ends on the same to square, we'll
       * need to add a disambiguator to the algebraic notation
       */
      if (piece === ambig_piece && from !== ambig_from && to === ambig_to) {
        ambiguities++

        if (rank(from) === rank(ambig_from)) {
          same_rank++
        }

        if (file(from) === file(ambig_from)) {
          same_file++
        }
      }
    }

    if (ambiguities > 0) {
      /* if there exists a similar moving piece on the same rank and file as
       * the move in question, use the square as the disambiguator
       */
      if (same_rank > 0 && same_file > 0) {
        return algebraic(from)
      } else if (same_file > 0) {
        /* if the moving piece rests on the same file, use the rank symbol as the
         * disambiguator
         */
        return algebraic(from).charAt(1)
      } else {
        /* else use the file symbol */
        return algebraic(from).charAt(0)
      }
    }

    return ''
  }

  function ascii() {
    var s = '   +------------------------+\n'
    for (var i = SQUARES.a8; i <= SQUARES.h1; i++) {
      /* display the rank */
      if (file(i) === 0) {
        s += ' ' + '87654321'[rank(i)] + ' |'
      }

      /* empty piece */
      if (board[i] == null) {
        s += ' . '
      } else {
        var piece = board[i].type
        var color = board[i].color
        var symbol = color === WHITE ? piece.toUpperCase() : piece.toLowerCase()
        s += ' ' + symbol + ' '
      }

      if ((i + 1) & 0x88) {
        s += '|\n'
        i += 8
      }
    }
    s += '   +------------------------+\n'
    s += '     a  b  c  d  e  f  g  h\n'

    return s
  }

  // convert a move from Standard Algebraic Notation (SAN) to 0x88 coordinates
  function move_from_san(move, sloppy) {
    // strip off any move decorations: e.g Nf3+?!
    var clean_move = stripped_san(move)

    // if we're using the sloppy parser run a regex to grab piece, to, and from
    // this should parse invalid SAN like: Pe2-e4, Rc1c4, Qf3xf7
    if (sloppy) {
      var matches = clean_move.match(
        /([pnbrqkPNBRQK])?([a-h][1-8])x?-?([a-h][1-8])([qrbnQRBN])?/
      )
      if (matches) {
        var piece = matches[1]
        var from = matches[2]
        var to = matches[3]
        var promotion = matches[4]
      }
    }

    var moves = generate_moves()
    for (var i = 0, len = moves.length; i < len; i++) {
      // try the strict parser first, then the sloppy parser if requested
      // by the user
      if (
        clean_move === stripped_san(move_to_san(moves[i])) ||
        (sloppy && clean_move === stripped_san(move_to_san(moves[i], true)))
      ) {
        return moves[i]
      } else {
        if (
          matches &&
          (!piece || piece.toLowerCase() == moves[i].piece) &&
          SQUARES[from] == moves[i].from &&
          SQUARES[to] == moves[i].to &&
          (!promotion || promotion.toLowerCase() == moves[i].promotion)
        ) {
          return moves[i]
        }
      }
    }

    return null
  }

  /*****************************************************************************
   * UTILITY FUNCTIONS
   ****************************************************************************/
  function rank(i) {
    return i >> 4
  }

  function file(i) {
    return i & 15
  }

  function algebraic(i) {
    var f = file(i),
      r = rank(i)
    return 'abcdefgh'.substring(f, f + 1) + '87654321'.substring(r, r + 1)
  }

  function swap_color(c) {
    return c === WHITE ? BLACK : WHITE
  }

  function is_digit(c) {
    return '0123456789'.indexOf(c) !== -1
  }

  /* pretty = external move object */
  function make_pretty(ugly_move) {
    var move = clone(ugly_move)
    move.san = move_to_san(move, false)
    move.to = algebraic(move.to)
    move.from = algebraic(move.from)

    var flags = ''

    for (var flag in BITS) {
      if (BITS[flag] & move.flags) {
        flags += FLAGS[flag]
      }
    }
    move.flags = flags

    return move
  }

  function clone(obj) {
    var dupe = obj instanceof Array ? [] : {}

    for (var property in obj) {
      if (typeof property === 'object') {
        dupe[property] = clone(obj[property])
      } else {
        dupe[property] = obj[property]
      }
    }

    return dupe
  }

  function trim(str) {
    return str.replace(/^\s+|\s+$/g, '')
  }

  /*****************************************************************************
   * DEBUGGING UTILITIES
   ****************************************************************************/
  function perft(depth) {
    var moves = generate_moves({ legal: false })
    var nodes = 0
    var color = turn

    for (var i = 0, len = moves.length; i < len; i++) {
      make_move(moves[i])
      if (!king_attacked(color)) {
        if (depth - 1 > 0) {
          var child_nodes = perft(depth - 1)
          nodes += child_nodes
        } else {
          nodes++
        }
      }
      undo_move()
    }

    return nodes
  }

  return {
    /***************************************************************************
     * PUBLIC CONSTANTS (is there a better way to do this?)
     **************************************************************************/
    WHITE: WHITE,
    BLACK: BLACK,
    PAWN: PAWN,
    KNIGHT: KNIGHT,
    BISHOP: BISHOP,
    ROOK: ROOK,
    QUEEN: QUEEN,
    KING: KING,
    SQUARES: (function() {
      /* from the ECMA-262 spec (section 12.6.4):
       * "The mechanics of enumerating the properties ... is
       * implementation dependent"
       * so: for (var sq in SQUARES) { keys.push(sq); } might not be
       * ordered correctly
       */
      var keys = []
      for (var i = SQUARES.a8; i <= SQUARES.h1; i++) {
        if (i & 0x88) {
          i += 7
          continue
        }
        keys.push(algebraic(i))
      }
      return keys
    })(),
    FLAGS: FLAGS,

    /***************************************************************************
     * PUBLIC API
     **************************************************************************/
    load: function(fen) {
      return load(fen)
    },

    reset: function() {
      return reset()
    },

    moves: function(options) {
      /* The internal representation of a chess move is in 0x88 format, and
       * not meant to be human-readable.  The code below converts the 0x88
       * square coordinates to algebraic coordinates.  It also prunes an
       * unnecessary move keys resulting from a verbose call.
       */

      var ugly_moves = generate_moves(options)
      var moves = []

      for (var i = 0, len = ugly_moves.length; i < len; i++) {
        /* does the user want a full move object (most likely not), or just
         * SAN
         */
        if (
          typeof options !== 'undefined' &&
          'verbose' in options &&
          options.verbose
        ) {
          moves.push(make_pretty(ugly_moves[i]))
        } else {
          moves.push(move_to_san(ugly_moves[i], false))
        }
      }

      return moves
    },

    in_check: function() {
      return in_check()
    },

    in_checkmate: function() {
      return in_checkmate()
    },

    in_stalemate: function() {
      return in_stalemate()
    },

    in_draw: function() {
      return (
        half_moves >= 100 ||
        in_stalemate() ||
        insufficient_material() ||
        in_threefold_repetition()
      )
    },

    insufficient_material: function() {
      return insufficient_material()
    },

    in_threefold_repetition: function() {
      return in_threefold_repetition()
    },

    game_over: function() {
      return (
        half_moves >= 100 ||
        in_checkmate() ||
        in_stalemate() ||
        insufficient_material() ||
        in_threefold_repetition()
      )
    },

    validate_fen: function(fen) {
      return validate_fen(fen)
    },

    fen: function() {
      return generate_fen()
    },

    board: function() {
      var output = [],
        row = []

      for (var i = SQUARES.a8; i <= SQUARES.h1; i++) {
        if (board[i] == null) {
          row.push(null)
        } else {
          row.push({ type: board[i].type, color: board[i].color })
        }
        if ((i + 1) & 0x88) {
          output.push(row)
          row = []
          i += 8
        }
      }

      return output
    },

    pgn: function(options) {
      /* using the specification from http://www.chessclub.com/help/PGN-spec
       * example for html usage: .pgn({ max_width: 72, newline_char: "<br />" })
       */
      var newline =
        typeof options === 'object' && typeof options.newline_char === 'string'
          ? options.newline_char
          : '\n'
      var max_width =
        typeof options === 'object' && typeof options.max_width === 'number'
          ? options.max_width
          : 0
      var result = []
      var header_exists = false

      /* add the PGN header headerrmation */
      for (var i in header) {
        /* TODO: order of enumerated properties in header object is not
         * guaranteed, see ECMA-262 spec (section 12.6.4)
         */
        result.push('[' + i + ' "' + header[i] + '"]' + newline)
        header_exists = true
      }

      if (header_exists && history.length) {
        result.push(newline)
      }

      /* pop all of history onto reversed_history */
      var reversed_history = []
      while (history.length > 0) {
        reversed_history.push(undo_move())
      }

      var moves = []
      var move_string = ''

      /* build the list of moves.  a move_string looks like: "3. e3 e6" */
      while (reversed_history.length > 0) {
        var move = reversed_history.pop()

        /* if the position started with black to move, start PGN with 1. ... */
        if (!history.length && move.color === 'b') {
          move_string = move_number + '. ...'
        } else if (move.color === 'w') {
          /* store the previous generated move_string if we have one */
          if (move_string.length) {
            moves.push(move_string)
          }
          move_string = move_number + '.'
        }

        move_string = move_string + ' ' + move_to_san(move, false)
        make_move(move)
      }

      /* are there any other leftover moves? */
      if (move_string.length) {
        moves.push(move_string)
      }

      /* is there a result? */
      if (typeof header.Result !== 'undefined') {
        moves.push(header.Result)
      }

      /* history should be back to what is was before we started generating PGN,
       * so join together moves
       */
      if (max_width === 0) {
        return result.join('') + moves.join(' ')
      }

      /* wrap the PGN output at max_width */
      var current_width = 0
      for (var i = 0; i < moves.length; i++) {
        /* if the current move will push past max_width */
        if (current_width + moves[i].length > max_width && i !== 0) {
          /* don't end the line with whitespace */
          if (result[result.length - 1] === ' ') {
            result.pop()
          }

          result.push(newline)
          current_width = 0
        } else if (i !== 0) {
          result.push(' ')
          current_width++
        }
        result.push(moves[i])
        current_width += moves[i].length
      }

      return result.join('')
    },

    load_pgn: function(pgn, options) {
      // allow the user to specify the sloppy move parser to work around over
      // disambiguation bugs in Fritz and Chessbase
      var sloppy =
        typeof options !== 'undefined' && 'sloppy' in options
          ? options.sloppy
          : false

      function mask(str) {
        return str.replace(/\\/g, '\\')
      }

      function has_keys(object) {
        for (var key in object) {
          return true
        }
        return false
      }

      function parse_pgn_header(header, options) {
        var newline_char =
          typeof options === 'object' &&
          typeof options.newline_char === 'string'
            ? options.newline_char
            : '\r?\n'
        var header_obj = {}
        var headers = header.split(new RegExp(mask(newline_char)))
        var key = ''
        var value = ''

        for (var i = 0; i < headers.length; i++) {
          key = headers[i].replace(/^\[([A-Z][A-Za-z]*)\s.*\]$/, '$1')
          value = headers[i].replace(/^\[[A-Za-z]+\s"(.*)"\]$/, '$1')
          if (trim(key).length > 0) {
            header_obj[key] = value
          }
        }

        return header_obj
      }

      var newline_char =
        typeof options === 'object' && typeof options.newline_char === 'string'
          ? options.newline_char
          : '\r?\n'

      // RegExp to split header. Takes advantage of the fact that header and movetext
      // will always have a blank line between them (ie, two newline_char's).
      // With default newline_char, will equal: /^(\[((?:\r?\n)|.)*\])(?:\r?\n){2}/
      var header_regex = new RegExp(
        '^(\\[((?:' +
          mask(newline_char) +
          ')|.)*\\])' +
          '(?:' +
          mask(newline_char) +
          '){2}'
      )

      // If no header given, begin with moves.
      var header_string = header_regex.test(pgn)
        ? header_regex.exec(pgn)[1]
        : ''

      // Put the board in the starting position
      reset()

      /* parse PGN header */
      var headers = parse_pgn_header(header_string, options)
      for (var key in headers) {
        set_header([key, headers[key]])
      }

      /* load the starting position indicated by [Setup '1'] and
       * [FEN position] */
      if (headers['SetUp'] === '1') {
        if (!('FEN' in headers && load(headers['FEN'], true))) {
          // second argument to load: don't clear the headers
          return false
        }
      }

      /* delete header to get the moves */
      var ms = pgn
        .replace(header_string, '')
        .replace(new RegExp(mask(newline_char), 'g'), ' ')

      /* delete comments */
      ms = ms.replace(/(\{[^}]+\})+?/g, '')

      /* delete recursive annotation variations */
      var rav_regex = /(\([^\(\)]+\))+?/g
      while (rav_regex.test(ms)) {
        ms = ms.replace(rav_regex, '')
      }

      /* delete move numbers */
      ms = ms.replace(/\d+\.(\.\.)?/g, '')

      /* delete ... indicating black to move */
      ms = ms.replace(/\.\.\./g, '')

      /* delete numeric annotation glyphs */
      ms = ms.replace(/\$\d+/g, '')

      /* trim and get array of moves */
      var moves = trim(ms).split(new RegExp(/\s+/))

      /* delete empty entries */
      moves = moves
        .join(',')
        .replace(/,,+/g, ',')
        .split(',')
      var move = ''

      for (var half_move = 0; half_move < moves.length - 1; half_move++) {
        move = move_from_san(moves[half_move], sloppy)

        /* move not possible! (don't clear the board to examine to show the
         * latest valid position)
         */
        if (move == null) {
          return false
        } else {
          make_move(move)
        }
      }

      /* examine last move */
      move = moves[moves.length - 1]
      if (POSSIBLE_RESULTS.indexOf(move) > -1) {
        if (has_keys(header) && typeof header.Result === 'undefined') {
          set_header(['Result', move])
        }
      } else {
        move = move_from_san(move, sloppy)
        if (move == null) {
          return false
        } else {
          make_move(move)
        }
      }
      return true
    },

    header: function() {
      return set_header(arguments)
    },

    ascii: function() {
      return ascii()
    },

    turn: function() {
      return turn
    },

    move: function(move, options) {
      /* The move function can be called with in the following parameters:
       *
       * .move('Nxb7')      <- where 'move' is a case-sensitive SAN string
       *
       * .move({ from: 'h7', <- where the 'move' is a move object (additional
       *         to :'h8',      fields are ignored)
       *         promotion: 'q',
       *      })
       */

      // allow the user to specify the sloppy move parser to work around over
      // disambiguation bugs in Fritz and Chessbase
      var sloppy =
        typeof options !== 'undefined' && 'sloppy' in options
          ? options.sloppy
          : false

      var move_obj = null

      if (typeof move === 'string') {
        move_obj = move_from_san(move, sloppy)
      } else if (typeof move === 'object') {
        var moves = generate_moves()

        /* convert the pretty move object to an ugly move object */
        for (var i = 0, len = moves.length; i < len; i++) {
          if (
            move.from === algebraic(moves[i].from) &&
            move.to === algebraic(moves[i].to) &&
            (!('promotion' in moves[i]) ||
              move.promotion === moves[i].promotion)
          ) {
            move_obj = moves[i]
            break
          }
        }
      }

      /* failed to find move */
      if (!move_obj) {
        return null
      }

      /* need to make a copy of move because we can't generate SAN after the
       * move is made
       */
      var pretty_move = make_pretty(move_obj)

      make_move(move_obj)

      return pretty_move
    },

    undo: function() {
      var move = undo_move()
      return move ? make_pretty(move) : null
    },

    clear: function() {
      return clear()
    },

    put: function(piece, square) {
      return put(piece, square)
    },

    get: function(square) {
      return get(square)
    },

    remove: function(square) {
      return remove(square)
    },

    perft: function(depth) {
      return perft(depth)
    },

    square_color: function(square) {
      if (square in SQUARES) {
        var sq_0x88 = SQUARES[square]
        return (rank(sq_0x88) + file(sq_0x88)) % 2 === 0 ? 'light' : 'dark'
      }

      return null
    },

    history: function(options) {
      var reversed_history = []
      var move_history = []
      var verbose =
        typeof options !== 'undefined' &&
        'verbose' in options &&
        options.verbose

      while (history.length > 0) {
        reversed_history.push(undo_move())
      }

      while (reversed_history.length > 0) {
        var move = reversed_history.pop()
        if (verbose) {
          move_history.push(make_pretty(move))
        } else {
          move_history.push(move_to_san(move))
        }
        make_move(move)
      }

      return move_history
    }
  }
}


async function chessAction(db,request){
  const {room,key,action,round,version,move}=await request.json();
  if(typeof room!=='string'||!/^k-[a-f0-9-]{36}$/.test(room))return Response.json({error:'Open chess from your shared room.'});
  const read=()=>db.prepare('SELECT * FROM series WHERE id=?').bind(room).first();
  let row=await read();if(!row || (row.blue!==key && row.orange!==key))return Response.json({error:'Join your shared room to play.'});
  const blue=row.blue===key;
  function unpack(){return row.board ? JSON.parse(row.board) : {n:0,fen:null,seen:{},end:''};}
  let pos=unpack();
  if(action==='read' && round===row.round && version===pos.n)return Response.json({same:true});
  let game=new Chess(pos.fen||undefined);
  const positionKey=()=>{const fields=game.fen().split(' ').slice(0,4);if(fields[3]!=='-' && !game.moves({verbose:true}).some(m=>m.flags.includes('e')))fields[3]='-';return fields.join(' ');};
  if(action==='again' && pos.end && row.round===round){
    await db.prepare("UPDATE series SET board='',round=round+1,blueO=? WHERE id=? AND round=? AND board=?").bind(crypto.getRandomValues(new Uint8Array(1))[0]%2,room,row.round,row.board).run();
  } else if(action==='move' && !pos.end && row.round===round && pos.n===version && (blue===!!row.blueO)===(game.turn()==='w') && typeof move==='string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)){
    if(!pos.n)pos.seen[positionKey()]=1;
    const played=game.move({from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]});
    if(played){
      if(played.piece==='p'||played.captured)pos.seen={};
      const sig=positionKey();pos.seen[sig]=(pos.seen[sig]||0)+1;
      const won=game.in_checkmate();pos.end=won?'checkmate':game.in_stalemate()?'stalemate':game.insufficient_material()?'insufficient material':pos.seen[sig]>=3?'threefold repetition':Number(game.fen().split(' ')[4])>=100?'fifty-move rule':'';
      pos.fen=game.fen();pos.n++;pos.last=move;
      await db.prepare('UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?').bind(JSON.stringify(pos),Number(won&&blue),Number(won&&!blue),room,row.round,row.board).run();
    }
  }
  if(action!=='read'){row=await read();pos=unpack();game=new Chess(pos.fen||undefined);}
  const legal=pos.end?[]:game.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||''));
  return Response.json({round:row.round,n:pos.n,side:blue===!!row.blueO?'w':'b',blueWhite:!!row.blueO,turn:game.turn(),check:game.in_check(),board:game.board().flat(),legal,end:pos.end,last:pos.last});
}

const chessPage="<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Chess</title><style>*{box-sizing:border-box}body{font:17px system-ui;color:#1a3438;background:var(--wash,#f7f2e9);margin:0;padding:clamp(12px,3vw,28px)}main{max-width:530px;margin:auto}h1{font: bold 42px Georgia;margin:0 0 10px}#grid{display:grid;grid-template-columns:repeat(8,1fr);border:4px solid var(--accent,#37534f);border-radius:6px;overflow:hidden}.sq{position:relative;aspect-ratio:1;padding:0;min-width:0;border:0;color:#254557;background:#f9f5eb;font:clamp(23px,6.2vw,48px)/1 'Segoe UI Symbol',serif}.sq.dark{background:#aebeb2}.sq[data-player=Blue]{color:#123f88}.sq[data-player=Orange]{color:#913a07}.sq.selected{box-shadow:inset 0 0 0 4px var(--accent)}.sq.target:after{content:'';position:absolute;inset:31%;border:3px solid var(--accent);border-radius:50%;background:#fff6}.sq.last{background:#e6d69a}.sq:enabled{cursor:pointer}.sq:disabled{opacity:1}.coord{position:absolute;left:3px;bottom:1px;font:9px system-ui;color:#34433d}#status{border-left:5px solid var(--accent,#37534f);padding:9px;margin:9px 0;background:#fff9}#promotion,#again{margin:12px 0}#promotion button,#again{font:inherit;padding:7px 12px}a{color:#245e52}</style><main><h1>Chess</h1><p id=\"side\"></p><p id=\"status\" role=\"status\">Opening board…</p><div id=\"grid\" aria-label=\"Chessboard\"></div><div id=\"promotion\" hidden>Promote to <span></span></div><button id=\"again\" hidden>Play again</button><a id=\"home\" href=\"/\" hidden>Open Game Shelf</a></main><script>\nconst el=id=>document.getElementById(id), room=location.hash.slice(1), key=localStorage.getItem('player');\nconst names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'}, icons={p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};\nlet s,selected='',choices=[],busy=false;\nfunction color(side){return (side==='w')===s.blueWhite?'Blue':'Orange';}\nfunction draw(){\n  const me=color(s.side), mover=color(s.turn), winner=color(s.turn==='w'?'b':'w'), accent=s.end==='checkmate'?winner:mover;\n  document.body.style.setProperty('--accent',accent==='Blue'?'#2455a1':'#98400d');document.body.style.setProperty('--wash',accent==='Blue'?'#eaf2ff':'#fff0df');\n  el('side').textContent='Round '+s.round+' · You are '+me+' · Playing '+(s.side==='w'?'White':'Black');\n  el('status').textContent=s.end?(s.end==='checkmate'?'Checkmate. '+winner+' wins!':'Draw by '+s.end+'.'):(s.check?'Check. ':'')+mover+' to move.'+(s.turn===s.side?' Select a piece, then its destination.':'');\n  el('again').hidden=!s.end;el('promotion').hidden=!choices.length;const focused=document.activeElement?.getAttribute('aria-label')?.split(' ')[0];el('grid').replaceChildren();\n  for(let j=0;j<64;j++){const i=s.side==='w'?j:63-j, file=i%8, rank=8-Math.floor(i/8), square='abcdefgh'[file]+rank,p=s.board[i], b=document.createElement('button');\n    b.className='sq'+((file+rank)%2?' dark':'')+(selected===square?' selected':'')+(selected&&s.legal.some(m=>m.startsWith(selected+square))?' target':'')+(s.last && [s.last.slice(0,2),s.last.slice(2,4)].includes(square)?' last':'');\n    b.setAttribute('aria-label',square+' '+(p?color(p.color)+' '+names[p.type]:'empty')); b.dataset.player=p?color(p.color):'';b.textContent=p?icons[p.type]:'';\n    if(j%8===0 || j>=56){const label=document.createElement('small');label.className='coord';label.textContent=(j%8===0?rank:'')+(j>=56?'abcdefgh'[file]:'');b.append(label);}\n    b.disabled=!!s.end||s.turn!==s.side||busy;b.onclick=()=>pick(square);el('grid').append(b);\n  }\n  if(focused)el('grid').querySelector('[aria-label^=\"'+focused+' \"]')?.focus({preventScroll:true});const box=el('promotion').querySelector('span');box.replaceChildren();for(const m of choices){const b=document.createElement('button');b.textContent=names[m[4]];b.onclick=()=>send('move',m);box.append(b);}\n}\nfunction pick(square){const matches=selected?s.legal.filter(m=>m.startsWith(selected+square)):[];if(matches.length===1){send('move',matches[0]);return;}choices=matches.length>1?matches:[];if(!choices.length)selected=square!==selected && s.legal.some(m=>m.startsWith(square))?square:'';draw();}\nasync function send(action,move){if(action!=='read'&&busy)return;if(action!=='read')busy=true;\n  try {const res=await fetch('/chess-action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,key,action,move,round:s?.round,version:s?.n})});const data=await res.json();if(data.error)throw Error(data.error);\n    if(!data.same && (!s || data.round>s.round || (data.round===s.round && data.n>=s.n))){if(s && s.round===data.round && s.n!==data.n)shelfCue(data.end?'finish':'move');if(!s||s.round!==data.round||s.n!==data.n){selected='';choices=[];}s=data;draw();}\n  } catch(e){el('status').textContent=e.message;}finally{if(action!=='read'){busy=false;if(s)draw();}}}\nel('again').onclick=()=>send('again');async function watchChess(){if(!document.hidden&&!busy)await send('read');setTimeout(watchChess,650);}\nif(room&&key)watchChess();else{el('status').textContent='Join a Game Shelf room and choose Chess to play.';el('home').hidden=false;}\n</script></html>";
function freshTarget(){return {target:2000+crypto.getRandomValues(new Uint32Array(1))[0]%10000,blue:null,orange:null};}
async function timerAction(db,request,reaction=false){
  const {room,key,round,action,elapsed}=await request.json();
  if(typeof room!=='string'||!(reaction?/^v-[a-f0-9-]{36}$/:/^t-[a-f0-9-]{36}$/).test(room))return Response.json({error:'Open this game from your shared room.'});
  for(let attempt=0;attempt<5;attempt++){
    const row=await db.prepare('SELECT * FROM series WHERE id=?').bind(room).first();
    if(!row || !key || (row.blue!==key && row.orange!==key))return Response.json({error:'Join the shared room first.'});
    const seat=row.blue===key?'blue':'orange';
    if(!row.board){await db.prepare("UPDATE series SET board=? WHERE id=? AND board='' AND round=?").bind(JSON.stringify(freshTarget()),room,row.round).run();continue;}
    const p=JSON.parse(row.board),done=!!p.falseStart || (p.blue!==null && p.orange!==null);
    if(action==='again' && done && round===row.round){await db.prepare('UPDATE series SET board=?,round=round+1 WHERE id=? AND round=? AND board=?').bind(JSON.stringify(freshTarget()),room,round,row.board).run();continue;}
    const readyKey=seat+'Ready',armed=!!(p.blueReady && p.orangeReady);
    if(reaction && action==='ready' && round===row.round && !p[readyKey]){
      p[readyKey]=true;
      await db.prepare('UPDATE series SET board=? WHERE id=? AND round=? AND board=?').bind(JSON.stringify(p),room,round,row.board).run();continue;
    }
    if(reaction && action==='early' && armed && !done && round===row.round && p[seat]===null){
      p.falseStart=seat;
      await db.prepare('UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?').bind(JSON.stringify(p),Number(seat==='orange'),Number(seat==='blue'),room,round,row.board).run();continue;
    }
    if(action==='stop' && !done && (!reaction || armed) && round===row.round && p[seat]===null){
      if(!Number.isSafeInteger(elapsed)||elapsed<0)return Response.json({error:'Invalid stopwatch reading.'});
      p[seat]=elapsed;let blue=0,orange=0;
      if(p.blue!==null && p.orange!==null){const b=reaction?p.blue:Math.abs(p.blue-p.target),o=reaction?p.orange:Math.abs(p.orange-p.target);blue=Number(b<o);orange=Number(o<b);}
      await db.prepare('UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?').bind(JSON.stringify(p),blue,orange,room,round,row.board).run();continue;
    }
    return Response.json({round:row.round,target:reaction?undefined:p.target,ready:!!p[readyKey],armed,delay:reaction&&armed?1800+p.target%3000:undefined,seat,submitted:p[seat]!==null,results:done?{blue:p.blue,orange:p.orange,falseStart:p.falseStart}:null});
  }
  return Response.json({error:'Please try again.'});
}
const timerPage="<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Time Guess</title><style>*{box-sizing:border-box}body{--ink:#194d92;--paper:#eaf2ff;margin:0;color:#1e3338;background:var(--paper);font:17px/1.5 system-ui}body.orange{--ink:#914110;--paper:#fff0dd}main{max-width:580px;margin:auto;padding:clamp(16px,4vw,36px)}h1{font:700 clamp(38px,8vw,58px)/1 Georgia;margin:.25em 0}#meta{color:var(--ink);font-weight:700}.panel{background:#fffaf1;border:1px solid #c3cbbf;padding:clamp(15px,4vw,30px);border-radius:16px}.target{font:700 clamp(32px,8vw,54px)/1.15 Georgia;margin:.12em 0 .4em}.label{font-size:.9em;font-weight:650}button{font:700 1.08em system-ui;background:var(--ink);color:white;border:0;padding:.7em 1.4em;border-radius:12px;cursor:pointer}button:disabled{opacity:.55}#cards{display:grid;gap:8px;margin:14px 0}.result{border-radius:10px;padding:12px}.blue{background:#dfecff;color:#173c77}.orangeCard{background:#ffe5cf;color:#783309}.result strong{display:block}.result span{font-variant-numeric:tabular-nums}#msg{min-height:1.5em}a{color:var(--ink)}</style><main><div id=\"meta\"></div><h1>Time Guess</h1><p>Start your stopwatch, count silently, and stop when you think you’ve reached the target.</p><section class=\"panel\"><span class=\"label\">Target time</span><div class=\"target\" id=\"target\">—</div><p id=\"msg\" role=\"status\">Opening room…</p><button id=\"start\" hidden>Start</button> <button id=\"stop\" hidden>Stop</button><div id=\"cards\"></div><button id=\"again\" hidden>Play again</button><a id=\"home\" href=\"/\" hidden>Open Game Shelf</a></section></main><script>\nconst $=id=>document.getElementById(id),room=location.hash.slice(1),key=localStorage.getItem('player'),clock=()=>performance.timeOrigin+performance.now();\nlet state,local={},busy=false,queuedAgain=false;const saveKey=()=> 'time-guess:'+room+':'+state.round;\nfunction save(){sessionStorage.setItem(saveKey(),JSON.stringify(local));}\nconst seconds=ms=>(ms/1000).toFixed(3)+' s';\nfunction paint(){const d=state;if(!d)return;const ended=!!d.results, running=local.start!=null && local.elapsed==null && !d.submitted,locked=d.submitted || local.elapsed!=null;\n  document.body.className=d.seat==='orange'?'orange':'';$('meta').textContent='Round '+d.round+' · You are '+(d.seat==='blue'?'Blue':'Orange');$('target').textContent=seconds(d.target);\n  $('start').hidden=ended||locked||running;$('stop').hidden=ended||locked||!running;$('again').hidden=!ended;$('cards').replaceChildren();\n  if(!ended){$('msg').textContent=d.submitted?'Time locked in. Waiting for your friend.':locked?'Saving your stop…':running?'Stop when you think you’ve reached the target.':'Start whenever you’re ready.';return;}\n  const errors=['blue','orange'].map(s=>Math.abs(d.results[s]-d.target));$('msg').textContent=errors[0]===errors[1]?'Tie — equally close!':(errors[0]<errors[1]?'Blue':'Orange')+' wins!';\n  for(const seat of ['blue','orange']){const ms=d.results[seat],diff=ms-d.target,pct=Math.max(0,100-100*Math.abs(diff)/d.target);const card=document.createElement('div');card.className='result '+(seat==='blue'?'blue':'orangeCard');const name=document.createElement('strong');name.textContent=(seat==='blue'?'Blue':'Orange')+(d.seat===seat?' (you)':'')+' · '+seconds(ms);const detail=document.createElement('span');detail.textContent=(diff===0?'Exactly on target':seconds(Math.abs(diff))+(diff<0?' early':' late'))+' · '+pct.toFixed(2)+'% accuracy';card.append(name,detail);$('cards').append(card);}}\nasync function update(action='read'){if(busy){if(action==='again')queuedAgain=true;return;}busy=true;try{const reply=await fetch('/time-action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,key,action,round:state?.round,elapsed:local.elapsed})});const next=await reply.json();if(next.error)throw Error(next.error);if(state && state.round===next.round && !state.results && next.results)shelfCue('finish');const prev=state?.round;state=next;if(prev!==next.round)local=JSON.parse(sessionStorage.getItem(saveKey())||'{}');paint();}catch(e){$('msg').textContent=e.message+' Reconnecting…';}finally{busy=false;if(queuedAgain){queuedAgain=false;if(state?.results)update('again');}}}\n$('start').onclick=()=>{if(!state||local.start!=null||state.submitted)return;local.start=clock();shelfCue('start');save();paint();};$('stop').onclick=()=>{if(local.start==null||local.elapsed!=null)return;local.elapsed=Math.max(0,Math.round(clock()-local.start));shelfCue('stop');save();paint();update('stop');};$('again').onclick=()=>update('again');\nasync function watch(){if(!document.hidden)await update(local.elapsed!=null && state && !state.submitted?'stop':'read');setTimeout(watch,650);}if(room&&key)watch();else{$('home').hidden=false;$('msg').textContent='Join a shared room to play.';}\n</script></html>";
function memoryDeal(){
  const deck=Array.from({length:30},(_,i)=>i%15),random=crypto.getRandomValues(new Uint32Array(30));
  for(let i=29;i>0;i--){const j=random[i]%(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  return {deck,owners:Array(30).fill(null),turn:random[0]%2?'Blue':'Orange',open:[],until:0,rev:0,winner:null};
}
async function memoryAction(db,request){
  const {room,key,round,rev,action,tile}=await request.json();
  if(typeof room!=='string'||!/^m-[a-f0-9-]{36}$/.test(room))return Response.json({error:'Open Tile Match from your room.'});
  for(let retry=0;retry<5;retry++){
    const row=await db.prepare('SELECT * FROM series WHERE id=?').bind(room).first();
    if(!row||!key||(row.blue!==key && row.orange!==key))return Response.json({error:'Join your room to play.'});
    const you=row.blue===key?'Blue':'Orange',p=row.board?JSON.parse(row.board):memoryDeal();
    let changed=!row.board,win=null;
    if(action==='again'&&p.winner&&round===row.round){await db.prepare('UPDATE series SET board=?,round=round+1 WHERE id=? AND round=? AND board=?').bind(JSON.stringify(memoryDeal()),room,round,row.board).run();continue;}
    if(p.until && Date.now()>=p.until){p.open=[];p.until=0;p.turn=p.turn==='Blue'?'Orange':'Blue';p.rev++;changed=true;}
    else if(action==='flip' && round===row.round && rev===p.rev && !p.until && !p.winner && p.turn===you && Number.isInteger(tile)&&tile>=0&&tile<30&&!p.owners[tile]&&!p.open.includes(tile)){
      p.open.push(tile);p.rev++;changed=true;
      if(p.open.length===2){const [a,b]=p.open;
        if(p.deck[a]===p.deck[b]){p.owners[a]=p.owners[b]=you;p.open=[];
          if(p.owners.filter(owner=>owner===you).length===16){p.winner=win=you;}else p.turn=you==='Blue'?'Orange':'Blue';
        }else p.until=Date.now()+1800;
      }
    }
    if(changed){await db.prepare('UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?').bind(JSON.stringify(p),Number(win==='Blue'),Number(win==='Orange'),room,row.round,row.board).run();continue;}
    return Response.json({you,round:row.round,rev:p.rev,turn:p.turn,open:p.open,winner:p.winner,locked:!!p.until,owners:p.owners,pictures:p.deck.map((pic,i)=>p.owners[i]||p.open.includes(i)?pic:null)});
  }
  return Response.json({error:'Please try again.'});
}
const memoryPage="<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Tile Match</title><style>*{box-sizing:border-box}body{margin:0;background:var(--tint,#faf7ee);color:#203735;font:16px system-ui}main{max-width:510px;padding:clamp(12px,3vw,24px);margin:auto}h1{font:700 clamp(32px,8vw,46px) Georgia;margin:.12em 0}p{margin:.55em 0}#status{padding:8px;border-left:4px solid var(--ink);background:#fff9}#scores{display:flex;gap:8px;margin:10px 0}#scores span{flex:1;padding:8px;border-radius:8px;font-weight:650}.Blue{color:#194d92;background:#deebff}.Orange{color:#903a09;background:#ffe2c9}#tiles{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}.tile{position:relative;aspect-ratio:1;border:1px solid #345a54;border-radius:9px;background:repeating-linear-gradient(45deg,#27584f,#27584f 5px,#2d6158 5px,#2d6158 7px);color:#fff;font:600 16px system-ui;cursor:pointer}.tile:disabled{opacity:1;cursor:default}.tile.face{background:#fffaf0;color:#273e36;font-size:clamp(22px,7vw,39px);border:2px solid var(--ink)}.tile.Blue{background:#dceaff;border-color:#215496}.tile.Orange{background:#ffdfc2;border-color:#a44914}.tile:focus-visible{outline:3px solid #9d761b;outline-offset:1px}#again{margin:12px 0;padding:8px 18px;font:inherit}a{color:#215446}</style><main><span id=\"meta\"></span><h1>Tile Match</h1><p>Flip two tiles per turn. Find eight matching pairs to win.</p><div id=\"scores\" hidden><span class=\"Blue\" id=\"blue\"></span><span class=\"Orange\" id=\"orange\"></span></div><p id=\"status\" role=\"status\">Opening board…</p><div id=\"tiles\" aria-label=\"Memory board\"></div><button id=\"again\" hidden>Play again</button><a href=\"/\" id=\"home\" hidden>Open Game Shelf</a></main><script>\nconst pictures=['🐳','🍓','🚲','🌻','🦋','🍕','🚀','🐸','🎸','🌈','🐢','🍋','⚽','🦊','⛵'];\nconst names=['Whale','Strawberry','Bicycle','Sunflower','Butterfly','Pizza','Rocket','Frog','Guitar','Rainbow','Turtle','Lemon','Football','Fox','Sailboat'];\nconst el=id=>document.getElementById(id),room=location.hash.slice(1),key=localStorage.getItem('player');let s,working=false;\nfunction paint(){let color=s.winner||s.turn;document.body.style.setProperty('--ink',color==='Blue'?'#215496':'#9a420d');document.body.style.setProperty('--tint',color==='Blue'?'#eaf2ff':'#fff0df');el('meta').textContent='Round '+s.round+' · You are '+s.you;el('scores').hidden=false;\n for(const col of ['Blue','Orange'])el(col.toLowerCase()).textContent=col+' · '+s.owners.filter(x=>x===col).length/2+' / 8';\n el('status').textContent=s.winner?s.winner+' wins with 8 pairs!':s.locked?'Remember these pictures. The tiles will turn back over.':s.turn===s.you?'Your turn. Flip '+(s.open.length?'one more tile.':'two tiles.'):s.turn+' is choosing.';\n el('again').hidden=!s.winner;[...el('tiles').children].forEach((b,i)=>{const pic=s.pictures[i],owner=s.owners[i];b.textContent=pic==null?i+1:pictures[pic];b.setAttribute('aria-label','Tile '+(i+1)+', '+(pic==null?'hidden':names[pic]+(owner?', '+owner+' pair':'')));b.className='tile'+(pic!=null?' face':'')+(owner?' '+owner:'');b.disabled=working||!!s.winner||s.locked||s.turn!==s.you||pic!=null;});}\nasync function send(action,tile){const write=action!=='read';if(write && working)return;if(write){working=true;paint();}\n try{const reply=await fetch('/memory-action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,key,action,tile,round:s?.round,rev:s?.rev})});const d=await reply.json();if(d.error)throw Error(d.error);if(!s||d.round>s.round||(d.round===s.round&&d.rev>=s.rev)){if(s && s.round===d.round && d.rev>s.rev){if(d.winner)shelfCue('finish');else if(d.owners.some((p,i)=>p&&!s.owners[i]))shelfCue('pair');else if(d.open.length>s.open.length)shelfCue('flip');}s=d;paint();}}catch(e){el('status').textContent='Could not sync the board. Retrying…';}finally{if(write){working=false;if(s)paint();}}}\nfor(let i=0;i<30;i++){const b=document.createElement('button');b.className='tile';b.textContent=i+1;b.disabled=true;b.onclick=()=>send('flip',i);el('tiles').append(b);}el('again').onclick=()=>send('again');async function watch(){if(!document.hidden&&!working)await send('read');setTimeout(watch,s?.winner?850:300);}if(room&&key)watch();else{el('home').hidden=false;el('status').textContent='Join a Game Shelf room and choose Tile Match.';}\n</script></html>";
function finishPage(html,path){return html.replace("</style>",()=>"[hidden]{display:none!important}button,a,input{touch-action:manipulation}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #337fc0;outline-offset:3px}#soundSwitch{font:650 14px system-ui;background:#fffaf1;color:#254138;border:1px solid #acb5a6;border-radius:99px;min-height:40px;padding:6px 16px;cursor:pointer;margin-left:auto}.standSound{display:block;margin:8px 12px 0 auto}button:enabled:active,.card:active{transform:translateY(1px)}#again,#start:not([hidden]),#stop,#switchGame{border-radius:12px;min-height:42px}#again{background:var(--ink,var(--accent,#20483a));color:white;border:0;padding:10px 18px;font:700 16px system-ui;cursor:pointer}.tile.face{animation:turntile .18s ease-out}.disc[data-color=blue],.disc[data-color=orange]{animation:land .2s ease-out}.tile.Blue,.tile.Orange{box-shadow:inset 0 0 0 2px #fff9}.sq.target:after{border-width:3px}.sq.selected{z-index:1}#board button:focus-visible,.sq:focus-visible{z-index:2;outline-offset:-3px}#board button,#tiles button{transition:background-color .14s,box-shadow .14s}.panel{box-shadow:0 6px 24px #40361810}.target{font-variant-numeric:tabular-nums}#arena{border:1px solid #c7c7b8}body.embedded{margin:0 auto;padding:16px 10px;box-sizing:border-box}body.embedded h1{margin-top:8px}.room b{font-weight:700}@keyframes land{from{transform:translateY(-14%) scale(.94);opacity:.5}to{transform:none;opacity:1}}@keyframes turntile{from{transform:rotateY(45deg)}to{transform:none}}@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.001ms!important;transition-duration:.001ms!important;scroll-behavior:auto!important}}\nbody.shelfHome{background:#f7f4e9;color:#1f342f}.shelfHome header,.shelfHome main{width:min(1130px,92%)}.shelfHome header{height:68px;font-size:19px}.shelfHome main{padding:34px 0 60px}.shelfHome h1{font-size:clamp(48px,6.8vw,82px);margin:0 0 22px}.shelfHome .room{background:#e4edde;padding:16px 20px;border-radius:16px}.shelfHome .library{grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.shelfHome .card{display:flex;flex-flow:column;min-height:0;background:#fffdf7;box-shadow:0 3px 0 #d8d7c9;transition:transform .18s,box-shadow .18s}.shelfHome .card:hover{transform:translateY(-3px);box-shadow:0 8px 16px #18383119}.shelfHome .details{box-sizing:border-box;width:100%;padding:18px 20px;display:flex;flex-direction:column;align-items:flex-start}.shelfHome .details p{font-size:15px;margin:8px 0 16px;max-width:42ch}.shelfHome h2{font-size:clamp(29px,3vw,42px)}.shelfHome .play{margin-top:auto;font-size:14px}.shelfHome .cover{box-sizing:border-box;position:relative;height:165px;min-height:165px;flex:none;width:100%;padding:15px;background-size:14px 14px}.shelfHome .tiles{width:123px;gap:3px}.shelfHome .tiles i{font-size:27px}.shelfHome .mini-four{width:150px}.cover.discs{background-color:#253d61}.cover.chess{background-color:#66527a}.cover.memory{background-color:#a3523c}.cover.clock{background-color:#32656d}.pairart,.chessart,.dial{position:relative;filter:drop-shadow(2px 6px 2px #152c2940)}.pairart{display:flex;gap:5px;transform:rotate(-8deg)}.pairart i{background:#fff0ce;border:4px double #aa593e;border-radius:7px;font:54px Georgia;padding:7px;color:#b34928}.pairart i+i{transform:rotate(17deg);color:#864477}.chessart{background:repeating-conic-gradient(#f7e5ba 0 25%,#bda5bd 0 50%) 0 0/36px 36px;width:108px;height:108px;transform:rotate(-8deg);border:5px solid #fff1d4;border-radius:5px;display:grid;place-items:center}.chessart i{font:85px/1 Georgia;color:#343149;text-shadow:1px 1px 0 white}.dial{width:92px;height:92px;border:7px solid #edb56e;border-radius:50%;background:repeating-conic-gradient(#46534c 0 2deg,#fff2cd 2deg 30deg);transform:rotate(10deg)}.dial:before{content:'';position:absolute;inset:7px;background:#fff2cd;border-radius:50%}.dial:after{content:'';position:absolute;width:22px;height:10px;top:-16px;left:28px;border-radius:3px;background:#edb56e}.dial i{position:absolute;bottom:50%;left:50%;width:4px;height:27px;background:#9c4130;transform-origin:bottom;transform:rotate(44deg);border-radius:4px}.shareRow input{width:0;min-width:100px}.shelfHome.playing #sharing{display:none}.shelfHome.playing main{padding-top:14px}.shelfHome.playing .room{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px}.shelfHome.playing #overall,.shelfHome.playing #switchGame{margin:0}.shelfHome.playing #roomStatus{display:none}.shelfHome.playing #switchGame{margin-left:auto}.shelfHome.playing #sharing.invited{display:block}.shelfHome .library a h2{white-space:normal}@media(max-width:880px){.shelfHome .library{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:530px){.shelfHome .library{grid-template-columns:1fr}.shelfHome .card{display:grid;grid-template-columns:32% 1fr}.shelfHome .cover{height:100%;min-height:148px;padding:10px}.shelfHome .details{padding:14px}.shelfHome .tiles{width:85%}.shelfHome .tiles i{font-size:16px}.shelfHome .mini-four{width:100%;padding:4px;gap:2px}.pairart,.chessart,.dial{scale:.76}.shelfHome h2{font-size:28px}.shelfHome .details p{margin:5px 0 11px}.shelfHome .room{padding:12px}.shelfHome .details small{font-size:12px}.shelfHome.playing #switchGame{margin-left:0}.shelfHome .cover.memory .pairart{scale:.6}}.shelfHome.playing .room:has(#shareDisclosure[open]){align-items:flex-start}#shareDisclosure{margin:0}#shareDisclosure summary{color:#31584f;cursor:pointer;font-size:14px;font-weight:650}#shareDisclosure[open] .shareRow{margin-top:6px}.shelfHome.playing #sharing{display:block}.shelfHome.playing #sharing label{display:none}</style><script>(function(){let ctx,enabled=localStorage.getItem('gameShelfSound')!=='off',toggle;const embedded=window!==parent && new URLSearchParams(location.search).has('shelf');function unlock(){if(!enabled)return;try{const C=window.AudioContext||window.webkitAudioContext;if(C){ctx ||= new C();if(ctx.state==='suspended')ctx.resume().catch(()=>{});}}catch{}}function play(kind){if(!enabled||document.hidden||!ctx||ctx.state!=='running')return;const tones={move:[370],flip:[560],pair:[440,660],finish:[440,554,660],start:[390],stop:[275],tap:[320]};(tones[kind]||tones.tap).forEach((f,i)=>{const t=ctx.currentTime+.095*i,o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.04,t+.08);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.045,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.115);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.12);});}if(!embedded)window.unlockShelfAudio=unlock;else{const activate=()=>{try{parent.unlockShelfAudio?.();}catch{}};document.addEventListener('pointerdown',activate,{passive:true});document.addEventListener('keydown',activate);}window.shelfCue=kind=>{if(embedded)parent.postMessage({shelfCue:kind},location.origin);else play(kind);};if(!embedded){document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);window.addEventListener('message',e=>{if(e.origin===location.origin && e.source===document.getElementById('arena')?.contentWindow && ['move','flip','pair','finish','start','stop'].includes(e.data?.shelfCue))play(e.data.shelfCue);});}document.addEventListener('DOMContentLoaded',()=>{if(embedded){const wrap=document.querySelector('main');if(wrap){const fit=()=>parent.postMessage({shelfHeight:Math.ceil(wrap.getBoundingClientRect().bottom+24)},location.origin);new ResizeObserver(fit).observe(wrap);fit();}return;}const head=document.querySelector('header');toggle=document.createElement('button');toggle.id='soundSwitch';if(!head)toggle.className='standSound';function label(){toggle.textContent=enabled?'♪ Sound on':'♪ Sound off';toggle.setAttribute('aria-pressed',String(enabled));}label();toggle.onclick=()=>{enabled=!enabled;localStorage.setItem('gameShelfSound',enabled?'on':'off');label();if(enabled){unlock();if(ctx)ctx.resume().then(()=>play('pair')).catch(()=>{});}};if(head)head.append(toggle);else document.body.prepend(toggle);if(head){document.body.classList.add('shelfHome');window.addEventListener('message',e=>{const a=document.getElementById('arena');if(e.origin===location.origin && e.source===a.contentWindow && Number.isFinite(e.data?.shelfHeight))a.style.height=Math.max(320,Math.min(1600,e.data.shelfHeight))+'px';});}document.addEventListener('click',e=>{if(e.target.closest('.card,#enter,#switchGame'))play('tap');});});})();</script>");}

const reactionPage="<!doctype html><html lang=\"en\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta charset=\"utf-8\"><title>Reaction Race</title><style>*{box-sizing:border-box}body{margin:0;background:#faf6eb;color:#213831;font:17px/1.45 system-ui}main{width:min(94%,590px);margin:auto;padding:22px 5px}h1{font:bold clamp(35px,6vw,54px)/1.1 Georgia;margin:.15em 0}#meta{font-weight:700;color:#194c90}#pad{width:100%;min-height:clamp(185px,34vh,340px);font:700 clamp(29px,5vw,50px) Georgia;border:0;border-radius:18px;color:white;background:#334b45;user-select:none;touch-action:manipulation}#pad:disabled{opacity:1}body[data-phase=wait] #pad{background:#873e37}body[data-phase=go],body[data-phase=go] #pad{background:#127342}body[data-phase=go] main{color:white}body[data-phase=go] #meta{color:white!important}body[data-phase=go] #pad{outline:3px solid white;outline-offset:-6px}.results{display:flex;gap:8px;margin:12px 0}.results span{flex:1;border-radius:10px;padding:12px;background:#daeaff;color:#174883;font-weight:bold}.results span+span{background:#ffe4cc;color:#85390d}#again{padding:10px 20px}button{cursor:pointer}button:disabled{cursor:default}</style><main><div id=\"meta\"></div><h1>Reaction Race</h1><p id=\"msg\" role=\"status\">Opening room…</p><button id=\"pad\" disabled>Ready</button><div id=\"results\" class=\"results\" hidden><span id=\"blue\"></span><span id=\"orange\"></span></div><button hidden id=\"again\">Play again</button><a id=\"home\" hidden href=\"/\">Open Game Shelf</a></main><script>\nconst el=id=>document.getElementById(id),pad=el('pad'),room=location.hash.slice(1),key=localStorage.getItem('player');let s,phase='idle',goAt=0,alarm=0,frame=0,writing=false,pending=null;\nfunction cancel(){clearTimeout(alarm);cancelAnimationFrame(frame);}\nfunction panel(p,label,msg,enabled){phase=p;document.body.dataset.phase=p;pad.textContent=label;pad.disabled=!enabled;el('msg').textContent=msg;}\nfunction arm(early=false){cancel();panel('wait','Wait for green',early?'Too soon! Wait for the next green signal.':'Tap as soon as the panel turns green.',true);if(document.hidden)return;\n alarm=setTimeout(()=>{frame=requestAnimationFrame(()=>{if(document.hidden||phase!=='wait')return;panel('go','Tap now!','Green! Tap now.',true);goAt=performance.now();});},early?2000+Math.random()*2800:s.delay);}\nfunction render(d){if(s && d.round<s.round)return;const fresh=!s||s.round!==d.round;if(fresh){cancel();phase='idle';pending=null;}s=d;el('meta').textContent='Round '+d.round+' · You are '+(d.seat==='blue'?'Blue':'Orange');el('meta').style.color=d.seat==='blue'?'#194c90':'#994015';el('results').hidden=el('again').hidden=!d.results;pad.hidden=!!d.results;\n if(d.results?.falseStart){cancel();const loser=d.results.falseStart;panel('end','','False start! '+(loser==='blue'?'Orange':'Blue')+' wins one room point.',false);el('blue').textContent='Blue · '+(loser==='blue'?'Too early':'Winner');el('orange').textContent='Orange · '+(loser==='orange'?'Too early':'Winner');}else if(d.results){cancel();const {blue,orange}=d.results;const first=phase!=='end';panel('end','',''+(blue===orange?'Tie! No room point.':(blue<orange?'Blue':'Orange')+' wins one room point!'),false);el('blue').textContent='Blue · '+blue+' ms';el('orange').textContent='Orange · '+orange+' ms';if(first)shelfCue('finish');}\n else if(d.submitted||pending!==null){cancel();panel('locked','Time locked',d.submitted?'Waiting for the other result.':'Saving your time…',false);}\n else if(!d.ready)panel('idle','Ready','Both players choose Ready. An early tap gives your friend the point.',true);\n else if(!d.armed)panel('waiting','Ready','Waiting for your friend to get ready.',false);\n else if(phase!=='wait' && phase!=='go')arm();}\nasync function update(action='read'){const write=action!=='read';if(writing)return;if(write)writing=true;const round=s?.round;try{const res=await fetch('/reaction-action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,key,round,action,elapsed:pending})});const d=await res.json();if(d.error)throw Error(d.error);if(!write && (writing || (s?.round===d.round && ((s.ready&&!d.ready)||(s.armed&&!d.armed)||(s.submitted&&!d.submitted)||(s.results&&!d.results)))))return;render(d);}catch{el('msg').textContent='Connection interrupted. Reconnecting…';}finally{if(write)writing=false;}}\nfunction input(){if(!s||pad.disabled)return;if(phase==='idle'){update('ready');return;}if(phase==='wait'){cancel();pending=-1;panel('locked','False start','Recording the false start…',false);update('early');return;}if(phase==='go'){pending=Math.max(0,Math.round(performance.now()-goAt));panel('locked','Time locked','Saving your time…',false);update('stop');}}\npad.onpointerdown=e=>{if(e.isPrimary&&e.button===0){e.preventDefault();input();}};pad.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)input();}};pad.onclick=e=>{if(e.detail===0 && !e.pointerType)input();};el('again').onclick=()=>update('again');document.addEventListener('visibilitychange',()=>{if(phase==='go'||phase==='wait'){cancel();phase='paused';if(!document.hidden)arm();}else if(phase==='paused'&&!document.hidden)arm();});async function watch(){if(!document.hidden)await update(pending!==null&&s&&!s.results&&!s.submitted?(pending===-1?'early':'stop'):'read');setTimeout(watch,450);}if(room&&key)watch();else{el('home').hidden=false;el('msg').textContent='Choose Reaction Race in your shared room.';}\n</script></html>";
function newDuel(math){const deck=[];if(math){const rnd=n=>1+Math.floor(Math.random()*n);while(deck.length<9){let x=rnd(12),y=rnd(12),op=['+','−','×','÷'][deck.length%4];if(op==='÷')x*=y;if(op==='−'&&x<y)[x,y]=[y,x];const label=x+' '+op+' '+y;if(!deck.some(q=>q.label===label))deck.push({label,answer:op==='+'?x+y:op==='−'?x-y:op==='×'?x*y:x/y});}}return {deck,index:0,attempt:0,points:{blue:0,orange:0},picks:{},last:null,ended:false};}
async function duelAction(db,request){const {room,key,action,round,index,attempt,value,elapsed}=await request.json();const fail=error=>Response.json({error});if(typeof room!=='string'||!/^([hn])-[a-f0-9-]{36}$/.test(room))return fail('Open this game from your room.');const math=room.startsWith('n-');for(let retry=0;retry<6;retry++){const row=await db.prepare('SELECT * FROM series WHERE id=?').bind(room).first();if(!row||!key||![row.blue,row.orange].includes(key))return fail('Join your room first.');const seat=key===row.blue?'blue':'orange';let p=row.board?JSON.parse(row.board):newDuel(math);let changed=!row.board,advance=0,winner=null;if(action==='again'&&p.ended&&round===row.round){p=newDuel(math);advance=1;changed=true;}else if(action==='pick'&&!p.ended&&round===row.round&&index===p.index&&attempt===p.attempt&&p.picks[seat]===undefined){if(math){if(!Number.isSafeInteger(elapsed)||elapsed<0||value!==p.deck[p.index].answer)return fail('Try that calculation again.');p.picks[seat]=elapsed;}else{if(!['Rock','Paper','Scissors'].includes(value))return fail('Choose a hand.');p.picks[seat]=value;}changed=true;const {blue,orange}=p.picks;if(blue!==undefined&&orange!==undefined){const beats={Rock:'Scissors',Scissors:'Paper',Paper:'Rock'};const who=blue===orange?null:(math?blue<orange:beats[blue]===orange)?'blue':'orange';p.last={blue,orange,who,index:p.index};if(math){if(who){p.points[who]++;p.index++;}p.attempt++;p.ended=!!who&&p.points[who]===5;}else p.ended=true;if(p.ended)winner=who;p.picks={};}}if(changed){await db.prepare('UPDATE series SET board=?,round=round+?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?').bind(JSON.stringify(p),advance,Number(winner==='blue'),Number(winner==='orange'),room,row.round,row.board).run();continue;}return Response.json({round:row.round,seat,math,index:p.index,attempt:p.attempt,points:p.points,locked:p.picks[seat]!==undefined,last:p.last,ended:p.ended,question:math&&!p.ended?p.deck[p.index].label:null});}return fail('Please try again.');}

function duelClient(){const el=id=>document.getElementById(id),room=location.hash.slice(1),key=localStorage.getItem('player'),cap=t=>t[0].toUpperCase()+t.slice(1);let state=null,serial=0,writing=false,stamp=0,token='',pending=null;function render(d){state=d;const next=[room,d.round,d.index,d.attempt].join('/'),fresh=next!==token;token=next;el('meta').textContent='Round '+d.round+' · You are '+cap(d.seat);document.body.dataset.seat=d.seat;el('points').textContent=d.math?'Question points · Blue '+d.points.blue+' — '+d.points.orange+' Orange':'';el('again').hidden=!d.ended;el('hands').hidden=d.math||d.locked||d.ended;el('calc').hidden=!d.math||d.locked||d.ended;const last=d.last;el('result').textContent=last?(d.math?'Question '+(last.index+1)+' · ':'')+'Blue '+last.blue+(d.math?' ms':'')+' · Orange '+last.orange+(d.math?' ms':'')+' · '+(last.who?cap(last.who)+' wins'+(d.math?' the question.':'.'):'Tie.') :'';el('msg').textContent=d.ended?(last.who?cap(last.who)+' wins one room point!':'Tie! Play again for another round.'):d.locked?'Locked in. Waiting for your friend…':d.math?'Question '+(d.index+1)+' of 9 · First to five wins.':'Choose your hand. Both hands are revealed together.';if(d.math&&fresh&&!d.ended&&!d.locked){stamp=0;el('question').textContent='';el('answer').value='';el('hint').textContent='';requestAnimationFrame(()=>{if(token!==next)return;el('question').textContent=d.question;el('answer').focus();const stored=Number(sessionStorage.getItem(next));stamp=stored||performance.timeOrigin+performance.now();if(!stored)sessionStorage.setItem(next,String(stamp));});}if(d.ended&&fresh&&typeof shelfCue==='function')shelfCue('finish');}
async function sync(command){if(writing)return;const payload=command||{action:'read'},write=payload.action!=='read',id=++serial;if(write)writing=true;try{const response=await fetch('/duel-action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,key,...payload})});const d=await response.json();if(id!==serial)return;if(d.error){pending=null;el('hint').textContent=d.error;return;}if(write)pending=null;render(d);}catch{el('msg').textContent='Reconnecting…';}finally{if(write)writing=false;}}
function send(action,value,elapsed){if(!state||writing||pending)return;pending={action,value,elapsed,round:state.round,index:state.index,attempt:state.attempt};sync(pending);}for(const button of el('hands').querySelectorAll('button'))button.onclick=()=>send('pick',button.textContent);el('calc').onsubmit=e=>{e.preventDefault();if(!stamp||!state||state.locked)return;const elapsed=Math.max(0,Math.round(performance.timeOrigin+performance.now()-stamp));const [a,op,b]=state.question.split(' '),x=Number(a),y=Number(b),right=op==='+'?x+y:op==='−'?x-y:op==='×'?x*y:x/y;const answer=el('answer');if(!answer.value.trim()||Number(answer.value)!==right){el('hint').textContent='Try again. Your timer is still running.';answer.select();return;}el('hint').textContent='';send('pick',right,elapsed);};el('again').onclick=()=>send('again');async function watch(){if(!document.hidden)await sync(pending);setTimeout(watch,550);}if(room&&key)watch();else el('msg').textContent='Open this game from your shared room.';}
function duelPage(path){const math=path==='/math-sprint',title=math?'Math Sprint':'Rock Paper Scissors';return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>*{box-sizing:border-box}body{margin:0;color:#213931;background:#f7f4ea;font:17px/1.45 system-ui;--ink:#21538c}body[data-seat=orange]{--ink:#894014}main{max-width:620px;margin:auto;padding:22px 14px}h1{font:bold clamp(36px,6vw,56px)/1 Georgia;margin:.3em 0}#meta{font-weight:700;color:var(--ink)}section{padding:20px;border:1px solid #c9ccbc;background:#fffdf7;border-radius:16px}button,input{font:inherit;border-radius:10px;padding:12px}button{background:var(--ink);color:white;border:0;font-weight:700;cursor:pointer}#hands{display:flex;flex-wrap:wrap;gap:8px}#hands button{flex:1}#question{font:700 44px Georgia;display:block;margin:10px 0}input{width:8em;border:1px solid #8c998d}p:empty{display:none}#result{font-weight:600}</style><main><div id="meta"></div><h1>${title}</h1><p id="points"></p><section><p role="status" id="msg">Opening room…</p><p id="result"></p><div id="hands" hidden><button>Rock</button><button>Paper</button><button>Scissors</button></div><form id="calc" hidden><label for="answer" id="question"></label><input id="answer" aria-label="Your answer" inputmode="numeric" autocomplete="off" enterkeyhint="done" required> <button>Submit</button></form><p role="status" id="hint"></p><button id="again" hidden>Play again</button></section></main><script>(${duelClient.toString()})()</script></html>`;}
