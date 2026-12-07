import { experienceScript, experienceStyles } from "./experience.js";
const styles = `[hidden] {
  display: none !important;
}
button,
a,
input {
  touch-action: manipulation;
}
button:focus-visible,
a:focus-visible,
input:focus-visible {
  outline: 3px solid #337fc0;
  outline-offset: 3px;
}
#soundSwitch {
  font: 650 14px system-ui;
  background: #fffaf1;
  color: #254138;
  border: 1px solid #acb5a6;
  border-radius: 99px;
  min-height: 40px;
  padding: 6px 16px;
  cursor: pointer;
  margin-left: auto;
}
.standSound {
  display: block;
  margin: 8px 12px 0 auto;
}
button:enabled:active,
.card:active {
  transform: translateY(1px);
}
#again,
#start:not([hidden]),
#stop,
#switchGame {
  border-radius: 12px;
  min-height: 42px;
}
#again {
  background: var(--ink, var(--accent, #20483a));
  color: white;
  border: 0;
  padding: 10px 18px;
  font: 700 16px system-ui;
  cursor: pointer;
}
.tile.face {
  animation: turntile 0.18s ease-out;
}
.disc[data-color="blue"],
.disc[data-color="orange"] {
  animation: land 0.2s ease-out;
}
.tile.Blue,
.tile.Orange {
  box-shadow: inset 0 0 0 2px #fff9;
}
.sq.target:after {
  border-width: 3px;
}
.sq.selected {
  z-index: 1;
}
#board button:focus-visible,
.sq:focus-visible {
  z-index: 2;
  outline-offset: -3px;
}
#board button,
#tiles button {
  transition:
    background-color 0.14s,
    box-shadow 0.14s;
}
.panel {
  box-shadow: 0 6px 24px #40361810;
}
.target {
  font-variant-numeric: tabular-nums;
}
#arena {
  border: 1px solid #c7c7b8;
}
body.embedded {
  margin: 0 auto;
  padding: 16px 10px;
  box-sizing: border-box;
}
body.embedded h1 {
  margin-top: 8px;
}
.room b {
  font-weight: 700;
}
@keyframes land {
  from {
    transform: translateY(-14%) scale(0.94);
    opacity: 0.5;
  }
  to {
    transform: none;
    opacity: 1;
  }
}
@keyframes turntile {
  from {
    transform: rotateY(45deg);
  }
  to {
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  *,
  *:before,
  *:after {
    animation-duration: 0.001ms !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
body.shelfHome {
  background: #f7f4e9;
  color: #1f342f;
}
.shelfHome header,
.shelfHome main {
  width: min(1130px, 92%);
}
.shelfHome header {
  height: 68px;
  font-size: 19px;
}
.shelfHome main {
  padding: 34px 0 60px;
}
.shelfHome h1 {
  font-size: clamp(48px, 6.8vw, 82px);
  margin: 0 0 22px;
}
.shelfHome .room {
  background: #e4edde;
  padding: 16px 20px;
  border-radius: 16px;
}
.shelfHome .library {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.shelfHome .card {
  display: flex;
  flex-flow: column;
  min-height: 0;
  background: #fffdf7;
  box-shadow: 0 3px 0 #d8d7c9;
  transition:
    transform 0.18s,
    box-shadow 0.18s;
}
.shelfHome .card:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 16px #18383119;
}
.shelfHome .details {
  box-sizing: border-box;
  width: 100%;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.shelfHome .details p {
  font-size: 15px;
  margin: 8px 0 16px;
  max-width: 42ch;
}
.shelfHome h2 {
  font-size: clamp(29px, 3vw, 42px);
}
.shelfHome .play {
  margin-top: auto;
  font-size: 14px;
}
.shelfHome .cover {
  box-sizing: border-box;
  position: relative;
  height: 165px;
  min-height: 165px;
  flex: none;
  width: 100%;
  padding: 15px;
  background-size: 14px 14px;
}
.shelfHome .tiles {
  width: 123px;
  gap: 3px;
}
.shelfHome .tiles i {
  font-size: 27px;
}
.shelfHome .mini-four {
  width: 150px;
}
.cover.discs {
  background-color: #253d61;
}
.cover.chess {
  background-color: #66527a;
}
.cover.memory {
  background-color: #a3523c;
}
.cover.clock {
  background-color: #32656d;
}
.pairart,
.chessart,
.dial {
  position: relative;
  filter: drop-shadow(2px 6px 2px #152c2940);
}
.pairart {
  display: flex;
  gap: 5px;
  transform: rotate(-8deg);
}
.pairart i {
  background: #fff0ce;
  border: 4px double #aa593e;
  border-radius: 7px;
  font: 54px Georgia;
  padding: 7px;
  color: #b34928;
}
.pairart i + i {
  transform: rotate(17deg);
  color: #864477;
}
.chessart {
  background: repeating-conic-gradient(#f7e5ba 0 25%, #bda5bd 0 50%) 0 0/36px
    36px;
  width: 108px;
  height: 108px;
  transform: rotate(-8deg);
  border: 5px solid #fff1d4;
  border-radius: 5px;
  display: grid;
  place-items: center;
}
.chessart i {
  font: 85px/1 Georgia;
  color: #343149;
  text-shadow: 1px 1px 0 white;
}
.dial {
  width: 92px;
  height: 92px;
  border: 7px solid #edb56e;
  border-radius: 50%;
  background: repeating-conic-gradient(#46534c 0 2deg, #fff2cd 2deg 30deg);
  transform: rotate(10deg);
}
.dial:before {
  content: "";
  position: absolute;
  inset: 7px;
  background: #fff2cd;
  border-radius: 50%;
}
.dial:after {
  content: "";
  position: absolute;
  width: 22px;
  height: 10px;
  top: -16px;
  left: 28px;
  border-radius: 3px;
  background: #edb56e;
}
.dial i {
  position: absolute;
  bottom: 50%;
  left: 50%;
  width: 4px;
  height: 27px;
  background: #9c4130;
  transform-origin: bottom;
  transform: rotate(44deg);
  border-radius: 4px;
}
.shareRow input {
  width: 0;
  min-width: 100px;
}
.shelfHome.playing #sharing {
  display: none;
}
.shelfHome.playing main {
  padding-top: 14px;
}
.shelfHome.playing .room {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
}
.shelfHome.playing #overall,
.shelfHome.playing #switchGame {
  margin: 0;
}
.shelfHome.playing #roomStatus {
  display: none;
}
.shelfHome.playing #switchGame {
  margin-left: auto;
}
.shelfHome.playing #sharing.invited {
  display: block;
}
.shelfHome .library a h2 {
  white-space: normal;
}
@media (max-width: 880px) {
  .shelfHome .library {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 530px) {
  .shelfHome .library {
    grid-template-columns: 1fr;
  }
  .shelfHome .card {
    display: grid;
    grid-template-columns: 32% 1fr;
  }
  .shelfHome .cover {
    height: 100%;
    min-height: 148px;
    padding: 10px;
  }
  .shelfHome .details {
    padding: 14px;
  }
  .shelfHome .tiles {
    width: 85%;
  }
  .shelfHome .tiles i {
    font-size: 16px;
  }
  .shelfHome .mini-four {
    width: 100%;
    padding: 4px;
    gap: 2px;
  }
  .pairart,
  .chessart,
  .dial {
    scale: 0.76;
  }
  .shelfHome h2 {
    font-size: 28px;
  }
  .shelfHome .details p {
    margin: 5px 0 11px;
  }
  .shelfHome .room {
    padding: 12px;
  }
  .shelfHome .details small {
    font-size: 12px;
  }
  .shelfHome.playing #switchGame {
    margin-left: 0;
  }
  .shelfHome .cover.memory .pairart {
    scale: 0.6;
  }
}
.shelfHome.playing .room:has(#shareDisclosure[open]) {
  align-items: flex-start;
}
#shareDisclosure {
  margin: 0;
}
#shareDisclosure summary {
  color: #31584f;
  cursor: pointer;
  font-size: 14px;
  font-weight: 650;
}
#shareDisclosure[open] .shareRow {
  margin-top: 6px;
}
.shelfHome.playing #sharing {
  display: block;
}
.shelfHome.playing #sharing label {
  display: none;
}
`;
const script = `(function () {
  let ctx,
    enabled = localStorage.getItem("gameShelfSound") !== "off",
    toggle;
  const embedded =
    window !== parent && new URLSearchParams(location.search).has("shelf");
  function unlock() {
    if (!enabled) return;
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (C) {
        ctx ||= new C();
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
      }
    } catch {}
  }
  function play(kind) {
    if (!enabled || document.hidden || !ctx || ctx.state !== "running") return;
    const tones = {
      move: [370],
      flip: [560],
      pair: [440, 660],
      finish: [440, 554, 660],
      start: [390],
      stop: [275],
      tap: [320],
    };
    (tones[kind] || tones.tap).forEach((f, i) => {
      const t = ctx.currentTime + 0.095 * i,
        o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.04, t + 0.08);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.045, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.12);
    });
  }
  if (!embedded) window.unlockShelfAudio = unlock;
  else {
    const activate = () => {
      try {
        parent.unlockShelfAudio?.();
      } catch {}
    };
    document.addEventListener("pointerdown", activate, { passive: true });
    document.addEventListener("keydown", activate);
  }
  window.shelfCue = (kind) => {
    if (embedded) parent.postMessage({ shelfCue: kind }, location.origin);
    else play(kind);
  };
  if (!embedded) {
    document.addEventListener("pointerdown", unlock, { passive: true });
    document.addEventListener("keydown", unlock);
    window.addEventListener("message", (e) => {
      if (
        e.origin === location.origin &&
        e.source === document.getElementById("arena")?.contentWindow &&
        ["move", "flip", "pair", "finish", "start", "stop"].includes(
          e.data?.shelfCue,
        )
      )
        play(e.data.shelfCue);
    });
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (embedded) {
      const wrap = document.querySelector("main");
      if (wrap) {
        const fit = () =>
          parent.postMessage(
            {
              shelfHeight: Math.ceil(wrap.getBoundingClientRect().bottom + 24),
            },
            location.origin,
          );
        new ResizeObserver(fit).observe(wrap);
        fit();
      }
      return;
    }
    const head = document.querySelector("header");
    toggle = document.createElement("button");
    toggle.id = "soundSwitch";
    if (!head) toggle.className = "standSound";
    function label() {
      toggle.textContent = enabled ? "♪ Sound on" : "♪ Sound off";
      toggle.setAttribute("aria-pressed", String(enabled));
    }
    label();
    toggle.onclick = () => {
      enabled = !enabled;
      localStorage.setItem("gameShelfSound", enabled ? "on" : "off");
      label();
      if (enabled) {
        unlock();
        if (ctx)
          ctx
            .resume()
            .then(() => play("pair"))
            .catch(() => {});
      }
    };
    if (head) head.append(toggle);
    else document.body.prepend(toggle);
    if (head) {
      document.body.classList.add("shelfHome");
      window.addEventListener("message", (e) => {
        const a = document.getElementById("arena");
        if (
          e.origin === location.origin &&
          e.source === a.contentWindow &&
          Number.isFinite(e.data?.shelfHeight)
        )
          a.style.height =
            Math.max(320, Math.min(1600, e.data.shelfHeight)) + "px";
      });
    }
    document.addEventListener("click", (e) => {
      if (e.target.closest(".card,#enter,#switchGame")) play("tap");
    });
  });
})();
`;
export function finishPage(html) {
  return html.replace(
    /<\/style\s*>/i,
    () => styles + experienceStyles + "</style><script>" + script + "\n" + experienceScript + "</script>",
  );
}
