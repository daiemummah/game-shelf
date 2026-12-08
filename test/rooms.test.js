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
    if(state.game){
      const offer=await room('leave',blue,{revision:state.revision});
      assert.equal(offer.game,state.game);
      if(offer.offer)state=await room('accept',orange,{revision:offer.revision,ticket:offer.offer.ticket});else state=offer;
      assert.equal((await room('read',blue)).home,true);
    }
    state = await room('select',blue,{game:'/'+name,revision:state.revision});
    assert.equal(state.offer.kind,'invite:/'+name);
    state=await room('accept',orange,{revision:state.revision,ticket:state.offer.ticket});
    assert.equal(state.game,'/'+name);
    assert.equal(state.gameBlue,0);
    const play = (key, action, extra={}) => post(path, {key, action, room:state.match,session:key,...extra});
    const first = await play(blue,'read');
    await play(orange,'read');
    if (name === 'rock-paper-scissors') {
      let hand=first;
      for(let i=0;i<3;i++){
      const turn = {round:hand.round,index:hand.index,attempt:hand.attempt};
      await play(blue,'pick',{...turn,value:'Paper'});
      const result = await play(orange,'pick',{...turn,value:'Rock'});
      assert.equal(result.last.who,'blue');hand=result;assert.equal(result.ended,i===2);
      }
    }
    if(name==='chess'){
      const move=await play(first.side==='w'?blue:orange,'move',{round:first.round,version:first.n,move:'e2e4'});
      const draw=await play(blue,'drawOffer',{round:move.round,version:move.n});
      const done=await play(orange,'drawAccept',{round:draw.round,version:draw.n});
      assert.equal(done.end,'agreement');assert.equal(done.history.at(-1).san,'e4');
    }
    if(name==='math-sprint'){
      const other=await play(orange,'read');
      assert.deepEqual(first.options,other.options);assert.equal(new Set(first.options).size,4);
    }
    if(name==='rock-paper-scissors'){
      const request=await room('replay',blue,{revision:state.revision});
      const unchanged=await room('accept',blue,{revision:request.revision,ticket:request.offer.ticket});
      assert.ok(unchanged.offer);
      state=await room('decline',orange,{revision:request.revision,ticket:request.offer.ticket});
      assert.equal((await play(orange,'read')).ended,true);
      const retry=await room('replay',orange,{revision:state.revision});
      state=await room('accept',blue,{revision:retry.revision,ticket:retry.offer.ticket});
      const next=await play(blue,'read');assert.equal(next.round,first.round+1);assert.equal(next.ended,false);
    }
    assert.equal((await room('read',orange)).blueWins,1);
  }
});
