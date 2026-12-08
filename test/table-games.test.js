import test from "node:test";
import assert from "node:assert/strict";
import { battleship } from "../src/games/mini-battleship.js";
import { boxes } from "../src/games/dots-and-boxes.js";
import { codebreaker, clues } from "../src/games/codebreaker-duel.js";
import { dice } from "../src/games/roll-or-bank.js";
import { treasure } from "../src/games/treasure-split.js";
import { pattern } from "../src/games/pattern-relay.js";
const start = (rule) => ({ ...rule.initial(), turn: 0, winner: null });
test("fleets are hidden and only legal, new shots count", () => {
  const s = start(battleship),
    fleet = [
      [0, 1, 2],
      [6, 7],
      [12, 13],
    ];
  assert.equal(
    battleship.move(s, 0, "place", [
      [5, 6, 7],
      [8, 9],
      [10, 11],
    ]),
    false,
  );
  for (const p of [0, 1]) assert.ok(battleship.move(s, p, "place", fleet));
  assert.deepEqual(battleship.view(s, 1).shots, []);
  for (const [i, cell] of fleet.flat().entries()) {
    assert.ok(battleship.move(s, 0, "fire", cell));
    if (i < 6) assert.ok(battleship.move(s, 1, "fire", 35 - i));
  }
  assert.equal(s.winner, 0);
  assert.equal(battleship.view(s, 0).sunk, 3);
});
test("a line claims both neighboring boxes and earns another turn", () => {
  const s = start(boxes);
  for (const i of [0, 1, 3, 4, 12, 14])
    assert.ok(boxes.move(s, s.turn, "line", i));
  const player = s.turn;
  assert.ok(boxes.move(s, player, "line", 13));
  assert.equal(s.turn, player);
  assert.deepEqual(s.boxes.slice(0, 2), [player, player]);
  for (let i = 0; i < 24; i++)
    if (s.edges[i] === null) assert.ok(boxes.move(s, s.turn, "line", i));
  assert.ok([0, 1].includes(s.winner));
});
test("code guesses stay private until both have guessed; duplicates score once", () => {
  assert.deepEqual(clues([1, 1, 2, 2], [1, 2, 1, 1]), { exact: 1, near: 2 });
  const s = start(codebreaker);
  for (const p of [0, 1]) codebreaker.move(s, p, "code", [p, p, p, p]);
  codebreaker.move(s, 0, "guess", [1, 1, 1, 1]);
  assert.equal(codebreaker.view(s, 1).log.length, 0);
  codebreaker.move(s, 1, "guess", [0, 0, 0, 0]);
  assert.equal(s.winner, "draw");
});
test("banking on the last turn awards the higher total", () => {
  const s = start(dice);
  Object.assign(s, { turn: 1, turns: [5, 4], totals: [18, 10], pot: 9 });
  assert.equal(dice.move(s, 0, "bank"), false);
  assert.ok(dice.move(s, 1, "bank"));
  assert.equal(s.winner, 1);
});
test("coins stay hidden until both legal allocations arrive", () => {
  const s = start(treasure);
  assert.equal(treasure.move(s, 1, "allocate", [1, 2, 3]), false);
  treasure.move(s, 0, "allocate", [4, 4, 2]);
  assert.equal(treasure.view(s, 1).bids, undefined);
  treasure.move(s, 1, "allocate", [3, 3, 4]);
  assert.equal(s.winner, 0);
});
test("perfect patterns grow; accuracy decides independently of submission order", () => {
  const s = start(pattern);
  for (const p of [1, 0]) pattern.move(s, p, "repeat", [...s.sequence]);
  assert.equal(s.sequence.length, 4);
  const wrong = [...s.sequence];
  wrong[3] = (wrong[3] + 1) % 4;
  pattern.move(s, 0, "repeat", wrong);
  pattern.move(s, 1, "repeat", [...s.sequence]);
  assert.equal(s.winner, 1);
});
