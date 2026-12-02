'use strict';

const {open} = require('node:fs/promises');
const {parse, compare} = require('../docs/ledger.js');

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
