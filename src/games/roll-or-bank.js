export const dice = {
  initial: () => ({ totals: [0, 0], turns: [0, 0], pot: 0, last: null }),
  move(s, p, a) {
    if (
      p !== s.turn ||
      !["roll", "bank"].includes(a) ||
      (a === "bank" && !s.pot)
    )
      return false;
    if (a === "roll") {
      const value = 1 + Math.floor(Math.random() * 6);
      s.last = { p, value };
      if (value !== 1) {
        s.pot += value;
        return true;
      }
    } else {
      s.last = { p, bank: s.pot };
      s.totals[p] += s.pot;
    }
    s.pot = 0;
    s.turns[p]++;
    s.turn = 1 - p;
    if (s.turns.every((n) => n === 5))
      s.winner =
        s.totals[0] === s.totals[1]
          ? "draw"
          : Number(s.totals[1] > s.totals[0]);
    return true;
  },
  view: ({ totals, turns, pot, last }) => ({ totals, turns, pot, last }),
};
