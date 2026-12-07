export const reactionPage = `<!doctype html>
<html lang="en"
  ><meta name="viewport" content="width=device-width,initial-scale=1" /><meta
    charset="utf-8"
  /><title>Reaction Race</title
  ><style>
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      background: #faf6eb;
      color: #213831;
      font: 17px/1.45 system-ui;
    }
    main {
      width: min(94%, 590px);
      margin: auto;
      padding: 22px 5px;
    }
    h1 {
      font: bold clamp(35px, 6vw, 54px) / 1.1 Georgia;
      margin: 0.15em 0;
    }
    #meta {
      font-weight: 700;
      color: #194c90;
    }
    #pad {
      width: 100%;
      min-height: clamp(185px, 34vh, 340px);
      font: 700 clamp(29px, 5vw, 50px) Georgia;
      border: 0;
      border-radius: 18px;
      color: white;
      background: #334b45;
      user-select: none;
      touch-action: manipulation;
    }
    #pad:disabled {
      opacity: 1;
    }
    body[data-phase="wait"] #pad {
      background: #873e37;
    }
    body[data-phase="go"],
    body[data-phase="go"] #pad {
      background: #127342;
    }
    body[data-phase="go"] main {
      color: white;
    }
    body[data-phase="go"] #meta {
      color: white !important;
    }
    body[data-phase="go"] #pad {
      outline: 3px solid white;
      outline-offset: -6px;
    }
    .results {
      display: flex;
      gap: 8px;
      margin: 12px 0;
    }
    .results span {
      flex: 1;
      border-radius: 10px;
      padding: 12px;
      background: #daeaff;
      color: #174883;
      font-weight: bold;
    }
    .results span + span {
      background: #ffe4cc;
      color: #85390d;
    }
    #again {
      padding: 10px 20px;
    }
    button {
      cursor: pointer;
    }
    button:disabled {
      cursor: default;
    }</style
  ><main
    ><div id="meta"></div><h1>Reaction Race</h1><p id="msg" role="status">Opening room…</p
    ><button id="pad" disabled>Ready</button
    ><div id="results" class="results" hidden><span id="blue"></span><span id="orange"></span></div
    ><button hidden id="again">Play again</button
    ><a id="home" hidden href="/">Open Game Shelf</a></main
  ><script>
    const el = (id) => document.getElementById(id),
      pad = el("pad"),
      room = location.hash.slice(1),
      key = localStorage.getItem("player");
    let s,
      phase = "idle",
      goAt = 0,
      alarm = 0,
      frame = 0,
      writing = false,
      pending = null;
    function cancel() {
      clearTimeout(alarm);
      cancelAnimationFrame(frame);
    }
    function panel(p, label, msg, enabled) {
      phase = p;
      document.body.dataset.phase = p;
      pad.textContent = label;
      pad.disabled = !enabled;
      el("msg").textContent = msg;
    }
    function arm(early = false) {
      cancel();
      panel(
        "wait",
        "Wait for green",
        early
          ? "Too soon! Wait for the next green signal."
          : "Tap as soon as the panel turns green.",
        true,
      );
      if (document.hidden) return;
      alarm = setTimeout(
        () => {
          frame = window.shelfClock.paint((onset) => {
            if (document.hidden || phase !== "wait") return;
            panel("go", "Tap now!", "Green! Tap now.", true);
            goAt = onset;
          });
        },
        early ? 2000 + Math.random() * 2800 : s.delay,
      );
    }
    function render(d) {
      if (s && d.round < s.round) return;
      const fresh = !s || s.round !== d.round;
      if (fresh) {
        cancel();
        phase = "idle";
        pending = null;
      }
      s = d;
      el("meta").textContent =
        "Round " + d.round + " · You are " + (d.seat === "blue" ? "Blue" : "Orange");
      el("meta").style.color = d.seat === "blue" ? "#194c90" : "#994015";
      el("results").hidden = el("again").hidden = !d.results;
      pad.hidden = !!d.results;
      if(!d.results)window.shelfResult?.(d.round,null);
      if (d.results?.falseStart) {
        cancel();
        const loser = d.results.falseStart;
        panel(
          "end",
          "",
          "False start! " + (loser === "blue" ? "Orange" : "Blue") + " wins one room point.",
          false,
        );
        el("blue").textContent = "Blue · " + (loser === "blue" ? "Too early" : "Winner");
        el("orange").textContent = "Orange · " + (loser === "orange" ? "Too early" : "Winner");window.shelfResult?.(d.round,el("msg").textContent);
      } else if (d.results) {
        cancel();
        const { blue, orange } = d.results;
        const first = phase !== "end";
        panel(
          "end",
          "",
          "" +
            (blue === orange
              ? "Tie! No room point."
              : (blue < orange ? "Blue" : "Orange") + " wins one room point!"),
          false,
        );
        el("blue").textContent = "Blue · " + blue + " ms";
        el("orange").textContent = "Orange · " + orange + " ms";
        if (first) shelfCue("finish");
        window.shelfResult?.(d.round,el('msg').textContent,el('blue').textContent+' · '+el('orange').textContent);
      } else if (d.submitted || pending !== null) {
        cancel();
        panel(
          "locked",
          "Time locked",
          d.submitted ? "Waiting for the other result." : "Saving your time…",
          false,
        );
      } else if (!d.ready)
        panel(
          "idle",
          "Ready",
          "Both players choose Ready. An early tap gives your friend the point.",
          true,
        );
      else if (!d.armed) panel("waiting", "Ready", "Waiting for your friend to get ready.", false);
      else if (phase !== "wait" && phase !== "go") arm();
    }
    async function update(action = "read") {
      const write = action !== "read";
      if (writing) return;
      if (write) writing = true;
      const round = s?.round;
      try {
        const res = await fetch("/reaction-action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room, key, round, action, elapsed: pending }),
        });
        const d = await res.json();
        if (d.error) throw Error(d.error);
        if (
          !write &&
          (writing ||
            (s?.round === d.round &&
              ((s.ready && !d.ready) ||
                (s.armed && !d.armed) ||
                (s.submitted && !d.submitted) ||
                (s.results && !d.results))))
        )
          return;
        render(d);
      } catch {
        el("msg").textContent = "Connection interrupted. Reconnecting…";
      } finally {
        if (write) writing = false;
      }
    }
    function input(event) {
      if (!s || pad.disabled) return;
      if (phase === "idle") {
        update("ready");
        return;
      }
      if (phase === "wait") {
        cancel();
        pending = -1;
        panel("locked", "False start", "Recording the false start…", false);
        update("early");
        return;
      }
      if (phase === "go") {
        pending = window.shelfClock.elapsed(goAt,event);
        panel("locked", "Time locked", "Saving your time…", false);
        update("stop");
      }
    }
    pad.onpointerdown = (e) => {
      if (e.isPrimary && e.button === 0) {
        e.preventDefault();
        input(e);
      }
    };
    pad.onkeydown = (e) => {
      if ([" ", "Enter"].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) input(e);
      }
    };
    pad.onclick = (e) => {
      if (e.detail === 0 && !e.pointerType) input(e);
    };
    el("again").onclick = () => update("again");
    document.addEventListener("visibilitychange", () => {
      if (phase === "go" || phase === "wait") {
        cancel();
        phase = "paused";
        if (!document.hidden) arm();
      } else if (phase === "paused" && !document.hidden) arm();
    });
    async function watch() {
      if (!document.hidden)
        await update(
          pending !== null && s && !s.results && !s.submitted
            ? pending === -1
              ? "early"
              : "stop"
            : "read",
        );
      setTimeout(watch, 450);
    }
    if (room && key) watch();
    else {
      el("home").hidden = false;
      el("msg").textContent = "Choose Reaction Race in your shared room.";
    }
  </script></html
>
`;
