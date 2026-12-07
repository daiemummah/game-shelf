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

export function answerOptions(answer, index) {
  const values = new Set([answer]);
  const offsets = [10, -10, 20, -20, 1, -1, 2, -2];
  const swap = (array) => { for(let i=array.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[array[i],array[j]]=[array[j],array[i]];}return array; };
  for(const offset of [...swap(offsets.slice(0,4)),...swap(offsets.slice(4))]){
    if(answer+offset>=0)values.add(answer+offset);
    if(values.size===4)break;
  }
  const equations=index%3===2;
  return swap([...values]).map(value=>{
    const delta=2+Math.floor(Math.random()*8);
    const label=equations?(value>=delta && Math.random()<.5?(value-delta)+" + "+delta:(value+delta)+" − "+delta):String(value);
    return {label,value};
  });
}
