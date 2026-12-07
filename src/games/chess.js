import { Chess } from "../vendor/chess.js";
export async function chessAction(db, request) {
  const { room, key, action, round, version, move } = await request.json();
  if (typeof room !== "string" || !/^k-[a-f0-9-]{36}$/.test(room))
    return Response.json({ error: "Open chess from your shared room." });
  const read = () =>
    db.prepare("SELECT * FROM series WHERE id=?").bind(room).first();
  let row = await read();
  if (!row || (row.blue !== key && row.orange !== key))
    return Response.json({ error: "Join your shared room to play." });
  const blue = row.blue === key;
  function unpack() {
    return row.board
      ? JSON.parse(row.board)
      : { n: 0, fen: null, seen: {}, end: "" };
  }
  let pos = unpack();
  if (action === "read" && round === row.round && version === pos.n)
    return Response.json({ same: true });
  let game = new Chess(pos.fen || undefined);
  const positionKey = () => {
    const fields = game.fen().split(" ").slice(0, 4);
    if (
      fields[3] !== "-" &&
      !game.moves({ verbose: true }).some((m) => m.flags.includes("e"))
    )
      fields[3] = "-";
    return fields.join(" ");
  };
  if (action === "again" && pos.end && row.round === round) {
    await db
      .prepare(
        "UPDATE series SET board='',round=round+1,blueO=? WHERE id=? AND round=? AND board=?",
      )
      .bind(
        crypto.getRandomValues(new Uint8Array(1))[0] % 2,
        room,
        row.round,
        row.board,
      )
      .run();
  } else if (["resign","drawOffer","drawAccept","drawDecline"].includes(action) && !pos.end && row.round===round && pos.n===version) {
    const seat=blue?"Blue":"Orange";
    let changed=false;
    if(action==="resign"){pos.end="resignation";pos.winner=blue?"Orange":"Blue";changed=true;}
    if(action==="drawOffer" && !pos.offer){pos.offer=seat;changed=true;}
    if((action==="drawAccept" || action==="drawDecline") && pos.offer && pos.offer!==seat){
      if(action==="drawAccept")pos.end="agreement";pos.offer=null;changed=true;
    }
    if(changed){
      pos.n++;
      await db.prepare("UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?")
        .bind(JSON.stringify(pos),Number(pos.winner==="Blue"),Number(pos.winner==="Orange"),room,round,row.board).run();
    }
  } else if (
    action === "move" &&
    !pos.end &&
    row.round === round &&
    pos.n === version &&
    (blue === !!row.blueO) === (game.turn() === "w") &&
    typeof move === "string" &&
    /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)
  ) {
    if (!pos.n) pos.seen[positionKey()] = 1;
    const previousFen=game.fen();
    const played = game.move({
      from: move.slice(0, 2),
      to: move.slice(2, 4),
      promotion: move[4],
    });
    if (played) {
      if (played.piece === "p" || played.captured) pos.seen = {};
      const sig = positionKey();
      pos.seen[sig] = (pos.seen[sig] || 0) + 1;
      const won = game.in_checkmate();
      pos.end = won
        ? "checkmate"
        : game.in_stalemate()
          ? "stalemate"
          : game.insufficient_material()
            ? "insufficient material"
            : pos.seen[sig] >= 3
              ? "threefold repetition"
              : Number(game.fen().split(" ")[4]) >= 100
                ? "fifty-move rule"
                : "";
      pos.history ||= [{fen:previousFen,san:pos.fen?"First recorded position":"Starting position"}];
      pos.fen = game.fen();
      pos.history.push({fen:pos.fen,san:played.san});
      pos.offer=null;
      pos.n++;
      pos.last = move;
      await db
        .prepare(
          "UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?",
        )
        .bind(
          JSON.stringify(pos),
          Number(won && blue),
          Number(won && !blue),
          room,
          row.round,
          row.board,
        )
        .run();
    }
  }
  if (action !== "read") {
    row = await read();
    pos = unpack();
    game = new Chess(pos.fen || undefined);
  }
  const legal = pos.end
    ? []
    : game
        .moves({ verbose: true })
        .map((m) => m.from + m.to + (m.promotion || ""));
  return Response.json({
    round: row.round,
    n: pos.n,
    side: blue === !!row.blueO ? "w" : "b",
    blueWhite: !!row.blueO,
    turn: game.turn(),
    check: game.in_check(),
    board: game.board().flat(),
    legal,
    end: pos.end,
    winner:pos.winner,offer:pos.offer,history:pos.end?(pos.history||[{fen:game.fen(),san:"Final position"}]):undefined,
    last: pos.last,
  });
}

export const chessPage = `<!doctype html>
<html lang="en"
  ><meta charset="utf-8" /><meta
    name="viewport"
    content="width=device-width,initial-scale=1"
  /><title>Chess</title
  ><style>
    * {
      box-sizing: border-box;
    }
    body {
      font: 17px system-ui;
      color: #1a3438;
      background: var(--wash, #f7f2e9);
      margin: 0;
      padding: clamp(12px, 3vw, 28px);
    }
    main {
      max-width: 530px;
      margin: auto;
    }
    h1 {
      font: bold 42px Georgia;
      margin: 0 0 10px;
    }
    #grid {
      display: grid;
      grid-template-columns: repeat(8, 1fr);
      border: 4px solid var(--accent, #37534f);
      border-radius: 6px;
      overflow: hidden;
    }
    .sq {
      position: relative;
      aspect-ratio: 1;
      padding: 0;
      min-width: 0;
      border: 0;
      color: #254557;
      background: #f9f5eb;
      font:
        clamp(23px, 6.2vw, 48px) / 1 "Segoe UI Symbol",
        serif;
    }
    .sq.dark {
      background: #aebeb2;
    }
    .sq[data-player="Blue"] {
      color: #123f88;
    }
    .sq[data-player="Orange"] {
      color: #913a07;
    }
    .sq.selected {
      box-shadow: inset 0 0 0 4px var(--accent);
    }
    .sq.target:after {
      content: "";
      position: absolute;
      inset: 31%;
      border: 3px solid var(--accent);
      border-radius: 50%;
      background: #fff6;
    }
    .sq.last {
      background: #e6d69a;
    }
    .sq:enabled {
      cursor: pointer;
    }
    .sq:disabled {
      opacity: 1;
    }
    .coord {
      position: absolute;
      left: 3px;
      bottom: 1px;
      font: 9px system-ui;
      color: #34433d;
    }
    #status {
      border-left: 5px solid var(--accent, #37534f);
      padding: 9px;
      margin: 9px 0;
      background: #fff9;
    }
    #promotion,
    #again {
      margin: 12px 0;
    }
    #promotion button,
    #again {
      font: inherit;
      padding: 7px 12px;
    }
    a {
      color: #245e52;
    }</style
  ><main
    ><h1>Chess</h1><p id="side"></p><p id="status" role="status">Opening board…</p
    ><div id="grid" aria-label="Chessboard"></div
    ><div id="promotion" hidden>Promote to <span></span></div
    ><div id="chessActions"><button id="resign">Resign</button> <button id="drawOffer">Offer draw</button> <span id="drawReply" hidden>Draw offered. <button id="drawAccept">Accept draw</button> <button id="drawDecline">Decline</button></span></div><div id="review" hidden><button id="prev">Previous move</button> <output id="ply"></output> <button id="next">Next move</button></div><button id="again" hidden>Play again</button
    ><a id="home" href="/" hidden>Open Game Shelf</a></main
  ><script>
    const el = (id) => document.getElementById(id),
      room = location.hash.slice(1),
      key = localStorage.getItem("player");
    const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" },
      icons = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
    let reviewAt=null;
    let s,
      selected = "",
      choices = [],
      busy = false;
    function color(side) {
      return (side === "w") === s.blueWhite ? "Blue" : "Orange";
    }
    function draw() {
      const me = color(s.side),
        mover = color(s.turn),
        winner = color(s.turn === "w" ? "b" : "w"),
        accent = s.end === "checkmate" ? winner : mover;
      document.body.style.setProperty("--accent", accent === "Blue" ? "#2455a1" : "#98400d");
      document.body.style.setProperty("--wash", accent === "Blue" ? "#eaf2ff" : "#fff0df");
      el("side").textContent =
        "Round " +
        s.round +
        " · You are " +
        me +
        " · Playing " +
        (s.side === "w" ? "White" : "Black");
      el("status").textContent = s.end
        ? s.end === "resignation" ? s.winner+" wins by resignation." : s.end === "checkmate"
          ? "Checkmate. " + winner + " wins!"
          : "Draw by " + s.end + "."
        : (s.check ? "Check. " : "") +
          mover +
          " to move." +
          (s.turn === s.side ? " Select a piece, then its destination." : "");
      el("again").hidden = !s.end;
      el("chessActions").hidden=!!s.end;
      el("drawOffer").disabled=!!s.offer;
      el("drawOffer").textContent=s.offer===me?"Draw offered":"Offer draw";
      el("drawReply").hidden=!s.offer||s.offer===me;
      el("review").hidden=!s.end;
      let shown=s.board;
      if(s.end && s.history?.length){
        const at=reviewAt??s.history.length-1;
        const entry=s.history[at];shown=[];
        for(const ch of entry.fen.split(" ")[0]){
          if(ch==="/")continue;
          if(ch>="1" && ch<="8")shown.push(...Array(Number(ch)).fill(null));
          else shown.push({type:ch.toLowerCase(),color:ch===ch.toUpperCase()?"w":"b"});
        }
        el("ply").textContent=at+"/"+(s.history.length-1)+" · "+entry.san;
        el("prev").disabled=at===0;el("next").disabled=at===s.history.length-1;
      }
      window.shelfResult?.(s.round,s.end?el("status").textContent:null);
      el("promotion").hidden = !choices.length;
      const focused = document.activeElement?.getAttribute("aria-label")?.split(" ")[0];
      el("grid").replaceChildren();
      for (let j = 0; j < 64; j++) {
        const i = s.side === "w" ? j : 63 - j,
          file = i % 8,
          rank = 8 - Math.floor(i / 8),
          square = "abcdefgh"[file] + rank,
          p = shown[i],
          b = document.createElement("button");
        b.className =
          "sq" +
          ((file + rank) % 2 ? " dark" : "") +
          (selected === square ? " selected" : "") +
          (selected && s.legal.some((m) => m.startsWith(selected + square)) ? " target" : "") +
          (reviewAt==null && s.last && [s.last.slice(0, 2), s.last.slice(2, 4)].includes(square) ? " last" : "");
        b.setAttribute(
          "aria-label",
          square + " " + (p ? color(p.color) + " " + names[p.type] : "empty"),
        );
        b.dataset.player = p ? color(p.color) : "";
        b.textContent = p ? icons[p.type] : "";
        if (j % 8 === 0 || j >= 56) {
          const label = document.createElement("small");
          label.className = "coord";
          label.textContent = (j % 8 === 0 ? rank : "") + (j >= 56 ? "abcdefgh"[file] : "");
          b.append(label);
        }
        b.disabled = !!s.end || s.turn !== s.side || busy;
        b.onclick = () => pick(square);
        el("grid").append(b);
      }
      if (focused)
        el("grid")
          .querySelector('[aria-label^="' + focused + ' "]')
          ?.focus({ preventScroll: true });
      const box = el("promotion").querySelector("span");
      box.replaceChildren();
      for (const m of choices) {
        const b = document.createElement("button");
        b.textContent = names[m[4]];
        b.onclick = () => send("move", m);
        box.append(b);
      }
    }
    function pick(square) {
      const matches = selected ? s.legal.filter((m) => m.startsWith(selected + square)) : [];
      if (matches.length === 1) {
        send("move", matches[0]);
        return;
      }
      choices = matches.length > 1 ? matches : [];
      if (!choices.length)
        selected = square !== selected && s.legal.some((m) => m.startsWith(square)) ? square : "";
      draw();
    }
    async function send(action, move) {
      if (action !== "read" && busy) return;
      if (action !== "read") busy = true;
      try {
        const res = await fetch("/chess-action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room, key, action, move, round: s?.round, version: s?.n }),
        });
        const data = await res.json();
        if (data.error) throw Error(data.error);
        if (
          !data.same &&
          (!s || data.round > s.round || (data.round === s.round && data.n >= s.n))
        ) {
          if (s && s.round === data.round && s.n !== data.n) shelfCue(data.end ? "finish" : "move");
          if (!s || s.round !== data.round || s.n !== data.n) {
            selected = "";
            choices = [];
          }
          if(s?.round!==data.round)reviewAt=null;
          s = data;
          draw();
        }
      } catch (e) {
        el("status").textContent = e.message;
      } finally {
        if (action !== "read") {
          busy = false;
          if (s) draw();
        }
      }
    }
    el("resign").onclick=()=>{if(confirm("Resign this game and give your opponent one room point?"))send("resign");};
    for(const action of ["drawOffer","drawAccept","drawDecline"])el(action).onclick=()=>send(action);
    el("prev").onclick=()=>{reviewAt=Math.max(0,(reviewAt??s.history.length-1)-1);draw();};
    el("next").onclick=()=>{reviewAt=Math.min(s.history.length-1,(reviewAt??0)+1);draw();};
    el("again").onclick = () => send("again");
    async function watchChess() {
      if (!document.hidden && !busy) await send("read");
      setTimeout(watchChess, 650);
    }
    if (room && key) watchChess();
    else {
      el("status").textContent = "Join a Game Shelf room and choose Chess to play.";
      el("home").hidden = false;
    }
  </script></html
>
`;
