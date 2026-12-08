const tile = () => Math.floor(Math.random() * 4);
export const pattern = {
  initial: () => ({
    sequence: Array.from({ length: 3 }, tile),
    answers: {},
    last: null,
  }),
  move(s, p, a, v) {
    if (
      a !== "repeat" ||
      s.answers[p] !== undefined ||
      !Array.isArray(v) ||
      v.length !== s.sequence.length ||
      !v.every((n) => Number.isInteger(n) && n >= 0 && n < 4)
    )
      return false;
    const miss = v.findIndex((n, i) => n !== s.sequence[i]);
    s.answers[p] = miss < 0 ? v.length : miss;
    if (s.answers[0] !== undefined && s.answers[1] !== undefined) {
      s.last = [s.answers[0], s.answers[1]];
      if (s.last.every((n) => n === v.length)) {
        s.sequence.push(tile());
        s.answers = {};
      } else
        s.winner =
          s.last[0] === s.last[1] ? "draw" : Number(s.last[1] > s.last[0]);
    }
    return true;
  },
  view(s, p) {
    return {
      sequence: s.sequence,
      locked: s.answers[p] !== undefined,
      last: s.last,
    };
  },
};
