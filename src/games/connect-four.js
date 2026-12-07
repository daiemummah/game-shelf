export function fourInARow(board) {
  for (let row = 0; row < 6; row++)
    for (let col = 0; col < 7; col++) {
      const start = row * 7 + col;
      if (board[start] === "-") continue;
      for (const [dy, dx] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1],
      ]) {
        const y = row + 3 * dy,
          x = col + 3 * dx;
        if (y >= 6 || x < 0 || x >= 7) continue;
        const cells = [0, 1, 2, 3].map((n) => start + n * (7 * dy + dx));
        if (cells.every((i) => board[i] === board[start])) return cells;
      }
    }
  return [];
}
export function landing(board, column) {
  if (!Number.isInteger(column) || column < 0 || column > 6) return -1;
  for (let i = 35 + column; i >= 0; i -= 7) if (board[i] === "-") return i;
  return -1;
}
