export const timerPage = `<!doctype html>
<html lang="en"
  ><meta charset="utf-8" /><meta
    name="viewport"
    content="width=device-width,initial-scale=1"
  /><title>Time Guess</title
  ><style>
    * {
      box-sizing: border-box;
    }
    body {
      --ink: #194d92;
      --paper: #eaf2ff;
      margin: 0;
      color: #1e3338;
      background: var(--paper);
      font: 17px/1.5 system-ui;
    }
    body.orange {
      --ink: #914110;
      --paper: #fff0dd;
    }
    main {
      max-width: 580px;
      margin: auto;
      padding: clamp(16px, 4vw, 36px);
    }
    h1 {
      font: 700 clamp(38px, 8vw, 58px) / 1 Georgia;
      margin: 0.25em 0;
    }
    #meta {
      color: var(--ink);
      font-weight: 700;
    }
    .panel {
      background: #fffaf1;
      border: 1px solid #c3cbbf;
      padding: clamp(15px, 4vw, 30px);
      border-radius: 16px;
    }
    .target {
      font: 700 clamp(32px, 8vw, 54px) / 1.15 Georgia;
      margin: 0.12em 0 0.4em;
    }
    .label {
      font-size: 0.9em;
      font-weight: 650;
    }
    button {
      font: 700 1.08em system-ui;
      background: var(--ink);
      color: white;
      border: 0;
      padding: 0.7em 1.4em;
      border-radius: 12px;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.55;
    }
    #cards {
      display: grid;
      gap: 8px;
      margin: 14px 0;
    }
    .result {
      border-radius: 10px;
      padding: 12px;
    }
    .blue {
      background: #dfecff;
      color: #173c77;
    }
    .orangeCard {
      background: #ffe5cf;
      color: #783309;
    }
    .result strong {
      display: block;
    }
    .result span {
      font-variant-numeric: tabular-nums;
    }
    #msg {
      min-height: 1.5em;
    }
    a {
      color: var(--ink);
    }</style
  ><main
    ><div id="meta"></div><h1>Time Guess</h1
    ><p>Start your stopwatch, count silently, and stop when you think you’ve reached the target.</p
    ><section class="panel"
      ><span class="label">Target time</span><div class="target" id="target">—</div
      ><p id="msg" role="status">Opening room…</p><button id="start" hidden>Start</button>
      <button id="stop" hidden>Stop</button><div id="cards"></div
      ><button id="again" hidden>Play again</button
      ><a id="home" href="/" hidden>Open Game Shelf</a></section
    ></main
  ><script>
    const $ = (id) => document.getElementById(id),
      room = location.hash.slice(1),
      key = localStorage.getItem("player"),
      clock = () => window.shelfClock.now();
    let state,
      local = {},
      busy = false,
      queuedAgain = false;
    const saveKey = () => "time-guess:" + room + ":" + state.round;
    function save() {
      sessionStorage.setItem(saveKey(), JSON.stringify(local));
    }
    const seconds = (ms) => (ms / 1000).toFixed(3) + " s";
    function paint() {
      const d = state;
      if (!d) return;
      const ended = !!d.results,
        running = local.start != null && local.elapsed == null && !d.submitted,
        locked = d.submitted || local.elapsed != null;
      document.body.className = d.seat === "orange" ? "orange" : "";
      $("meta").textContent =
        "Round " + d.round + " · You are " + (d.seat === "blue" ? "Blue" : "Orange");
      $("target").textContent = seconds(d.target);
      $("start").hidden = ended || locked || running;
      $("stop").hidden = ended || locked || !running;
      $("again").hidden = !ended;
      $("cards").replaceChildren();
      if (!ended) {window.shelfResult?.(d.round,null);
        $("msg").textContent = d.submitted
          ? "Time locked in. Waiting for your friend."
          : locked
            ? "Saving your stop…"
            : running
              ? "Stop when you think you’ve reached the target."
              : "Start whenever you’re ready.";
        return;
      }
      const errors = ["blue", "orange"].map((s) => Math.abs(d.results[s] - d.target));
      $("msg").textContent =
        errors[0] === errors[1]
          ? "Tie — equally close!"
          : (errors[0] < errors[1] ? "Blue" : "Orange") + " wins!";
      window.shelfResult?.(d.round,$("msg").textContent,"Blue: "+d.results.blue+" ms · Orange: "+d.results.orange+" ms");
      for (const seat of ["blue", "orange"]) {
        const ms = d.results[seat],
          diff = ms - d.target,
          pct = Math.max(0, 100 - (100 * Math.abs(diff)) / d.target);
        const card = document.createElement("div");
        card.className = "result " + (seat === "blue" ? "blue" : "orangeCard");
        const name = document.createElement("strong");
        name.textContent =
          (seat === "blue" ? "Blue" : "Orange") +
          (d.seat === seat ? " (you)" : "") +
          " · " +
          seconds(ms);
        const detail = document.createElement("span");
        detail.textContent =
          (diff === 0
            ? "Exactly on target"
            : seconds(Math.abs(diff)) + (diff < 0 ? " early" : " late")) +
          " · " +
          pct.toFixed(2) +
          "% accuracy";
        card.append(name, detail);
        $("cards").append(card);
      }
    }
    async function update(action = "read") {
      if (busy) {
        if (action === "again") queuedAgain = true;
        return;
      }
      busy = true;
      try {
        const reply = await fetch("/time-action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room, key, action, round: state?.round, elapsed: local.elapsed }),
        });
        const next = await reply.json();
        if (next.error) throw Error(next.error);
        if (state && state.round === next.round && !state.results && next.results)
          shelfCue("finish");
        const prev = state?.round;
        state = next;
        if (prev !== next.round) local = JSON.parse(sessionStorage.getItem(saveKey()) || "{}");
        paint();
      } catch (e) {
        $("msg").textContent = e.message + " Reconnecting…";
      } finally {
        busy = false;
        if (queuedAgain) {
          queuedAgain = false;
          if (state?.results) update("again");
        }
      }
    }
    $("start").onclick = () => {
      if (!state || local.start != null || state.submitted) return;
      local.start = clock();
      shelfCue("start");
      save();
      paint();
    };
    $("stop").onclick = (event) => {
      if (local.start == null || local.elapsed != null) return;
      local.elapsed = window.shelfClock.elapsed(local.start,event);
      shelfCue("stop");
      save();
      paint();
      update("stop");
    };
    $("again").onclick = () => update("again");
    async function watch() {
      if (!document.hidden)
        await update(local.elapsed != null && state && !state.submitted ? "stop" : "read");
      setTimeout(watch, 650);
    }
    if (room && key) watch();
    else {
      $("home").hidden = false;
      $("msg").textContent = "Join a shared room to play.";
    }
  </script></html
>
`;
