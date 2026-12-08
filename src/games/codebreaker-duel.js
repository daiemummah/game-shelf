const valid = (v) =>
  Array.isArray(v) &&
  v.length === 4 &&
  v.every((n) => Number.isInteger(n) && n >= 0 && n < 6);
export function clues(code, guess) {
  const exact = guess.filter((n, i) => n === code[i]).length;
  let shared = 0;
  for (let n = 0; n < 6; n++)
    shared += Math.min(
      code.filter((x) => x === n).length,
      guess.filter((x) => x === n).length,
    );
  return { exact, near: shared - exact };
}
export const codebreaker = {
  initial: () => ({ codes: {}, pending: {}, log: [] }),
  move(s, p, a, v) {
    if (!valid(v)) return false;
    if (a === "code" && !s.codes[p]) {
      s.codes[p] = v;
      return true;
    }
    if (a !== "guess" || !s.codes[0] || !s.codes[1] || s.pending[p])
      return false;
    s.pending[p] = v;
    if (s.pending[0] && s.pending[1]) {
      const pair = [0, 1].map((i) => ({
        guess: s.pending[i],
        ...clues(s.codes[1 - i], s.pending[i]),
      }));
      s.log.push(pair);
      s.pending = {};
      if (pair.some((x) => x.exact === 4))
        s.winner =
          pair[0].exact === pair[1].exact
            ? "draw"
            : Number(pair[1].exact === 4);
    }
    return true;
  },
  view(s, p) {
    return {
      code: s.codes[p],
      ready: !!s.codes[0] && !!s.codes[1],
      locked: !!s.pending[p],
      log: s.log,
    };
  },
};
