import { ticTacToeResult } from "../games/tic-tac-toe.js";
import { fourInARow } from "../games/connect-four.js";
import { games } from "./catalog.js";
export const seriesSchema =
  "CREATE TABLE IF NOT EXISTS series (id TEXT PRIMARY KEY, blue TEXT, orange TEXT, board TEXT DEFAULT '---------', os TEXT, xs TEXT, offer TEXT, answer TEXT, round INTEGER DEFAULT 1, blueO INTEGER, blueWins INTEGER DEFAULT 0, orangeWins INTEGER DEFAULT 0, first TEXT DEFAULT 'O')";
function finished(game, board) {
  if (!board) return false;
  if (game.prefix === "r-") return !!ticTacToeResult(board);
  if (game.prefix === "c-")
    return !!fourInARow(board).length || !board.includes("-");
  const p = JSON.parse(board);
  if (["t-", "v-"].includes(game.prefix))
    return !!p.falseStart || (p.blue != null && p.orange != null);
  return !!(p.end || p.ended) || p.winner != null;
}
const initialized = new WeakMap();
export async function shelfRequest(db, request) {
  if (!initialized.has(db))
    initialized.set(
      db,
      Promise.all([
        db
          .prepare(
            "CREATE TABLE IF NOT EXISTS shelf_visits (room TEXT NOT NULL, match TEXT NOT NULL, PRIMARY KEY(room,match))",
          )
          .run(),
        db
          .prepare(
            "CREATE TABLE IF NOT EXISTS shelf_requests(room TEXT PRIMARY KEY, ticket TEXT NOT NULL, sender TEXT NOT NULL, kind TEXT NOT NULL)",
          )
          .run(),
        db
          .prepare(
            "CREATE TABLE IF NOT EXISTS shelf_browse(match TEXT, seat TEXT, closed INTEGER, PRIMARY KEY(match,seat))",
          )
          .run(),
      ]).catch((e) => {
        initialized.delete(db);
        throw e;
      }),
    );
  await initialized.get(db);
  let { action, id, key, game, revision, ticket } = await request.json();
  const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  if (!uuid.test(id) || !uuid.test(key))
    return Response.json({ error: "Invalid room link." });
  if (action === "create") {
    await db.prepare(seriesSchema).run();
    await db
      .prepare(
        "CREATE TABLE IF NOT EXISTS shelf_rooms(id TEXT PRIMARY KEY, host TEXT NOT NULL, guest TEXT, seed TEXT NOT NULL, game TEXT DEFAULT '', revision INTEGER DEFAULT 0)",
      )
      .run();
    await db
      .prepare("INSERT OR IGNORE INTO shelf_rooms(id,host,seed) VALUES(?,?,?)")
      .bind(id, key, crypto.randomUUID())
      .run();
  }
  const read = () =>
    db.prepare("SELECT * FROM shelf_rooms WHERE id=?").bind(id).first();
  let room = await read();
  if (!room)
    return Response.json({
      error: "Room not found. Check the invitation link.",
    });
  if (action === "join" && room.host !== key && !room.guest) {
    await db
      .prepare(
        "UPDATE shelf_rooms SET guest=? WHERE id=? AND guest IS NULL AND host<>?",
      )
      .bind(key, id, key)
      .run();
    room = await read();
  }
  if (key !== room.host && key !== room.guest)
    return Response.json({ error: "Both places are taken." });
  const requestRow = () =>
    db.prepare("SELECT * FROM shelf_requests WHERE room=?").bind(id).first();
  const seat = room.host === key ? "blue" : "orange";
  const activeGame = games.find((g) => g.url === room.game.split("|")[0]);
  const currentMatch =
    activeGame && (room.game.split("|")[1] || activeGame.prefix + room.seed);
  const gate = "EXISTS (SELECT 1 FROM shelf_rooms WHERE id=? AND revision=?)";
  if (
    ![
      "select",
      "create",
      "read",
      "join",
      "leave",
      "replay",
      "reset",
      "accept",
      "decline",
    ].includes(action)
  )
    return Response.json({ error: "Unknown room action." });
  const chosen = games.find((g) => g.url === game);
  const browsing = (match, player) =>
    db
      .prepare("SELECT closed FROM shelf_browse WHERE match=? AND seat=?")
      .bind(match || "", player)
      .first();
  const closed = async (match) =>
    !!(await db
      .prepare("SELECT 1 FROM shelf_browse WHERE match=? AND closed=1")
      .bind(match)
      .first());
  if (
    action === "select" &&
    chosen &&
    (!currentMatch || (await browsing(currentMatch, seat)))
  )
    action = "invite:" + chosen.url;
  if (action === "leave" && currentMatch && revision === room.revision) {
    const row = await db
      .prepare("SELECT board FROM series WHERE id=?")
      .bind(currentMatch)
      .first();
    if ((await closed(currentMatch)) || finished(activeGame, row?.board)) {
      await db.batch([
        db
          .prepare(
            "INSERT OR IGNORE INTO shelf_browse SELECT ?,?,0 WHERE " + gate,
          )
          .bind(currentMatch, seat, id, revision),
        db
          .prepare(
            "DELETE FROM shelf_requests WHERE room=? AND kind='leave' AND " +
              gate,
          )
          .bind(id, id, revision),
        db
          .prepare(
            "UPDATE shelf_rooms SET revision=revision+1 WHERE id=? AND revision=?",
          )
          .bind(id, revision),
      ]);
      action = "read";
      room = await read();
    }
  }
  if (
    ((chosen && action === "invite:" + chosen.url) ||
      ["leave", "replay", "reset"].includes(action)) &&
    room.guest &&
    revision === room.revision &&
    (currentMatch || action === "reset" || action.startsWith("invite:"))
  ) {
    if (!(await requestRow())) {
      const nextTicket = crypto.randomUUID();
      await db.batch([
        db
          .prepare(
            "INSERT OR IGNORE INTO shelf_requests SELECT ?,?,?,? WHERE " + gate,
          )
          .bind(id, nextTicket, seat, action, id, revision),
        db
          .prepare(
            "UPDATE shelf_rooms SET revision=revision+1 WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM shelf_requests WHERE room=? AND ticket=?)",
          )
          .bind(id, revision, id, nextTicket),
      ]);
    }
  }
  if (
    (action === "accept" || action === "decline") &&
    revision === room.revision
  ) {
    const pending = await requestRow();
    if (pending && pending.ticket === ticket && pending.sender !== seat) {
      const batch = [];
      const accepted = action === "accept";
      let nextGame = room.game;
      const invited = games.find((g) => "invite:" + g.url === pending.kind);
      if (accepted && invited) {
        const match = invited.prefix + crypto.randomUUID();
        batch.push(
          db
            .prepare(
              "INSERT INTO series(id,blue,orange,board,blueO) SELECT ?,?,?,?,? WHERE " +
                gate,
            )
            .bind(
              match,
              room.host,
              room.guest,
              "-".repeat(invited.cells),
              crypto.getRandomValues(new Uint8Array(1))[0] % 2,
              id,
              revision,
            ),
          db
            .prepare("INSERT INTO shelf_visits SELECT ?,? WHERE " + gate)
            .bind(id, match, id, revision),
        );
        nextGame = invited.url + "|" + match;
      }
      if (accepted && pending.kind === "leave" && currentMatch) {
        batch.push(
          db.prepare(
            "CREATE TRIGGER IF NOT EXISTS freeze_closed_match BEFORE UPDATE OF board ON series WHEN OLD.round=NEW.round AND OLD.board<>NEW.board AND EXISTS(SELECT 1 FROM shelf_browse WHERE match=OLD.id AND closed=1) BEGIN SELECT RAISE(IGNORE); END",
          ),
        );
        batch.push(
          db
            .prepare(
              "INSERT OR REPLACE INTO shelf_browse SELECT ?,?,1 WHERE " + gate,
            )
            .bind(currentMatch, pending.sender, id, revision),
        );
      }
      if (accepted && pending.kind === "replay" && currentMatch)
        batch.push(
          db
            .prepare("DELETE FROM shelf_browse WHERE match=? AND " + gate)
            .bind(currentMatch, id, revision),
        );
      if (accepted && pending.kind === "replay" && currentMatch) {
        batch.push(
          db
            .prepare(
              "UPDATE series SET round=round+1,board=?,blueO=?,first='O' WHERE id=? AND " +
                gate,
            )
            .bind(
              "-".repeat(activeGame.cells),
              crypto.getRandomValues(new Uint8Array(1))[0] % 2,
              currentMatch,
              id,
              revision,
            ),
        );
      }
      if (accepted && pending.kind === "reset") {
        const oldIds = games.map((g) => g.prefix + room.seed);
        batch.push(
          db
            .prepare(
              "UPDATE series SET blueWins=0,orangeWins=0 WHERE (id IN (SELECT match FROM shelf_visits WHERE room=?) OR id IN (" +
                oldIds.map(() => "?").join(",") +
                ")) AND " +
                gate,
            )
            .bind(id, ...oldIds, id, revision),
        );
      }
      batch.push(
        db
          .prepare(
            "DELETE FROM shelf_requests WHERE room=? AND ticket=? AND " + gate,
          )
          .bind(id, ticket, id, revision),
      );
      batch.push(
        db
          .prepare(
            "UPDATE shelf_rooms SET game=?, revision=revision+1 WHERE id=? AND revision=?",
          )
          .bind(nextGame, id, revision),
      );
      await db.batch(batch);
    }
  }
  if (action !== "read") room = await read();
  const offer = await requestRow();
  const [activePath, visitId] = room.game.split("|");
  const active = games.find((g) => g.url === activePath);
  const match = active ? visitId || active.prefix + room.seed : "";
  const totals = await db
    .prepare(
      "SELECT COALESCE(SUM(blueWins),0) b, COALESCE(SUM(orangeWins),0) o, COALESCE(MAX(CASE WHEN id=? THEN blueWins END),0) gb, COALESCE(MAX(CASE WHEN id=? THEN orangeWins END),0) go FROM series WHERE id IN (" +
        games.map(() => "?").join(",") +
        ") OR id IN (SELECT match FROM shelf_visits WHERE room=?)",
    )
    .bind(match, match, ...games.map((g) => g.prefix + room.seed), id)
    .first();
  return Response.json({
    blue: room.host === key,
    blueWins: totals.b,
    orangeWins: totals.o,
    ready: !!room.guest,
    offer: offer
      ? { kind: offer.kind, ticket: offer.ticket, mine: offer.sender === seat }
      : null,
    home: !!(match && (await browsing(match, seat))),
    closed: !!(match && (await closed(match))),
    game: activePath,
    revision: room.revision,
    match,
    gameBlue: totals.gb,
    gameOrange: totals.go,
  });
}
