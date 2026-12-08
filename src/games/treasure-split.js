export const treasure = {
  initial: () => ({ bids: {} }),
  move(s, p, a, v) {
    if (
      a !== "allocate" ||
      s.bids[p] ||
      !Array.isArray(v) ||
      v.length !== 3 ||
      !v.every((n) => Number.isInteger(n) && n >= 0) ||
      v.reduce((x, y) => x + y, 0) !== 10
    )
      return false;
    s.bids[p] = v;
    if (s.bids[0] && s.bids[1]) {
      const delta = s.bids[0].reduce(
        (sum, n, i) => sum + Math.sign(n - s.bids[1][i]),
        0,
      );
      s.winner = delta === 0 ? "draw" : Number(delta < 0);
    }
    return true;
  },
  view(s, p) {
    return {
      locked: !!s.bids[p],
      bids: s.winner === null ? undefined : s.bids,
    };
  },
};
