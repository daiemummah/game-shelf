// Ports are north, east, south and west. Each tile carries exactly one bridge.
const ports = [
  [0, 2],
  [1, 3],
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
];
export function connected(board, p) {
  let cell = p === 0 ? 10 : 2,
    entry = p === 0 ? 3 : 0;
  const seen = new Set();
  while (!seen.has(cell)) {
    seen.add(cell);
    const ends = ports[board[cell]];
    if (!ends || !ends.includes(entry)) return false;
    const exit = ends.find((n) => n !== entry);
    if (
      (p === 0 && cell === 14 && exit === 1) ||
      (p === 1 && cell === 22 && exit === 2)
    )
      return true;
    const x = (cell % 5) + [0, 1, 0, -1][exit],
      y = Math.floor(cell / 5) + [-1, 0, 1, 0][exit];
    if (x < 0 || x > 4 || y < 0 || y > 4) return false;
    cell = 5 * y + x;
    entry = (exit + 2) % 4;
  }
  return false;
}
export const bridges = {
  initial: () => ({ tiles: Array(25).fill(null) }),
  move(s, p, a, v) {
    if (a !== "place" || s.turn !== p || !Array.isArray(v)) return false;
    const [cell, tile] = v;
    if (
      !Number.isInteger(cell) ||
      s.tiles[cell] !== null ||
      !Number.isInteger(tile) ||
      tile < 0 ||
      tile > 5
    )
      return false;
    s.tiles[cell] = tile;
    if (connected(s.tiles, 0)) s.winner = 0;
    else if (connected(s.tiles, 1)) s.winner = 1;
    else if (!s.tiles.includes(null)) s.winner = "draw";
    s.turn = 1 - p;
    return true;
  },
  view: ({ tiles }) => ({ tiles }),
};
