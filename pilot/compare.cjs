'use strict';

const {open} = require('node:fs/promises');
const {parse, series} = require('../docs/ledger.js');

function compare(rows, scope, model, metric, time, before, after) {
  if (!['rpd', 'tpm'].includes(metric)) throw Error('Choose rpd or tpm.');
  if (![before, after].every(value => Number.isSafeInteger(value) && value >= 0) || before === after)
    throw Error('Supply two distinct nonnegative integer limits.');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time) ||
      !Number.isFinite(Date.parse(time)) || new Date(time).toISOString() !== time)
    throw Error('Supply a UTC timestamp such as 2026-01-01T09:00:00.000Z.');

  const observations = series(rows, scope, model, metric);
  const end = observations.findIndex(row => row.at >= time);
  const evidence = {scope, model, metric, recordedTime: time, expectedBefore: before, expectedAfter: after};
  if (end <= 0) return {...evidence, outcome:'insufficient-coverage'};
  const left = observations[end-1], right = observations[end];
  return {...evidence,
    outcome: left[metric] === before && right[metric] === after ? 'consistent' : 'values-differ',
    lastBefore: {at:left.at, value:left[metric]}, firstAtOrAfter: {at:right.at, value:right[metric]},
    intervalMilliseconds: Date.parse(right.at)-Date.parse(left.at)
  };
}

async function main(args) {
  if (args.length !== 7)
    throw Error('Usage: node pilot/compare.cjs FILE SCOPE MODEL rpd|tpm UTC BEFORE AFTER');
  const [file, scope, model, metric, time, before, after] = args;
  if (![before, after].every(value => /^\d+$/.test(value))) throw Error('Limits must be decimal integers.');
  const handle = await open(file, 'r');
  let text;
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 2_000_000) throw Error('Choose a regular JSONL file of at most 2 MB.');
    const buffer = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < buffer.length) {
      const {bytesRead} = await handle.read(buffer, offset, buffer.length-offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size || (await handle.stat()).size !== stat.size) throw Error('File changed during read. Use a completed capture.');
    text = buffer.toString('utf8');
  } finally {
    await handle.close();
  }
  console.log(JSON.stringify(compare(parse(text),scope,model,metric,time,Number(before),Number(after)),null,2));
}

module.exports = {compare};
if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
