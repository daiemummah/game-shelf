function memoryDeal() {
  const deck = Array.from({ length: 30 }, (_, i) => i % 15),
    random = crypto.getRandomValues(new Uint32Array(30));
  for (let i = 29; i > 0; i--) {
    const j = random[i] % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return {
    deck,
    owners: Array(30).fill(null),
    turn: random[0] % 2 ? "Blue" : "Orange",
    open: [],
    until: 0,
    rev: 0,
    winner: null,
  };
}
export async function memoryAction(db, request) {
  const { room, key, round, rev, action, tile } = await request.json();
  if (typeof room !== "string" || !/^m-[a-f0-9-]{36}$/.test(room))
    return Response.json({ error: "Open Tile Match from your room." });
  for (let retry = 0; retry < 5; retry++) {
    const row = await db
      .prepare("SELECT * FROM series WHERE id=?")
      .bind(room)
      .first();
    if (!row || !key || (row.blue !== key && row.orange !== key))
      return Response.json({ error: "Join your room to play." });
    const you = row.blue === key ? "Blue" : "Orange",
      p = row.board ? JSON.parse(row.board) : memoryDeal();
    let changed = !row.board,
      win = null;
    if (action === "again" && p.winner && round === row.round) {
      await db
        .prepare(
          "UPDATE series SET board=?,round=round+1 WHERE id=? AND round=? AND board=?",
        )
        .bind(JSON.stringify(memoryDeal()), room, round, row.board)
        .run();
      continue;
    }
    if (p.until && Date.now() >= p.until) {
      p.open = [];
      p.until = 0;
      p.turn = p.turn === "Blue" ? "Orange" : "Blue";
      p.rev++;
      changed = true;
    } else if (
      action === "flip" &&
      round === row.round &&
      rev === p.rev &&
      !p.until &&
      !p.winner &&
      p.turn === you &&
      Number.isInteger(tile) &&
      tile >= 0 &&
      tile < 30 &&
      !p.owners[tile] &&
      !p.open.includes(tile)
    ) {
      p.open.push(tile);
      p.rev++;
      changed = true;
      if (p.open.length === 2) {
        const [a, b] = p.open;
        if (p.deck[a] === p.deck[b]) {
          p.owners[a] = p.owners[b] = you;
          p.open = [];
          if (p.owners.filter((owner) => owner === you).length === 16) {
            p.winner = win = you;
          } else p.turn = you === "Blue" ? "Orange" : "Blue";
        } else p.until = Date.now() + 1800;
      }
    }
    if (changed) {
      await db
        .prepare(
          "UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?",
        )
        .bind(
          JSON.stringify(p),
          Number(win === "Blue"),
          Number(win === "Orange"),
          room,
          row.round,
          row.board,
        )
        .run();
      continue;
    }
    return Response.json({
      you,
      round: row.round,
      rev: p.rev,
      turn: p.turn,
      open: p.open,
      winner: p.winner,
      locked: !!p.until,
      owners: p.owners,
      pictures: p.deck.map((pic, i) =>
        p.owners[i] || p.open.includes(i) ? pic : null,
      ),
    });
  }
  return Response.json({ error: "Please try again." });
}
export const memoryPage = `<!doctype html>
<html lang="en"
  ><meta charset="utf-8" /><meta
    name="viewport"
    content="width=device-width,initial-scale=1"
  /><title>Tile Match</title
  ><style>
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      background: var(--tint, #faf7ee);
      color: #203735;
      font: 16px system-ui;
    }
    main {
      max-width: 510px;
      padding: clamp(12px, 3vw, 24px);
      margin: auto;
    }
    h1 {
      font: 700 clamp(32px, 8vw, 46px) Georgia;
      margin: 0.12em 0;
    }
    p {
      margin: 0.55em 0;
    }
    #status {
      padding: 8px;
      border-left: 4px solid var(--ink);
      background: #fff9;
    }
    #scores {
      display: flex;
      gap: 8px;
      margin: 10px 0;
    }
    #scores span {
      flex: 1;
      padding: 8px;
      border-radius: 8px;
      font-weight: 650;
    }
    .Blue {
      color: #194d92;
      background: #deebff;
    }
    .Orange {
      color: #903a09;
      background: #ffe2c9;
    }
    #tiles {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 5px;
    }
    .tile {
      position: relative;
      aspect-ratio: 1;
      border: 1px solid #345a54;
      border-radius: 9px;
      background: repeating-linear-gradient(45deg, #27584f, #27584f 5px, #2d6158 5px, #2d6158 7px);
      color: #fff;
      font: 600 16px system-ui;
      cursor: pointer;
    }
    .tile:disabled {
      opacity: 1;
      cursor: default;
    }
    .tile.face {
      background: #fffaf0;
      color: #273e36;
      font-size: clamp(22px, 7vw, 39px);
      border: 2px solid var(--ink);
    }
    .tile.Blue {
      background: #dceaff;
      border-color: #215496;
    }
    .tile.Orange {
      background: #ffdfc2;
      border-color: #a44914;
    }
    .tile:focus-visible {
      outline: 3px solid #9d761b;
      outline-offset: 1px;
    }
    #again {
      margin: 12px 0;
      padding: 8px 18px;
      font: inherit;
    }
    a {
      color: #215446;
    }</style
  ><main
    ><span id="meta"></span><h1>Tile Match</h1
    ><p>Flip two tiles per turn. Find eight matching pairs to win.</p
    ><div id="scores" hidden
      ><span class="Blue" id="blue"></span><span class="Orange" id="orange"></span></div
    ><p id="status" role="status">Opening board…</p><div id="tiles" aria-label="Memory board"></div
    ><button id="again" hidden>Play again</button
    ><a href="/" id="home" hidden>Open Game Shelf</a></main
  ><script>
    const pictures = [
      "🐳",
      "🍓",
      "🚲",
      "🌻",
      "🦋",
      "🍕",
      "🚀",
      "🐸",
      "🎸",
      "🌈",
      "🐢",
      "🍋",
      "⚽",
      "🦊",
      "⛵",
    ];
    const names = [
      "Whale",
      "Strawberry",
      "Bicycle",
      "Sunflower",
      "Butterfly",
      "Pizza",
      "Rocket",
      "Frog",
      "Guitar",
      "Rainbow",
      "Turtle",
      "Lemon",
      "Football",
      "Fox",
      "Sailboat",
    ];
    const el = (id) => document.getElementById(id),
      room = location.hash.slice(1),
      key = localStorage.getItem("player");
    let s,
      working = false;
    function paint() {
      let color = s.winner || s.turn;
      document.body.style.setProperty("--ink", color === "Blue" ? "#215496" : "#9a420d");
      document.body.style.setProperty("--tint", color === "Blue" ? "#eaf2ff" : "#fff0df");
      el("meta").textContent = "Round " + s.round + " · You are " + s.you;
      el("scores").hidden = false;
      for (const col of ["Blue", "Orange"])
        el(col.toLowerCase()).textContent =
          col + " · " + s.owners.filter((x) => x === col).length / 2 + " / 8";
      el("status").textContent = s.winner
        ? s.winner + " wins with 8 pairs!"
        : s.locked
          ? "Remember these pictures. The tiles will turn back over."
          : s.turn === s.you
            ? "Your turn. Flip " + (s.open.length ? "one more tile." : "two tiles.")
            : s.turn + " is choosing.";
      el("again").hidden = !s.winner;window.shelfResult?.(s.round,s.winner ? s.winner+" wins!" : null,s.winner ? "Eight matching pairs." : "");
      [...el("tiles").children].forEach((b, i) => {
        const pic = s.pictures[i],
          owner = s.owners[i];
        b.textContent = pic == null ? i + 1 : pictures[pic];
        b.setAttribute(
          "aria-label",
          "Tile " +
            (i + 1) +
            ", " +
            (pic == null ? "hidden" : names[pic] + (owner ? ", " + owner + " pair" : "")),
        );
        b.className = "tile" + (pic != null ? " face" : "") + (owner ? " " + owner : "");
        b.disabled = working || !!s.winner || s.locked || s.turn !== s.you || pic != null;
      });
    }
    async function send(action, tile) {
      const write = action !== "read";
      if (write && working) return;
      if (write) {
        working = true;
        paint();
      }
      try {
        const reply = await fetch("/memory-action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room, key, action, tile, round: s?.round, rev: s?.rev }),
        });
        const d = await reply.json();
        if (d.error) throw Error(d.error);
        if (!s || d.round > s.round || (d.round === s.round && d.rev >= s.rev)) {
          if (s && s.round === d.round && d.rev > s.rev) {
            if (d.winner) shelfCue("finish");
            else if (d.owners.some((p, i) => p && !s.owners[i])) shelfCue("pair");
            else if (d.open.length > s.open.length) shelfCue("flip");
          }
          s = d;
          paint();
        }
      } catch (e) {
        el("status").textContent = "Could not sync the board. Retrying…";
      } finally {
        if (write) {
          working = false;
          if (s) paint();
        }
      }
    }
    for (let i = 0; i < 30; i++) {
      const b = document.createElement("button");
      b.className = "tile";
      b.textContent = i + 1;
      b.disabled = true;
      b.onclick = () => send("flip", i);
      el("tiles").append(b);
    }
    el("again").onclick = () => send("again");
    async function watch() {
      if (!document.hidden && !working) await send("read");
      setTimeout(watch, s?.winner ? 850 : 300);
    }
    if (room && key) watch();
    else {
      el("home").hidden = false;
      el("status").textContent = "Join a Game Shelf room and choose Tile Match.";
    }
  </script></html
>
`;
