import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,draftFrom,htmlFrom,validateProject,economics} from './core.mjs';
test('does not invent a numerical outcome for an unmeasured case',()=>{
  const draft=draftFrom(sample);
  assert.match(draft,/効果は、まだ分かりません/);
  assert.match(draft,/数値の根拠：未入力/);
  assert.doesNotMatch(draft,/\d+[%％]/);
  assert.throws(()=>draftFrom({...sample,before:''}));
});
test('export treats supplied HTML as text and keeps the demonstration notice',()=>{
  const html=htmlFrom('<script>alert(1)</script><img src=x onerror=alert(2)>');
  assert.ok(!html.includes('<script>')&&!html.includes('<img'));
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/実在の導入事例・掲載承認ではありません/);
  assert.match(html,/default-src/);
});
test('import ignores approval flags and rejects unbounded or malformed content',()=>{
  const valid={format:'kuga-caseletter-demo',version:1,answers:sample,draft:'原稿',reviewed:true};
  assert.deepEqual(Object.keys(validateProject(valid)).sort(),['answers','draft']);
  assert.throws(()=>validateProject({...valid,answers:{...sample,customer:'a'.repeat(101)}}));
  assert.throws(()=>validateProject({...valid,draft:{html:'unsafe'}}));
});
test('economics includes tax, founder time and transaction allowances',()=>{
  const result=economics({accounts:50,price:19800,variable:2000,support:.5,hours:60,hourly:5000,fees:5,fixed:30000});
  assert.equal(result.gross,990000);
  assert.ok(Math.abs(result.revenue-900000)<.00001);
  assert.equal(result.time,85);
  assert.equal(result.cost,604500);
  assert.ok(Math.abs(result.remaining-295500)<.00001);
  assert.throws(()=>economics({accounts:-1,price:1,variable:0,support:0,hours:0,hourly:0,fees:5,fixed:0}));
});
