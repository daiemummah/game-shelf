const radians = Math.PI / 180;
export const angleGuesser = {
  initial() {
    const degrees = 10 + Math.floor(Math.random() * 161);
    const rotation = Math.random() * Math.PI * 2;
    const rays = [rotation, rotation + degrees * radians].map(a =>
      [Math.cos(a), Math.sin(a)].map(n => +n.toFixed(5)));
    return { degrees, rays, guesses: [null, null] };
  },
  move(s, p, action, value) {
    if (action !== "guess" || s.guesses[p] !== null || !Number.isInteger(value) || value < 0 || value > 180) return false;
    s.guesses[p] = value;
    if (s.guesses.every(n => n !== null)) {
      const [blue, orange] = s.guesses.map(n => Math.abs(n - s.degrees));
      s.winner = blue === orange ? "draw" : Number(orange < blue);
    }
    return true;
  },
  view(s, p) {
    const result = s.winner === null ? null : {
      degrees: s.degrees,
      players: s.guesses.map(guess => {
        const off = Math.abs(s.degrees - guess);
        return { guess, off, accuracy: Math.max(0, Math.round(1000 * (1 - off / s.degrees)) / 10) };
      })
    };
    return { rays: s.rays, locked: s.guesses[p] !== null, result };
  }
};
