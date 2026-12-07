function freshTarget() {
  return {
    target: 2000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 10000),
    blue: null,
    orange: null,
  };
}
export async function timerAction(db, request, reaction = false) {
  const { room, key, round, action, elapsed } = await request.json();
  if (
    typeof room !== "string" ||
    !(reaction ? /^v-[a-f0-9-]{36}$/ : /^t-[a-f0-9-]{36}$/).test(room)
  )
    return Response.json({ error: "Open this game from your shared room." });
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await db
      .prepare("SELECT * FROM series WHERE id=?")
      .bind(room)
      .first();
    if (!row || !key || (row.blue !== key && row.orange !== key))
      return Response.json({ error: "Join the shared room first." });
    const seat = row.blue === key ? "blue" : "orange";
    if (!row.board) {
      await db
        .prepare(
          "UPDATE series SET board=? WHERE id=? AND board='' AND round=?",
        )
        .bind(JSON.stringify(freshTarget()), room, row.round)
        .run();
      continue;
    }
    const p = JSON.parse(row.board),
      done = !!p.falseStart || (p.blue !== null && p.orange !== null);
    if (action === "again" && done && round === row.round) {
      await db
        .prepare(
          "UPDATE series SET board=?,round=round+1 WHERE id=? AND round=? AND board=?",
        )
        .bind(JSON.stringify(freshTarget()), room, round, row.board)
        .run();
      continue;
    }
    const readyKey = seat + "Ready",
      armed = !!(p.blueReady && p.orangeReady);
    if (reaction && action === "ready" && round === row.round && !p[readyKey]) {
      p[readyKey] = true;
      await db
        .prepare("UPDATE series SET board=? WHERE id=? AND round=? AND board=?")
        .bind(JSON.stringify(p), room, round, row.board)
        .run();
      continue;
    }
    if (
      reaction &&
      action === "early" &&
      armed &&
      !done &&
      round === row.round &&
      p[seat] === null
    ) {
      p.falseStart = seat;
      await db
        .prepare(
          "UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?",
        )
        .bind(
          JSON.stringify(p),
          Number(seat === "orange"),
          Number(seat === "blue"),
          room,
          round,
          row.board,
        )
        .run();
      continue;
    }
    if (
      action === "stop" &&
      !done &&
      (!reaction || armed) &&
      round === row.round &&
      p[seat] === null
    ) {
      if (!Number.isSafeInteger(elapsed) || elapsed < 0)
        return Response.json({ error: "Invalid stopwatch reading." });
      p[seat] = elapsed;
      let blue = 0,
        orange = 0;
      if (p.blue !== null && p.orange !== null) {
        const b = reaction ? p.blue : Math.abs(p.blue - p.target),
          o = reaction ? p.orange : Math.abs(p.orange - p.target);
        blue = Number(b < o);
        orange = Number(o < b);
      }
      await db
        .prepare(
          "UPDATE series SET board=?,blueWins=blueWins+?,orangeWins=orangeWins+? WHERE id=? AND round=? AND board=?",
        )
        .bind(JSON.stringify(p), blue, orange, room, round, row.board)
        .run();
      continue;
    }
    return Response.json({
      round: row.round,
      target: reaction ? undefined : p.target,
      ready: !!p[readyKey],
      armed,
      delay: reaction && armed ? 1800 + (p.target % 3000) : undefined,
      seat,
      submitted: p[seat] !== null,
      results: done
        ? { blue: p.blue, orange: p.orange, falseStart: p.falseStart }
        : null,
    });
  }
  return Response.json({ error: "Please try again." });
}
