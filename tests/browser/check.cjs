const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright-core');

async function verify(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript({path: require.resolve('axe-core/axe.min.js')});
  await page.goto(process.argv[2] || 'http://127.0.0.1:8473/');
  const requests = [];
  page.on('request', request => requests.push(request.resourceType()));

  await page.getByLabel('Jump to change').selectOption('3');
  assert.equal(await page.locator('#old-limit').innerText(), '14,400 requests/day');
  assert.equal(await page.locator('#new-limit').innerText(), '12,000 requests/day');
  await page.getByText('Check a recorded configuration change',{exact:true}).click();
  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({width, height: 900});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const violations = await page.evaluate(async () => {
      const result = await axe.run(document, {runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']});
      return result.violations.map(issue => ({id: issue.id, targets: issue.nodes.map(node => node.target)}));
    });
    assert.deepEqual(violations, [], 'Accessibility at '+width+'px: '+JSON.stringify(violations));
  }

  await page.getByRole('slider').press('ArrowRight');
  assert.equal(await page.locator('#bounds').isVisible(), false);
  await page.getByLabel('Measure').selectOption('tpm');
  assert.match(await page.locator('#interval-note').innerText(), /same limit/);
  const input = page.locator('#file');
  await input.setInputFiles(path.resolve(__dirname, '../../docs/evidence/groq-2025-07-17.jsonl'));
  await page.getByText('Imported dataset', {exact:true}).waitFor();
  assert.match(await page.locator('#interval-note').innerText(), /baseline/);
  await input.setInputFiles({name:'invalid.jsonl', mimeType:'text/plain', buffer:Buffer.from('{"unknown":1}')});
  await page.getByText(/Invalid observation on line/).waitFor();
  assert.equal(await page.locator('#value').innerText(), '500,000');
  const payload = (name,at,rpd) => ({name, mimeType:'text/plain', buffer:Buffer.from(JSON.stringify({
    version:1, provider:'groq', scope:'integration', model:'demo', at, rpd
  }))});
  const older = payload('first.jsonl','2026-01-01T00:00:00.000Z',1000);
  const newer = payload('next.jsonl','2026-01-03T00:00:00.000Z',800);
  await input.setInputFiles([newer, older, older]);
  await page.getByText('2 observations loaded in this tab.',{exact:true}).waitFor();
  await page.getByLabel('Effective time (UTC)').fill('2026-01-02T12:00');
  await page.getByLabel('Old limit',{exact:true}).fill('1000');
  await page.getByLabel('New limit',{exact:true}).fill('800');
  await page.getByRole('button',{name:'Compare reports'}).click();
  assert.match(await page.locator('#verdict').innerText(),/Both limits match/);
  await page.getByLabel('New limit',{exact:true}).fill('700');
  await page.getByRole('button',{name:'Compare reports'}).click();
  assert.match(await page.locator('#verdict').innerText(),/differ/);
  await page.getByLabel('Effective time (UTC)').fill('2026-01-05T00:00');
  await page.getByRole('button',{name:'Compare reports'}).click();
  assert.match(await page.locator('#verdict').innerText(),/Insufficient coverage/);
  await input.setInputFiles([older,payload('conflict.jsonl','2026-01-01T00:00:00.000Z',900)]);
  await page.getByText(/Conflicting observations/).waitFor();
  assert.equal(await page.locator('#value').innerText(),'800');
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, [], 'Interactions and imports should run entirely in browser memory');
  console.log('Verified change intervals, accessibility at three widths, keyboard navigation, imports and network isolation.');
}

async function main() {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    await verify(browser);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
