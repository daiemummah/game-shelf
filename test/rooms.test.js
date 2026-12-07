import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

// Use SQLite in memory to exercise the same queries as the production D1 binding.
function localBinding(sqlite) {
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      const wrap = (args) => ({
        bind: (...next) => wrap(next),
        run: async () => statement.run(...args),
        first: async () => statement.get(...args),
      });
      return wrap([]);
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        for (const statement of statements) await statement.run();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

test('two players can enter every game and carry a win across game switches', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const DB = localBinding(sqlite);
  const id = crypto.randomUUID(), blue = crypto.randomUUID(), orange = crypto.randomUUID();
  async function post(path, data) {
    const response = await worker.fetch(new Request('https://example.test' + path, {
      method: 'POST', body: JSON.stringify(data),
    }), {DB});
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.ok(!state.error, path + ': ' + state.error);
    return state;
  }
  const room = (action, key, extra = {}) => post('/shelf-room', {id, action, key, ...extra});
  await room('create', blue);
  let state = await room('join', orange);
  const games = [
    ['rock-paper-scissors', '/duel-action'], ['math-sprint', '/duel-action'],
    ['chess', '/chess-action'], ['reaction-race', '/reaction-action'],
    ['time-guess', '/time-action'], ['tile-match', '/memory-action'],
    ['tic-tac-toe', '/game'], ['connect-four', '/game'],
  ];
  for (const [name, path] of games) {
    state = await room('select',blue,{game:'/'+name,revision:state.revision});
    assert.equal(state.game,'/'+name);
    assert.equal(state.gameBlue,0);
    const play = (key, action, extra={}) => post(path, {key, action, room:state.match,session:key,...extra});
    const first = await play(blue,'read');
    await play(orange,'read');
    if (name === 'rock-paper-scissors') {
      const turn = {round:first.round,index:first.index,attempt:first.attempt};
      await play(blue,'pick',{...turn,value:'Paper'});
      const result = await play(orange,'pick',{...turn,value:'Rock'});
      assert.equal(result.last.who,'blue');
    }
    assert.equal((await room('read',orange)).blueWins,1);
  }
});
