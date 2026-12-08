import test from 'node:test';
import assert from 'node:assert/strict';
import {angleGuesser as game} from '../src/games/angle-guesser.js';
test('angles match their rays, guesses stay private, and arrival order does not score',()=>{
 const s={...game.initial(),winner:null};
 assert.ok(Math.abs(Math.acos(s.rays[0][0]*s.rays[1][0]+s.rays[0][1]*s.rays[1][1])*180/Math.PI-s.degrees)<.01);
 s.degrees=60;assert.equal(game.move(s,0,'guess',181),false);
 assert.ok(game.move(s,1,'guess',90));assert.equal(game.view(s,0).result,null);
 assert.equal(game.move(s,1,'guess',60),false);assert.ok(game.move(s,0,'guess',60));
 assert.equal(s.winner,0);assert.deepEqual(game.view(s,0).result.players.map(r=>r.accuracy),[100,50]);
});
test('equal errors draw; a large error has zero accuracy',()=>{
 const s={...game.initial(),winner:null,degrees:10};
 for(const p of [0,1])game.move(s,p,'guess',180);
 assert.equal(s.winner,'draw');assert.equal(game.view(s,1).result.players[0].accuracy,0);
});
