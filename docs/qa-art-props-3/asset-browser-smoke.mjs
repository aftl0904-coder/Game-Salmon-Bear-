import { chromium, devices } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';

// An independent gallery: the new assets are not wired into the game.
const base = process.env.QA_BASE_URL || 'http://127.0.0.1:5178/';
const out = 'docs/qa-art-props-3/asset-browser';
fs.mkdirSync(out, { recursive: true });
const records = JSON.parse(fs.readFileSync('docs/qa-art-props-3/manifest.json', 'utf8'))
  .map(r => ({...r, path: '/' + r.file.replace(/^public\//, '')}));
const groups = ['A-scenes', 'A-props', 'B', 'C', 'D', 'E'];
const groupOf = r => r.kind === 'scene' ? 'A-scenes' : r.path.split('/').pop().startsWith('A-') ? 'A-props' : r.path.split('/').pop()[0];
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
try {
  for (const [name, profile] of [
    ['desktop', { viewport: { width: 1280, height: 800 } }],
    ['pixel7-landscape', { ...devices['Pixel 7 landscape'] }],
  ]) {
    const ctx = await browser.newContext(profile);
    const page = await ctx.newPage();
    const pageErrors = [], badResponses = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    page.on('response', response => {
      if (response.url().includes('/art/art-props-3/') && response.status() !== 200)
        badResponses.push({ url: response.url(), status: response.status() });
    });
    // Use an independent blank page: loading the game itself can replace its DOM.
    await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
      body{margin:0;background:#e1e8ee;color:#162331;font-family:sans-serif}nav{position:sticky;top:0;display:flex;flex-wrap:wrap;gap:5px;background:#fff;padding:6px;z-index:3}button{min-height:38px;padding:4px 12px}
      main{max-width:1000px;margin:auto;padding:8px}article{border-bottom:1px solid #adbaca;padding:6px 0}img{display:block;max-width:100%;height:auto;image-rendering:pixelated}
    </style></head><body><nav></nav><main></main></body></html>`);
    await page.evaluate(({ groups, records, base }) => {
      const nav = document.querySelector('nav'), main = document.querySelector('main');
      for (const group of groups) {
        const button = document.createElement('button'); button.textContent = group; button.dataset.group = group;
        button.addEventListener('click', () => {
          main.replaceChildren();
          for (const rec of records.filter(r => r.group === group)) {
            const article = document.createElement('article');
            const label = document.createElement('div'); label.textContent = rec.path;
            const img = document.createElement('img'); img.src = new URL(rec.path, base).href;
            img.dataset.expectedWidth = rec.size[0]; img.dataset.expectedHeight = rec.size[1];
            article.append(label, img); main.append(article);
          }
        });
        nav.append(button);
      }
    }, { groups, base, records: records.map(r => ({ ...r, group: groupOf(r) })) });
    const grouped = {};
    for (const group of groups) {
      const button = page.locator(`button[data-group="${group}"]`);
      if (name === 'desktop') await button.click();
      else { const box = await button.boundingBox(); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); }
      await page.waitForFunction(() => [...document.querySelectorAll('main img')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
      const checks = await page.locator('main img').evaluateAll(ims => ims.map(i => ({
        src: i.getAttribute('src'), width: i.naturalWidth, height: i.naturalHeight,
        expectedWidth: Number(i.dataset.expectedWidth), expectedHeight: Number(i.dataset.expectedHeight),
      })));
      assert.equal(checks.length, records.filter(r => groupOf(r) === group).length);
      for (const c of checks) { assert.equal(c.width, c.expectedWidth); assert.equal(c.height, c.expectedHeight); }
      await page.screenshot({ path: `${out}/${name}-${group}.png`, fullPage: true, scale: 'css' });
      grouped[group] = checks;
    }
    assert.deepEqual(pageErrors, []); assert.deepEqual(badResponses, []);
    results.push({ name, viewport: page.viewportSize(), input: name === 'desktop' ? 'mouse' : 'touch only', groups: grouped, pageErrors, badResponses });
    console.log(`${name}: ${records.length} assets decoded at expected sizes; screenshots saved`);
    await ctx.close();
  }
  fs.writeFileSync(`${out}/results.json`, JSON.stringify({ passed: true, results }, null, 2) + '\n');
} catch (error) {
  fs.writeFileSync(`${out}/results.json`, JSON.stringify({ passed: false, error: error.stack, results }, null, 2) + '\n');
  console.error(error); process.exitCode = 1;
} finally { await browser.close(); }
