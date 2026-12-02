'use strict';

const Folio = (() => {
  const label = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}$/;
  const fields = new Set(['version', 'provider', 'scope', 'model', 'at', 'rpd', 'tpm']);
  function parse(text) {
    if (text.length > 2_000_000) throw Error('Files must be under 2 MB.');
    const lines = text.trim().split(/\r?\n/);
    if (lines.length > 5000) throw Error('Import up to 5,000 observations at a time.');
    const records = new Map();
    for (const [index, line] of lines.entries()) {
      const fail = () => { throw Error('Invalid observation on line ' + (index + 1) + '. See the capture format below.'); };
      let row;
      try { row = JSON.parse(line); } catch { fail(); }
      if (!row || row.version !== 1 || row.provider !== 'groq' ||
          Object.keys(row).some(key => !fields.has(key))) fail();
      for (const name of ['scope', 'model']) {
        if (typeof row[name] !== 'string' || !label.test(row[name])) fail();
      }
      if (typeof row.at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.at) ||
          !Number.isFinite(Date.parse(row.at)) || new Date(row.at).toISOString() !== row.at) fail();
      if (row.rpd === undefined && row.tpm === undefined) fail();
      for (const metric of ['rpd', 'tpm']) {
        if (metric in row && (!Number.isSafeInteger(row[metric]) || row[metric] < 0)) fail();
      }
      const key = JSON.stringify([row.scope, row.model, row.at]);
      const prior = records.get(key);
      if (prior && (prior.rpd !== row.rpd || prior.tpm !== row.tpm)) throw Error('Conflicting observations at the same instant.');
      records.set(key, row);
    }
    return [...records.values()].sort((a, b) => a.at.localeCompare(b.at));
  }
  function series(rows, scope, model, metric) {
    return rows.filter(row => row.scope === scope && row.model === model && metric in row);
  }
  // Input is one chronological, metric-filtered workload series.
  function changeIndices(observations, metric) {
    const changes = [];
    for (let i = 1; i < observations.length; i++) {
      if (observations[i][metric] !== observations[i - 1][metric]) changes.push(i);
    }
    return changes;
  }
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
  return { parse, series, changeIndices, compare };
})();
if (typeof module !== 'undefined') module.exports = Folio;
