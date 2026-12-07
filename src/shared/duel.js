import { questionDeck } from "../games/math-sprint.js";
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
  };
}
export async function duelAction(db, request) {
  const { room, key, action, round, index, attempt, value, elapsed } =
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
    if (action === "again" && p.ended && round === row.round) {
      p = newDuel(math);
      advance = 1;
      changed = true;
    } else if (
      action === "pick" &&
      !p.ended &&
      round === row.round &&
      index === p.index &&
      attempt === p.attempt &&
      p.picks[seat] === undefined
    ) {
      if (math) {
        if (
          !Number.isSafeInteger(elapsed) ||
          elapsed < 0 ||
          value !== p.deck[p.index].answer
        )
          return fail("Try that calculation again.");
        p.picks[seat] = elapsed;
      } else {
        if (!validHand(value)) return fail("Choose a hand.");
        p.picks[seat] = value;
      }
      changed = true;
      const { blue, orange } = p.picks;
      if (blue !== undefined && orange !== undefined) {
        const who =
          blue === orange
            ? null
            : (math ? blue < orange : blueBeatsOrange(blue, orange))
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
        } else p.ended = true;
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
      question: math && !p.ended ? p.deck[p.index].label : null,
    });
  }
  return fail("Please try again.");
}

function duelClient() {
  const el = (id) => document.getElementById(id),
    room = location.hash.slice(1),
    key = localStorage.getItem("player"),
    cap = (t) => t[0].toUpperCase() + t.slice(1);
  let state = null,
    serial = 0,
    writing = false,
    stamp = 0,
    token = "",
    pending = null;
  function render(d) {
    state = d;
    const next = [room, d.round, d.index, d.attempt].join("/"),
      fresh = next !== token;
    token = next;
    el("meta").textContent = "Round " + d.round + " · You are " + cap(d.seat);
    document.body.dataset.seat = d.seat;
    el("points").textContent = d.math
      ? "Question points · Blue " +
        d.points.blue +
        " — " +
        d.points.orange +
        " Orange"
      : "";
    el("again").hidden = !d.ended;
    el("hands").hidden = d.math || d.locked || d.ended;
    el("calc").hidden = !d.math || d.locked || d.ended;
    const last = d.last;
    el("result").textContent = last
      ? (d.math ? "Question " + (last.index + 1) + " · " : "") +
        "Blue " +
        last.blue +
        (d.math ? " ms" : "") +
        " · Orange " +
        last.orange +
        (d.math ? " ms" : "") +
        " · " +
        (last.who
          ? cap(last.who) + " wins" + (d.math ? " the question." : ".")
          : "Tie.")
      : "";
    el("msg").textContent = d.ended
      ? last.who
        ? cap(last.who) + " wins one room point!"
        : "Tie! Play again for another round."
      : d.locked
        ? "Locked in. Waiting for your friend…"
        : d.math
          ? "Question " + (d.index + 1) + " of 9 · First to five wins."
          : "Choose your hand. Both hands are revealed together.";
    if (d.math && fresh && !d.ended && !d.locked) {
      stamp = 0;
      el("question").textContent = "";
      el("answer").value = "";
      el("hint").textContent = "";
      requestAnimationFrame(() => {
        if (token !== next) return;
        el("question").textContent = d.question;
        el("answer").focus();
        const stored = Number(sessionStorage.getItem(next));
        stamp = stored || performance.timeOrigin + performance.now();
        if (!stored) sessionStorage.setItem(next, String(stamp));
      });
    }
    if (d.ended && fresh && typeof shelfCue === "function") shelfCue("finish");
  }
  async function sync(command) {
    if (writing) return;
    const payload = command || { action: "read" },
      write = payload.action !== "read",
      id = ++serial;
    if (write) writing = true;
    try {
      const response = await fetch("/duel-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room, key, ...payload }),
      });
      const d = await response.json();
      if (id !== serial) return;
      if (d.error) {
        pending = null;
        el("hint").textContent = d.error;
        return;
      }
      if (write) pending = null;
      render(d);
    } catch {
      el("msg").textContent = "Reconnecting…";
    } finally {
      if (write) writing = false;
    }
  }
  function send(action, value, elapsed) {
    if (!state || writing || pending) return;
    pending = {
      action,
      value,
      elapsed,
      round: state.round,
      index: state.index,
      attempt: state.attempt,
    };
    sync(pending);
  }
  for (const button of el("hands").querySelectorAll("button"))
    button.onclick = () => send("pick", button.textContent);
  el("calc").onsubmit = (e) => {
    e.preventDefault();
    if (!stamp || !state || state.locked) return;
    const elapsed = Math.max(
      0,
      Math.round(performance.timeOrigin + performance.now() - stamp),
    );
    const [a, op, b] = state.question.split(" "),
      x = Number(a),
      y = Number(b),
      right =
        op === "+" ? x + y : op === "−" ? x - y : op === "×" ? x * y : x / y;
    const answer = el("answer");
    if (!answer.value.trim() || Number(answer.value) !== right) {
      el("hint").textContent = "Try again. Your timer is still running.";
      answer.select();
      return;
    }
    el("hint").textContent = "";
    send("pick", right, elapsed);
  };
  el("again").onclick = () => send("again");
  async function watch() {
    if (!document.hidden) await sync(pending);
    setTimeout(watch, 550);
  }
  if (room && key) watch();
  else el("msg").textContent = "Open this game from your shared room.";
}
export function duelPage(path) {
  const math = path === "/math-sprint",
    title = math ? "Math Sprint" : "Rock Paper Scissors";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>*{box-sizing:border-box}body{margin:0;color:#213931;background:#f7f4ea;font:17px/1.45 system-ui;--ink:#21538c}body[data-seat=orange]{--ink:#894014}main{max-width:620px;margin:auto;padding:22px 14px}h1{font:bold clamp(36px,6vw,56px)/1 Georgia;margin:.3em 0}#meta{font-weight:700;color:var(--ink)}section{padding:20px;border:1px solid #c9ccbc;background:#fffdf7;border-radius:16px}button,input{font:inherit;border-radius:10px;padding:12px}button{background:var(--ink);color:white;border:0;font-weight:700;cursor:pointer}#hands{display:flex;flex-wrap:wrap;gap:8px}#hands button{flex:1}#question{font:700 44px Georgia;display:block;margin:10px 0}input{width:8em;border:1px solid #8c998d}p:empty{display:none}#result{font-weight:600}</style><main><div id="meta"></div><h1>${title}</h1><p id="points"></p><section><p role="status" id="msg">Opening room…</p><p id="result"></p><div id="hands" hidden><button>Rock</button><button>Paper</button><button>Scissors</button></div><form id="calc" hidden><label for="answer" id="question"></label><input id="answer" aria-label="Your answer" inputmode="numeric" autocomplete="off" enterkeyhint="done" required> <button>Submit</button></form><p role="status" id="hint"></p><button id="again" hidden>Play again</button></section></main><script>(${duelClient.toString()})()</script></html>`;
}
