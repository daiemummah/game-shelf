import { games } from "./catalog.js";
export const seriesSchema =
  "CREATE TABLE IF NOT EXISTS series (id TEXT PRIMARY KEY, blue TEXT, orange TEXT, board TEXT DEFAULT '---------', os TEXT, xs TEXT, offer TEXT, answer TEXT, round INTEGER DEFAULT 1, blueO INTEGER, blueWins INTEGER DEFAULT 0, orangeWins INTEGER DEFAULT 0, first TEXT DEFAULT 'O')";
let visitsInitialized;
export async function shelfRequest(db, request) {
  await (visitsInitialized ||= db
    .prepare(
      "CREATE TABLE IF NOT EXISTS shelf_visits (room TEXT NOT NULL, match TEXT NOT NULL, PRIMARY KEY(room,match))",
    )
    .run()
    .catch((e) => {
      visitsInitialized = null;
      throw e;
    }));
  const { action, id, key, game, revision } = await request.json();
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
  const chosen = games.find((g) => g.url === game);
  if (
    action === "select" &&
    room.guest &&
    (chosen || game === "") &&
    revision === room.revision
  ) {
    const match = chosen ? chosen.prefix + crypto.randomUUID() : "";
    const batch = [];
    if (chosen) {
      batch.push(
        db
          .prepare(
            "INSERT INTO series(id,blue,orange,board,blueO) SELECT ?,?,?,?,? FROM shelf_rooms WHERE id=? AND revision=?",
          )
          .bind(
            match,
            room.host,
            room.guest,
            "-".repeat(chosen.cells),
            crypto.getRandomValues(new Uint8Array(1))[0] % 2,
            id,
            revision,
          ),
      );
      batch.push(
        db
          .prepare(
            "INSERT INTO shelf_visits(room,match) SELECT ?,? FROM shelf_rooms WHERE id=? AND revision=?",
          )
          .bind(id, match, id, revision),
      );
    }
    batch.push(
      db
        .prepare(
          "UPDATE shelf_rooms SET game=?,revision=revision+1 WHERE id=? AND revision=?",
        )
        .bind(chosen ? game + "|" + match : "", id, revision),
    );
    await db.batch(batch);
    room = await read();
  }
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
    game: activePath,
    revision: room.revision,
    match,
    gameBlue: totals.gb,
    gameOrange: totals.go,
  });
}
