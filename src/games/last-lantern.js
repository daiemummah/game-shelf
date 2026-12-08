export const lantern = {
  initial: () => ({ rows: [3, 5, 7], last: null }),
  move(s, p, a, v) {
    if (p !== s.turn || a !== "take" || !Array.isArray(v)) return false;
    const [row, n] = v;
    if (
      !Number.isInteger(row) ||
      row < 0 ||
      row > 2 ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > s.rows[row]
    )
      return false;
    s.rows[row] -= n;
    s.last = { row, n, p };
    s.turn = 1 - p;
    if (s.rows.every((x) => x === 0)) s.winner = 1 - p;
    return true;
  },
  view: ({ rows, last }) => ({ rows, last }),
};
