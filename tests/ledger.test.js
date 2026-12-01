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
