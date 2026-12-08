import test from "node:test";
import assert from "node:assert/strict";
import { pinpoint } from "../src/games/pinpoint.js";
import { bridges, connected } from "../src/games/bridgewrights.js";
import { quoridor, legalWall, moves } from "../src/games/quoridor-sprint.js";
import { lantern } from "../src/games/last-lantern.js";
import { putt, stroke } from "../src/games/ricochet-putt.js";
const start = (rule) => ({ ...rule.initial(), turn: 0, winner: null });
test("Pinpoint hides a solo pin, resolves ties, and awards the third win", () => {
  const s = start(pinpoint);
  for (let r = 0; r < 4; r++) {
    assert.ok(pinpoint.move(s, 0, "pin", s.spot));
    assert.equal(pinpoint.view(s, 1).reveal, null);
    assert.ok(pinpoint.move(s, 1, "pin", r === 0 ? s.spot : [0, 0]));
    if (r < 3) {
      assert.equal(s.winner, null);
      for (const p of [1, 0]) assert.ok(pinpoint.move(s, p, "next"));
    }
  }
  assert.equal(s.winner, 0);
  assert.deepEqual(s.points, [3, 0]);
});
test("Shared bridges can complete the opposing docks; mismatched ports break the path", () => {
  const s = start(bridges);
  for (const cell of [10, 11, 12, 13]) s.tiles[cell] = 1;
  s.turn = 1;
  assert.ok(bridges.move(s, 1, "place", [14, 1]));
  assert.equal(s.winner, 0);
  s.tiles[12] = 0;
  assert.equal(connected(s.tiles, 0), false);
  const t = start(bridges);
  for (const [i, v] of [
    [2, 0],
    [7, 0],
    [12, 2],
    [13, 4],
    [18, 5],
    [17, 3],
    [22, 0],
  ])
    t.tiles[i] = v;
  assert.equal(connected(t.tiles, 1), true);
});
test("Sprint walls preserve routes and cannot overlap or cross; blocked jumps allow side steps", () => {
  const s = start(quoridor);
  s.pawns = [0, 22];
  s.walls = [0];
  assert.equal(legalWall(s, 16), false);
  assert.equal(legalWall(s, 1), false);
  s.pawns = [1, 22];
  s.walls = [0, 17];
  assert.equal(legalWall(s, 16), false);
  s.pawns = [7, 12];
  s.walls = [];
  assert.ok(moves(s, 0).includes(17));
  s.walls = [9];
  assert.ok(moves(s, 0).includes(11));
  assert.ok(moves(s, 0).includes(13));
  assert.ok(!moves(s, 0).includes(17));
  s.pawns = [18, 20];
  s.walls = [];
  assert.ok(quoridor.move(s, 0, "walk", 23));
  assert.equal(s.winner, 0);
});
test("Sprint rejects the final wall around a pawn even without a physical overlap", () => {
  const s = start(quoridor);
  s.pawns = [0, 22];
  s.walls = [1, 16];
  assert.equal(legalWall(s, 4), false);
});
test("Last Lantern awards the opponent of the player who empties the last row", () => {
  const s = start(lantern);
  assert.equal(lantern.move(s, 1, "take", [0, 3]), false);
  for (const [p, row, n] of [
    [0, 0, 3],
    [1, 1, 5],
    [0, 2, 7],
  ])
    assert.ok(lantern.move(s, p, "take", [row, n]));
  assert.equal(s.winner, 1);
});
test("Putt banks off rails, waits for both players and totals three holes", () => {
  const s = start(putt),
    course = putt.view(s).course;
  const bank = stroke(
    { ...course, rails: [[40, 0, 44, 100]] },
    course.tee,
    [100, 0],
  );
  assert.ok(bank.track.some(([x], i) => i && x < bank.track[i - 1][0]));
  assert.equal(bank.sunk, false);
  for (let hole = 0; hole < 3; hole++) {
    const { cup } = putt.view(s).course;
    // Finish each hole from the lip to exercise the same end-of-hole transition.
    s.balls = [0, 1].map(() => [cup[0] - 5, cup[1]]);
    for (let i = 0; i < 2; i++) {
      assert.ok(putt.move(s, s.turn, "putt", [50, 0]));
      if (i === 0) assert.equal(s.hole, hole);
    }
  }
  assert.deepEqual(s.totals, [3, 3]);
  assert.equal(s.winner, "draw");
});
