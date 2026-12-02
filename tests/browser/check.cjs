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
