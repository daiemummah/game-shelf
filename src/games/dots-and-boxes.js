// Horizontal edges are 0–11, vertical edges are 12–23.
const borders = (i) => {
  const r = Math.floor(i / 3),
    c = i % 3;
  return [r * 3 + c, (r + 1) * 3 + c, 12 + r * 4 + c, 13 + r * 4 + c];
};
export const boxes = {
  initial: () => ({ edges: Array(24).fill(null), boxes: Array(9).fill(null) }),
  move(s, p, a, v) {
    if (
      a !== "line" ||
      p !== s.turn ||
      !Number.isInteger(v) ||
      s.edges[v] !== null
    )
      return false;
    s.edges[v] = p;
    let count = 0;
    s.boxes.forEach((owner, i) => {
      if (owner === null && borders(i).every((n) => s.edges[n] !== null)) {
        s.boxes[i] = p;
        count++;
      }
    });
    if (!count) s.turn = 1 - p;
    if (!s.boxes.includes(null))
      s.winner = Number(s.boxes.filter((n) => n === 1).length >= 5);
    return true;
  },
  view: ({ edges, boxes }) => ({ edges, boxes }),
};
