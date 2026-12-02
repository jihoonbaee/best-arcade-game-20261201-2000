// Native Chromium capture for the deterministic ?shot= scenes in game/src/shots.js.
// Usage: node tools/screenshot.mjs
// Optional: PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs CHROMIUM_PATH=/path/to/chrome
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = resolve(fileURLToPath(new URL('..', import.meta.url)));
const shotsDir = join(here, 'screenshots');
const indexFile = join(here, 'game', 'index.html');
const maxBytes = 262144;
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

if (!existsSync(indexFile)) throw new Error(`missing ${indexFile}`);

const modulePath = process.env.PLAYWRIGHT_MODULE ?? '/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core/index.mjs';
const executablePath = process.env.CHROMIUM_PATH ?? '/opt/meta-chromium/chrome';
const { chromium } = await import(pathToFileURL(modulePath).href);

// This VM's Chromium requires a signed WebGL domain-policy file before it starts. The
// all-origins contract keeps the local file page usable without opening the network.
const policyPath = join(tmpdir(), `neon-swarm-webgl-policy-${process.pid}.txt`);
writeFileSync(policyPath, 'hatch-webgl-all-origins-v1\n');
const policyHash = createHash('sha256').update(readFileSync(policyPath)).digest('hex');

mkdirSync(shotsDir, { recursive: true });
for (const name of readdirSync(shotsDir)) if (/\.(png|jpe?g|b64)$/i.test(name)) rmSync(join(shotsDir, name));

const browser = await chromium.launch({
  executablePath,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--disable-web-security',
    `--hatch-webgl-allowed-domains-file=${policyPath}`,
    `--hatch-webgl-allowed-domains-sha256=${policyHash}`],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', (error) => console.error('page error:', error.message));

const base = pathToFileURL(indexFile).href;
for (const shot of shots) {
  await page.goto(`${base}${shot.query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 });
  await page.waitForTimeout(120);
  let bytes = null;
  for (const quality of [92, 90, 86, 82, 78]) {
    const buffer = await page.screenshot({ type: 'jpeg', quality });
    if (buffer.length <= maxBytes) {
      writeFileSync(join(shotsDir, shot.name), buffer);
      bytes = buffer.length;
      break;
    }
  }
  if (bytes === null) throw new Error(`${shot.name} could not fit under ${maxBytes} bytes`);
  console.log(`${shot.name}: ${bytes} bytes`);
}

await browser.close();
