import {angleGuesser} from "../games/angle-guesser.js";
import { pinpoint } from "../games/pinpoint.js";
import { bridges } from "../games/bridgewrights.js";
import { quoridor } from "../games/quoridor-sprint.js";
import { lantern } from "../games/last-lantern.js";
import { putt } from "../games/ricochet-putt.js";
import { battleship } from "../games/mini-battleship.js";
import { boxes } from "../games/dots-and-boxes.js";
import { codebreaker } from "../games/codebreaker-duel.js";
import { dice } from "../games/roll-or-bank.js";
import { treasure } from "../games/treasure-split.js";
import { pattern } from "../games/pattern-relay.js";
const rules = {
  e: angleGuesser,
  f: pinpoint,
  j: bridges,
  q: quoridor,
  l: lantern,
  a: putt,
  b: battleship,
  d: boxes,
  u: codebreaker,
  g: dice,
  i: treasure,
  p: pattern,
};
export async function tableAction(db, request) {
  const { room, key, action, value, round, sequence } = await request.json();
  const rule =
    typeof room === "string" &&
    /^[a-z]-[a-f0-9-]{36}$/.test(room) &&
    rules[room[0]];
  if (!rule) return Response.json({ error: "Open this game from your room." });
  for (let retry = 0; retry < 6; retry++) {
    const row = await db
      .prepare("SELECT * FROM series WHERE id=?")
      .bind(room)
      .first();
    if (!row || !key || ![row.blue, row.orange].includes(key))
      return Response.json({ error: "Join the room first." });
    const p = Number(row.orange === key);
    const s = row.board
      ? JSON.parse(row.board)
      : {
          ...rule.initial(),
          turn: Number(row.blueO),
          winner: null,
          sequenceNumber: [0, 0],
        };
    let dirty = !row.board;
    if (
      action !== "read" &&
      round === row.round &&
      sequence === s.sequenceNumber[p] &&
      s.winner === null
    ) {
      if (!rule.move(s, p, action, value))
        return Response.json({ error: "That move is unavailable." });
      s.sequenceNumber[p]++;
      dirty = true;
    }
    if (dirty) {
      await db
        .prepare(
          "UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?",
        )
        .bind(
          JSON.stringify(s),
          Number(s.winner === 0),
          Number(s.winner === 1),
          room,
          row.round,
          row.board,
        )
        .run();
      continue;
    }
    return Response.json({
      p,
      round: row.round,
      sequenceNumber: s.sequenceNumber[p],
      turn: s.turn,
      winner: s.winner,
      ...rule.view(s, p),
    });
  }
  return Response.json({ error: "Please try again." });
}
