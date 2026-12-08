import {tableAction} from './shared/table-match.js';
import {tablePage} from './shared/table-page.js';
import {games} from './shelf/catalog.js';
import { hub } from "./shelf/library.js";
import { shelfRequest } from "./shelf/rooms.js";
import { chessPage, chessAction } from "./games/chess.js";
import { timerPage } from "./games/time-guess.js";
import { reactionPage } from "./games/reaction-race.js";
import { memoryPage, memoryAction } from "./games/tile-match.js";
import { timerAction } from "./shared/timed-match.js";
import { duelPage, duelAction } from "./shared/duel.js";
import { gamePage, gridAction } from "./shared/grid-match.js";
import { finishPage } from "./shared/presentation.js";
const pages = new Map([
  ...games.filter(g=>g.icon).map(g=>[g.url,tablePage]),
  ["/", () => hub],
  ["/tic-tac-toe", () => gamePage(false)],
  ["/connect-four", () => gamePage(true)],
  ["/chess", () => chessPage],
  ["/time-guess", () => timerPage],
  ["/reaction-race", () => reactionPage],
  ["/tile-match", () => memoryPage],
  ["/math-sprint", duelPage],
  ["/rock-paper-scissors", duelPage],
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, "") || "/";
    const page = pages.get(path);
    if (page) {
      return new Response(finishPage(page(path)), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }
    if(path==='/table-action' && request.method==='POST')return tableAction(env.DB,request);
    // Shelf rematches are committed atomically by the room consent endpoint.
    if(request.method==="POST" && ["/game","/duel-action","/time-action","/memory-action","/chess-action","/reaction-action"].includes(path)){
      const input=await request.clone().json().catch(()=>null);
      if(input?.action==="again" && typeof input.room==="string"){
        const hasRooms=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='shelf_rooms'").first();
        if(hasRooms && await env.DB.prepare("SELECT 1 FROM shelf_rooms WHERE game LIKE ? OR seed=? LIMIT 1").bind("%|"+input.room,input.room.slice(2)).first())
          return Response.json({error:"Request a rematch from your shared room."});
      }
    }
    if (url.pathname === "/duel-action" && request.method === "POST")
      return duelAction(env.DB, request);
    if (url.pathname === "/memory-action" && request.method === "POST") {
      try {
        return await memoryAction(env.DB, request);
      } catch {
        return Response.json({ error: "Could not open memory board." });
      }
    }
    if (url.pathname === "/reaction-action" && request.method === "POST") {
      try {
        return await timerAction(env.DB, request, true);
      } catch {
        return Response.json({ error: "Could not reach this race." });
      }
    }
    if (url.pathname === "/time-action" && request.method === "POST") {
      try {
        return await timerAction(env.DB, request, false);
      } catch {
        return Response.json({ error: "Could not reach the room." });
      }
    }
    if (url.pathname === "/chess-action" && request.method === "POST") {
      try {
        return await chessAction(env.DB, request);
      } catch {
        return Response.json({
          error: "Connection interrupted. Please try again.",
        });
      }
    }
    if (url.pathname === "/shelf-room" && request.method === "POST") {
      try {
        return await shelfRequest(env.DB, request);
      } catch {
        return Response.json({
          error: "Could not open the room. Check your link and try again.",
        });
      }
    }
    if (url.pathname !== "/game" || request.method !== "POST") {
      return new Response("Page not found", { status: 404 });
    }

    return gridAction(request, env);
  },
};
