const {test} = require('node:test');
const assert = require('node:assert/strict');
const {compare} = require('../pilot/compare.cjs');
const rows = [1,2,3,4].map((day,i) => ({scope:'lab', model:'m',
  at:'2026-01-0'+day+'T00:00:00.000Z', ...[{rpd:100},{tpm:50},{rpd:80},{rpd:80}][i]}));
const check = (at,before=100,after=80) => compare(rows,'lab','m','rpd',at,before,after);

test('includes an event at the new observation and skips missing measures', () => {
  const result = check(rows[2].at);
  assert.equal(result.outcome,'consistent');
  assert.equal(result.lastBefore.at,rows[0].at);
  assert.equal(result.intervalMilliseconds,2*86400000);
});
test('keeps contradictory values distinct from missing coverage', () => {
  assert.equal(check(rows[1].at,100,70).outcome,'values-differ');
  assert.equal(check(rows[3].at).outcome,'values-differ');
  assert.equal(check(rows[0].at).outcome,'insufficient-coverage');
  assert.equal(check('2026-02-01T00:00:00.000Z').outcome,'insufficient-coverage');
  assert.equal(compare(rows,'other','m','rpd',rows[2].at,100,80).outcome,'insufficient-coverage');
});
test('rejects ambiguous time and invalid hypotheses', () => {
  assert.throws(()=>check('2026-01-02'));
  assert.throws(()=>check('2026-02-30T00:00:00.000Z'));
  assert.throws(()=>check(rows[1].at,80,80));
});
