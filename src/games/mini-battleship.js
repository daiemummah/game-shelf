const lengths = [3, 2, 2];
const validCell = (n) => Number.isInteger(n) && n >= 0 && n < 36;
function validFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== 3) return false;
  const all = ships.flat();
  return (
    new Set(all).size === 7 &&
    ships.every((ship, i) => {
      if (
        !Array.isArray(ship) ||
        ship.length !== lengths[i] ||
        !ship.every(validCell)
      )
        return false;
      const cells = [...ship].sort((a, b) => a - b);
      return (
        cells.every((v, j) => v === cells[0] + 6 * j) ||
        (Math.floor(cells[0] / 6) === Math.floor(cells.at(-1) / 6) &&
          cells.every((v, j) => v === cells[0] + j))
      );
    })
  );
}
export const battleship = {
  initial: () => ({ fleets: {}, shots: [[], []] }),
  move(s, p, a, v) {
    if (a === "place" && !s.fleets[p] && validFleet(v)) {
      s.fleets[p] = v;
      return true;
    }
    if (
      a !== "fire" ||
      s.turn !== p ||
      !s.fleets[0] ||
      !s.fleets[1] ||
      !validCell(v) ||
      s.shots[p].includes(v)
    )
      return false;
    s.shots[p].push(v);
    if (s.fleets[1 - p].flat().every((n) => s.shots[p].includes(n)))
      s.winner = p;
    s.turn = 1 - p;
    return true;
  },
  view(s, p) {
    const fleet = s.fleets[1 - p] || [];
    return {
      fleet: s.fleets[p],
      ready: !!s.fleets[0] && !!s.fleets[1],
      incoming: s.shots[1 - p],
      shots: s.shots[p].map((cell) => ({
        cell,
        hit: fleet.flat().includes(cell),
      })),
      sunk: fleet.filter((ship) => ship.every((c) => s.shots[p].includes(c)))
        .length,
    };
  },
};
