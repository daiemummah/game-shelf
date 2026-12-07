import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const games = {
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
    assert.ok((await response.text()).toLowerCase().includes(name.toLowerCase()));
  });
}
