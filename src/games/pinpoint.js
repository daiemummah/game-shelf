const target = () => [0, 1].map(() => 100 + Math.floor(Math.random() * 801));
export const pinpoint = {
  initial: () => ({
    spot: target(),
    pins: [null, null],
    points: [0, 0],
    reveal: null,
    hand: 1,
    ready: [false, false],
  }),
  move(s, p, a, v) {
    if (a === "next" && s.reveal && !s.ready[p]) {
      s.ready[p] = true;
      if (s.ready.every(Boolean)) {
        s.spot = target();
        s.hand++;
        s.pins = [null, null];
        s.ready = [false, false];
        s.reveal = null;
      }
      return true;
    }
    if (
      a !== "pin" ||
      s.reveal ||
      s.pins[p] ||
      !Array.isArray(v) ||
      v.length !== 2 ||
      !v.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000)
    )
      return false;
    s.pins[p] = v;
    if (s.pins.every(Boolean)) {
      const errors = s.pins.map(
        ([x, y]) => (x - s.spot[0]) ** 2 + (y - s.spot[1]) ** 2,
      );
      const winner =
        errors[0] === errors[1] ? null : Number(errors[1] < errors[0]);
      s.reveal = { pins: s.pins, errors: errors.map(Math.sqrt), winner };
      if (winner !== null && ++s.points[winner] === 3) s.winner = winner;
    }
    return true;
  },
  view(s, p) {
    return {
      spot: s.spot,
      hand: s.hand,
      points: s.points,
      reveal: s.reveal,
      locked: !!s.pins[p],
      ready: s.ready[p],
    };
  },
};
