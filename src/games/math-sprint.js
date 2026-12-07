export function questionDeck() {
  const deck = [];
  const rnd = (n) => 1 + Math.floor(Math.random() * n);
  while (deck.length < 9) {
    let x = rnd(12),
      y = rnd(12),
      op = ["+", "−", "×", "÷"][deck.length % 4];
    if (op === "÷") x *= y;
    if (op === "−" && x < y) [x, y] = [y, x];
    const label = x + " " + op + " " + y;
    if (!deck.some((q) => q.label === label))
      deck.push({
        label,
        answer:
          op === "+" ? x + y : op === "−" ? x - y : op === "×" ? x * y : x / y,
      });
  }
  return deck;
}
