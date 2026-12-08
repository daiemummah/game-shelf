import test from 'node:test';
import { Script } from 'node:vm';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const games = {
  '/angle-guesser':'Angle Guesser',
  '/pinpoint':'Pinpoint',
  '/bridgewrights':'Bridgewrights',
  '/quoridor-sprint':'Quoridor Sprint',
  '/last-lantern':'Last Lantern',
  '/ricochet-putt':'Ricochet Putt',
  '/mini-battleship':'Mini Battleship',
  '/dots-and-boxes':'Dots and Boxes',
  '/codebreaker-duel':'Codebreaker Duel',
  '/roll-or-bank':'Roll or Bank',
  '/treasure-split':'Treasure Split',
  '/pattern-relay':'Pattern Relay',
  '/tic-tac-toe': 'Tic-tac-toe', '/connect-four': 'Connect Four',
  '/chess': 'Chess', '/tile-match': 'Tile Match', '/time-guess': 'Time Guess',
  '/reaction-race': 'Reaction Race', '/rock-paper-scissors': 'Rock Paper Scissors', '/math-sprint': 'Math Sprint'
};
const get = path => worker.fetch(new Request(new URL(path, 'https://example.test')), {});

test('the shared shelf links every game', async () => {
  const page = await (await get('/')).text();
  for (const path of Object.keys(games)) assert.ok(page.includes('href="' + path + '"'), path);
});
for (const [path, name] of Object.entries(games)) {
  test(name + ' serves a playable HTML page', async () => {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/i);
    const html = await response.text();
    assert.ok(html.toLowerCase().includes(name.toLowerCase()));
    assert.ok(html.includes('gameShelfSound'), 'shared presentation is installed');
    for (const [, script] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
      assert.doesNotThrow(() => new Script(script), 'browser script parses');
    }
  });
}
