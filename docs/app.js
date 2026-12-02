'use strict';
const el = id => document.getElementById(id);
const fmt = new Intl.NumberFormat('en-US');
const names = {rpd:'Requests per day', tpm:'Tokens per minute'};
const sample = [14400,14400,14400,12000,12000,12000,16000,16000].map((rpd,i) => ({
  version:1, provider:'groq', scope:'example-free', model:'example-model', rpd, tpm:6000,
  at:new Date(Date.UTC(2026,10,1+i,9)).toISOString()
}));
let rows = sample, groups = [], active = [], visible = 12;
let changes = [];
function options(select, pairs) {
  select.replaceChildren(...pairs.map(([value,label]) => new Option(label,value)));
}
function reset() {
  const map = new Map();
  for (const r of rows) map.set(JSON.stringify([r.scope,r.model]), [r.scope,r.model]);
  groups = [...map.values()];
  options(el('workload'), groups.map(([scope,model],i) => [i,scope+' / '+model]));
  selectWorkload();
}
function selectWorkload() {
  const [scope,model] = groups[Number(el('workload').value)];
  options(el('metric'), Object.entries(names).filter(([key]) => Folio.series(rows,scope,model,key).length));
  selectMetric();
}
function selectMetric() {
  el('check-form').reset();
  el('verdict').textContent = '';
  active = Folio.series(rows,...groups[Number(el('workload').value)],el('metric').value);
  const cursor = el('cursor');
  cursor.max = active.length-1;
  changes = Folio.changeIndices(active, el('metric').value);
  const choices = changes.slice().reverse().map(index => {
    const row = active[index];
    const metric = el('metric').value;
    return [index, row.at.slice(0,10)+' · '+fmt.format(active[index-1][metric])+' → '+fmt.format(row[metric])];
  });
  options(el('jump'), [['','Select a change'], ...choices]);
  el('jump-label').hidden = changes.length === 0;
  cursor.value = cursor.max;
  cursor.disabled = active.length===1;
  visible = 12;
  paint();
}
function chart(values, idx) {
  const svg = el('plot');
  svg.replaceChildren();
  const add = (tag,attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    svg.append(node);
  };
  const high = Math.max(1,...values);
  const x = i => 6+(values.length===1 ? 0.5 : i/(values.length-1))*628;
  const y = v => 150-v/high*136;
  for (const h of [14,82,150]) add('line',{x1:0,x2:640,y1:h,y2:h,stroke:'#425450','stroke-dasharray':'3 6'});
  if (idx > 0 && values[idx] !== values[idx-1]) {
    add('rect',{x:x(idx-1),y:0,width:x(idx)-x(idx-1),height:156,fill:'#87cfdf','fill-opacity':0.12});
  }
  let d = 'M '+x(0)+' '+y(values[0]);
  values.slice(1).forEach((v,i) => { d += ' H '+x(i+1)+' V '+y(v); });
  add('path',{d,fill:'none',stroke:'#87cfdf','stroke-width':3});
  add('line',{x1:x(idx),x2:x(idx),y1:0,y2:156,stroke:'#f1ecdc','stroke-dasharray':'3 3'});
  add('circle',{cx:x(idx),cy:y(values[idx]),r:5,fill:'#f1ecdc'});
}
function paint() {
  const idx = Number(el('cursor').value), metric = el('metric').value;
  const values = active.map(r => r[metric]);
  const delta = i => i===0 ? 'Baseline' : fmt.format(values[i]-values[i-1]).replace(/^(?=[1-9])/,'+');
  el('unit').textContent = names[metric];
  el('value').textContent = fmt.format(values[idx]);
  el('change').textContent = idx === 0 ? 'First reported limit' : (values[idx] === values[idx-1] ? 'Unchanged since previous report' : delta(idx)+' since previous report');
  el('stamp').textContent = active[idx].at.replace('T',' ').slice(0,19)+' UTC';
  el('start').textContent = active[0].at.slice(0,10);
  el('end').textContent = active.at(-1).at.slice(0,10);
  const changed = idx > 0 && values[idx] !== values[idx-1];
  el('jump').value = changed ? String(idx) : '';
  el('bounds').hidden = !changed;
  const note = el('interval-note');
  if (changed) {
    for (const [prefix, index] of [['old',idx-1],['new',idx]]) {
      el(prefix+'-limit').textContent = fmt.format(values[index])+' '+(metric==='rpd' ? 'requests/day' : 'tokens/min');
      el(prefix+'-time').textContent = active[index].at.replace('T',' ').replace('Z',' UTC');
    }
    note.textContent = 'The reported value changed between these observations.';
  } else if (active.length === 1) {
    note.textContent = 'One observation establishes a baseline. A second report of this measure is needed.';
  } else if (changes.length === 0) {
    note.textContent = 'All '+active.length+' comparable observations report the same limit.';
  } else {
    note.textContent = changes.length+' observed '+(changes.length===1 ? 'change' : 'changes')+' in this series. Choose one to inspect both reports.';
  }
  el('cursor').setAttribute('aria-valuetext', 'Observation '+(idx+1)+' of '+active.length+', '+el('stamp').textContent);
  chart(values,idx);
  const first = Math.max(0,idx-visible+1);
  const entries = [];
  for (let i=idx;i>=first;i--) {
    const tr = document.createElement('tr');
    if (i===idx) tr.className = 'selected';
    for (const v of [active[i].at.replace('T',' ').slice(0,23),fmt.format(values[i]),delta(i)]) {
      tr.insertCell().textContent = v;
    }
    entries.push(tr);
  }
  el('entries').replaceChildren(...entries);
  el('count').textContent = 'Observations '+(first+1)+'–'+(idx+1)+' of '+active.length;
  el('more').hidden = first===0;
}
el('open').onclick = () => el('file').click();
el('file').onchange = async event => {
  const files = Array.from(event.target.files);
  if (!files.length) return;
  el('open').disabled = true;
  try {
    if (files.length > 5000 || files.reduce((sum, file) => sum + file.size, 0) > 2_000_000)
      throw Error('Choose up to 5,000 files totaling at most 2 MB.');
    const parts = [];
    for (const file of files) {
      const part = (await file.text()).trim();
      if (!part) throw Error('A selected file is empty. Choose files containing observations.');
      parts.push(part);
    }
    rows = Folio.parse(parts.join('\n'));
    reset();
    el('source').textContent = 'Imported dataset';
    el('status').textContent = rows.length+(rows.length===1 ? ' observation loaded' : ' observations loaded')+' in this tab.';
  } catch (e) { el('status').textContent = e.message; }
  event.target.value = '';
  el('open').disabled = false;
};
el('check-form').onsubmit = event => {
  event.preventDefault();
  const verdict = el('verdict');
  try {
    const time = new Date(el('effective').value+'Z').toISOString();
    const metric = el('metric').value;
    const result = Folio.compare(rows,...groups[Number(el('workload').value)],metric,time,
      Number(el('before').value),Number(el('after').value));
    if (result.outcome === 'insufficient-coverage') {
      verdict.textContent = 'Insufficient coverage. Import a report before the recorded time and another at or after it.';
      return;
    }
    const assessment = result.outcome === 'consistent' ? 'Both limits match the record.' : 'The observed limits differ from the record.';
    verdict.textContent = assessment+' Observed '+fmt.format(result.lastBefore.value)+' at '+result.lastBefore.at+
      ' and '+fmt.format(result.firstAtOrAfter.value)+' at '+result.firstAtOrAfter.at+'.';
    el('cursor').value = active.findIndex(row => row.at === result.firstAtOrAfter.at);
    paint();
  } catch (error) { verdict.textContent = error.message; }
};
el('jump').onchange = () => {
  el('cursor').value = el('jump').value || el('cursor').max;
  paint();
};
el('more').onclick = () => { visible += 50; paint(); };
el('cursor').oninput = paint;
el('workload').onchange = selectWorkload;
el('metric').onchange = selectMetric;
reset();
