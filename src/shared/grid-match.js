import {
  winningLines,
  ticTacToeResult,
  whoseTurn,
} from "../games/tic-tac-toe.js";
import { fourInARow, landing } from "../games/connect-four.js";
import { seriesSchema } from "../shelf/rooms.js";
function result(board) {
  if (board.length !== 42) return ticTacToeResult(board);
  const cells = fourInARow(board);
  return cells.length ? board[cells[0]] : board.includes("-") ? "" : "draw";
}
async function newRoomRequest(
  db,
  { action, room, key, cell, session, peer, sdp, round, expected },
) {
  const fail = (error) => Response.json({ error });
  const coin = () => crypto.getRandomValues(new Uint8Array(1))[0] % 2;
  const four = room.startsWith("c-"),
    empty = "-".repeat(four ? 42 : 9);
  const schema = seriesSchema;
  const read = () =>
    db.prepare("SELECT * FROM series WHERE id=?").bind(room).first();
  let row;
  try {
    row = await read();
  } catch (err) {
    if (!String(err).includes("no such table")) throw err;
    await db.prepare(schema).run();
    row = await read();
  }
  if (!row && action === "create") {
    await db
      .prepare("INSERT INTO series(id,blue,os,blueO,board) VALUES(?,?,?,?,?)")
      .bind(room, key, session, coin(), empty)
      .run();
    row = await read();
  }
  if (!row) {
    if (four) return fail("Room not found. Ask for a fresh link.");
    // Import the saved board and seats when an older room is reopened.
    const modern = room.startsWith("r-");
    const saved = await db
      .prepare(
        modern
          ? "SELECT * FROM matches WHERE id=?"
          : "SELECT * FROM games WHERE id=?",
      )
      .bind(room)
      .first();
    if (!saved) return fail("Room not found. Ask for a fresh link.");
    const win = result(saved.board);
    await db
      .prepare(
        "INSERT OR IGNORE INTO series(id,blue,orange,board,os,xs,blueO,blueWins,orangeWins,first) VALUES(?,?,?,?,?,?,1,?,?,?)",
      )
      .bind(
        room,
        saved.o,
        saved.x,
        saved.board,
        saved.os || null,
        saved.xs || null,
        Number(win === "O"),
        Number(win === "X"),
        modern ? "O" : "X",
      )
      .run();
    row = await read();
  }
  if (action === "join" && (!row.blue || !row.orange)) {
    await db
      .prepare(
        "UPDATE series SET blue=COALESCE(blue,?), orange=COALESCE(orange,?) WHERE id=? AND blue IS NOT ? AND orange IS NOT ?",
      )
      .bind(key, key, room, key, key)
      .run();
    row = await read();
  }
  const blue = key === row.blue;
  if (!blue && key !== row.orange) return fail("Both seats are taken.");
  const own = blue ? "os" : "xs",
    other = blue ? "xs" : "os";
  if (action === "join" && row[own] !== session) {
    await db
      .prepare(
        "UPDATE series SET " + own + "=?, offer=NULL,answer=NULL WHERE id=?",
      )
      .bind(session, room)
      .run();
    row = await read();
  }
  if (
    action === "signal" &&
    typeof sdp === "string" &&
    sdp.length < 32000 &&
    peer
  ) {
    const field = blue ? "offer" : "answer";
    await db
      .prepare(
        "UPDATE series SET " +
          field +
          "=? WHERE id=? AND " +
          own +
          "=? AND " +
          other +
          "=?",
      )
      .bind(sdp, room, session, peer)
      .run();
    return Response.json({ ok: true });
  }
  const mark = () => (blue === Boolean(row.blueO) ? "O" : "X");
  const turn = () =>
    row.board.replaceAll("-", "").length % 2 === 0
      ? row.first
      : row.first === "O"
        ? "X"
        : "O";
  if (action === "again" && result(row.board) && round === row.round) {
    await db
      .prepare(
        "UPDATE series SET board=?, round=round+1, blueO=?, first='O' WHERE id=? AND round=? AND board=?",
      )
      .bind(empty, coin(), room, round, row.board)
      .run();
    row = await read();
  }
  const target = four ? landing(row.board, cell) : cell;
  if (
    action === "move" &&
    (expected === undefined || expected === row.board) &&
    (round ?? 1) === row.round &&
    row.blue &&
    row.orange &&
    turn() === mark() &&
    !result(row.board) &&
    Number.isInteger(target) &&
    row.board[target] === "-"
  ) {
    const next =
      row.board.slice(0, target) + mark() + row.board.slice(target + 1);
    const won = result(next) === mark();
    await db
      .prepare(
        "UPDATE series SET board=?, blueWins=blueWins+?, orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?",
      )
      .bind(
        next,
        Number(blue && won),
        Number(!blue && won),
        room,
        row.round,
        row.board,
      )
      .run();
    row = await read();
  }
  return Response.json({
    winning: four ? fourInARow(row.board) : [],
    mark: mark(),
    board: row.board,
    ready: !!(row.blue && row.orange),
    turn: turn(),
    end: result(row.board),
    peer: row[other],
    signal: blue ? row.answer : row.offer,
    blue,
    blueO: !!row.blueO,
    round: row.round,
    blueWins: row.blueWins,
    orangeWins: row.orangeWins,
  });
}
export async function gridAction(request, env) {
  const fail = (message) => Response.json({ error: message });
  try {
    const { action, room, key, cell, session, peer, sdp, round, expected } =
      await request.json();
    const validId = /^[0-9a-f-]{36}$/;
    if (
      typeof room === "string" &&
      (room.startsWith("r-") || room.startsWith("c-")
        ? validId.test(room.slice(2))
        : validId.test(room)) &&
      validId.test(key) &&
      validId.test(session)
    ) {
      return await newRoomRequest(env.DB, {
        action,
        room,
        key,
        cell,
        session,
        peer,
        sdp,
        round,
        expected,
      });
    }
    if (!validId.test(room) || !validId.test(key)) {
      return fail("Invalid link. Ask your friend to copy the full room link.");
    }

    const db = env.DB;
    if (action === "create") {
      await db
        .prepare(
          "CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, x TEXT, o TEXT, board TEXT)",
        )
        .run();
      await db
        .prepare("INSERT INTO games VALUES (?, ?, NULL, '---------')")
        .bind(room, key)
        .run();
    }

    if (action === "join") {
      await db
        .prepare("UPDATE games SET o=? WHERE id=? AND o IS NULL AND x<>?")
        .bind(key, room, key)
        .run();
    }

    const read = () =>
      db.prepare("SELECT * FROM games WHERE id=?").bind(room).first();

    let game = await read();
    if (!game) return fail("Room not found. Ask your friend for a fresh link.");

    const mark = game.x === key ? "X" : game.o === key ? "O" : "";
    if (!mark) return fail("Both seats in this room are taken.");

    if (
      action === "move" &&
      game.o &&
      !result(game.board) &&
      whoseTurn(game.board) === mark &&
      Number.isInteger(cell) &&
      cell >= 0 &&
      cell < 9 &&
      game.board[cell] === "-"
    ) {
      const next =
        game.board.slice(0, cell) + mark + game.board.slice(cell + 1);
      await db
        .prepare("UPDATE games SET board=? WHERE id=? AND board=?")
        .bind(next, room, game.board)
        .run();
      game = await read();
    }

    return Response.json({
      mark,
      board: game.board,
      ready: Boolean(game.o),
      turn: whoseTurn(game.board),
      end: result(game.board),
    });
  } catch {
    return fail(
      "Could not reach the game database. Check the DB binding or try again later.",
    );
  }
}
export function gamePage(four) {
  return `<!doctype html>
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
<body class="${four ? "four" : "three"}">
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
        button.dataset.mark = square === "-" ? (pendingInk?.cell === i ? pendingInk.mark : "") : square;
        button.dataset.color = button.dataset.mark === (data.blueO ? 'O':'X') ? 'blue':'orange';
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
      window.shelfResult?.(data.round, !data.end ? null : data.end==="draw" ? "Draw!" : discColor(data.end,data)+" wins!");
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
    button.dataset.mark = ink.mark;
    setTimeout(() => {
      if (pendingInk !== ink) return;
      pendingInk = null;
      button.dataset.mark = state.board[cell] === '-' ? '' : state.board[cell];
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
</html>`;
}
