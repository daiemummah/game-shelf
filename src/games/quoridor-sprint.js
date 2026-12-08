// A wall spans two cell edges and is anchored at one of sixteen intersections.
function barriers(walls) {
  const edges = new Set();
  for (const w of walls) {
    const x = w % 4,
      y = Math.floor((w % 16) / 4),
      a = x + 5 * y;
    if (w < 16) {
      edges.add(a + ":" + (a + 5));
      edges.add(a + 1 + ":" + (a + 6));
    } else {
      edges.add(a + ":" + (a + 1));
      edges.add(a + 5 + ":" + (a + 6));
    }
  }
  return edges;
}
function step(a, dx, dy, b) {
  const x = (a % 5) + dx,
    y = Math.floor(a / 5) + dy,
    n = y * 5 + x;
  return x >= 0 &&
    x < 5 &&
    y >= 0 &&
    y < 5 &&
    !b.has(Math.min(a, n) + ":" + Math.max(a, n))
    ? n
    : null;
}
const dirs = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const goal = (p, n) => Math.floor(n / 5) === (p === 0 ? 4 : 0);
function path(p, start, b) {
  const seen = new Set([start]);
  for (const a of seen) {
    if (goal(p, a)) return true;
    for (const [dx, dy] of dirs) {
      const n = step(a, dx, dy, b);
      if (n !== null) seen.add(n);
    }
  }
  return false;
}
export function legalWall(s, w) {
  if (!Number.isInteger(w) || w < 0 || w >= 32) return false;
  const x = w % 4,
    y = Math.floor((w % 16) / 4);
  if (
    s.walls.some(
      (v) =>
        v % 16 === w % 16 ||
        (v < 16 === w < 16 &&
          (w < 16
            ? Math.floor((v % 16) / 4) === y && Math.abs((v % 4) - x) === 1
            : v % 4 === x && Math.abs(Math.floor((v % 16) / 4) - y) === 1)),
    )
  )
    return false;
  const b = barriers([...s.walls, w]);
  return s.pawns.every((a, p) => path(p, a, b));
}
export function moves(s, p) {
  const b = barriers(s.walls),
    out = new Set();
  for (const [dx, dy] of dirs) {
    const n = step(s.pawns[p], dx, dy, b);
    if (n === null) continue;
    if (n !== s.pawns[1 - p]) out.add(n);
    else {
      const beyond = step(n, dx, dy, b);
      if (beyond !== null) out.add(beyond);
      else
        for (const sign of [-1, 1]) {
          const side = step(n, dy * sign, dx * sign, b);
          if (side !== null) out.add(side);
        }
    }
  }
  return [...out];
}
export const quoridor = {
  initial: () => ({ pawns: [2, 22], walls: [], left: [4, 4] }),
  move(s, p, a, v) {
    if (p !== s.turn) return false;
    if (a === "walk" && moves(s, p).includes(v)) {
      s.pawns[p] = v;
      if (goal(p, v)) s.winner = p;
    } else if (a === "wall" && s.left[p] > 0 && legalWall(s, v)) {
      s.walls.push(v);
      s.left[p]--;
    } else return false;
    s.turn = 1 - p;
    return true;
  },
  view(s, p) {
    return {
      pawns: s.pawns,
      walls: s.walls,
      left: s.left,
      moves: moves(s, p),
      slots:
        s.turn === p && s.left[p] && s.winner === null
          ? Array.from({ length: 32 }, (_, i) => i).filter((i) =>
              legalWall(s, i),
            )
          : [],
    };
  },
};
