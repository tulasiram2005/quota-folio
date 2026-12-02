const test = require('node:test');
const assert = require('node:assert/strict');
const {parse, series} = require('../docs/ledger.js');
const row = {version:1, provider:'groq', scope:'lab', model:'m', at:'2026-01-01T00:00:00.000Z', rpd:100};
const encode = (...rows) => rows.map(r => JSON.stringify(r)).join('\n');
test('deduplicates, sorts and isolates comparable observations', () => {
  const later = {...row, at:'2026-01-03T00:00:00.000Z', rpd:90};
  const rows = parse(encode(later, row, row, {...row, scope:'other'}));
  assert.deepEqual(series(rows,'lab','m','rpd'), [row, later]);
  assert.deepEqual(series(rows,'lab','m','tpm'), []);
});
test('rejects ambiguous, oversized or sensitive input', () => {
  for (const delta of [{rpd:-1},{at:'2026-02-31T00:00:00.000Z'},{authorization:'private'},{rpd:null},{scope:'<x>'}])
    assert.throws(() => parse(encode({...row,...delta})));
  assert.throws(() => parse(encode(row,{...row,rpd:99})));
  assert.throws(() => parse('x'.repeat(2000001)));
});

test('public incident replay imports as one baseline for each metric', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rows = parse(fs.readFileSync(path.join(__dirname, '../docs/evidence/groq-2025-07-17.jsonl'), 'utf8'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].at, '2025-07-17T10:14:08.000Z');
  for (const [metric, limit] of [['rpd', 500000], ['tpm', 250000]]) {
    const observations = series(rows, 'public-report-20250717', 'moonshotai/kimi-k2-instruct', metric);
    assert.deepEqual(observations.map(row => row[metric]), [limit]);
  }
});

test('change intervals use adjacent comparable reports even across missing headers', () => {
  const {changeIndices} = require('../docs/ledger.js');
  const day = (d, fields) => ({...row, at:'2026-01-0'+d+'T00:00:00.000Z', ...fields});
  const rows = parse(encode(day(5,{rpd:100}),day(3,{rpd:undefined,tpm:25}),
    day(2,{}), day(4,{rpd:0}), day(1,{}),day(3,{model:'other',rpd:500})));
  const selected = series(rows,'lab','m','rpd');
  assert.deepEqual(changeIndices(selected,'rpd'),[2,3]);
  assert.deepEqual(selected.slice(1,3).map(r=>r.at.slice(8,10)),['02','04']);
  assert.deepEqual(changeIndices(series(rows,'lab','m','tpm'),'tpm'),[]);
  assert.deepEqual(changeIndices([row,row],'rpd'),[]);
});
