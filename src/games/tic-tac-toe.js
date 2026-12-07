// The eight ways to get three squares in a row.
export const winningLines = [
  "012",
  "345",
  "678",
  "036",
  "147",
  "258",
  "048",
  "246",
];
export function ticTacToeResult(board) {
  for (const [a, b, c] of winningLines) {
    if (board[a] !== "-" && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return board.includes("-") ? "" : "draw";
}
export function whoseTurn(board) {
  const moves = board.replaceAll("-", "").length;
  return moves % 2 === 0 ? "X" : "O";
}
