import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const PORT = 4173;
const URL = `http://localhost:${PORT}`;

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
const chromePath = chromeCandidates.find((p) => existsSync(p));
if (!chromePath) throw new Error('No Chrome/Edge executable found for the browser smoke test');

const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'],
  { cwd: process.cwd(), shell: false, stdio: 'pipe' },
);

const errors = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(URL);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await wait(500);
  }
  throw new Error('preview server did not start');
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      '--headless=new',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-gpu-sandbox',
      '--no-sandbox',
    ],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console: ' + msg.text());
  });
  page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));

  await page.goto(URL, { waitUntil: 'networkidle' });
  await wait(3500);

  const hudText = (await page.locator('body').textContent()) ?? '';
  if (errors.length > 0) console.log('CONSOLE ERRORS:\n' + errors.join('\n'));
  if (!hudText.includes('OrbitTrash')) throw new Error('App title missing');
  if (!hudText.includes('Reduce debris from')) throw new Error('Mission objective missing');
  if (!/Battery\s*\d+%/.test(hudText)) throw new Error('Battery meter missing');
  if (!hudText.includes('ACTIVE')) throw new Error('Mission status missing');
  if (!hudText.includes('Unlocks at')) throw new Error('Tool unlock progression missing');

  const canvasCount = await page.locator('canvas').count();
  if (canvasCount < 1) throw new Error('No canvas rendered');

  await page.screenshot({ path: 'screenshots/shots-next.png' });

  await page.keyboard.press('1');
  await wait(300);

  let deployed = false;
  const prevText = (await page.locator('body').textContent()) ?? '';
  for (let i = 0; i < 16 && !deployed; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const radius = i % 2 === 0 ? 150 : 220;
    const x = 640 + Math.cos(angle) * radius;
    const y = 400 + Math.sin(angle) * radius;
    await page.mouse.click(x, y);
    await wait(350);
    const nowText = (await page.locator('body').textContent()) ?? '';
    if (nowText !== prevText) deployed = true;
  }

  const afterClick = (await page.locator('body').textContent()) ?? '';
  if (
    !deployed &&
    !afterClick.includes('Fragment collector captured') &&
    !afterClick.includes('Fragment collector is retracting') &&
    !afterClick.includes('Cannot target')
  ) {
    throw new Error('No deploy feedback after clicking debris');
  }

  await page.screenshot({ path: 'screenshots/shots-next-deploy.png' });

  await page.keyboard.press(' '); // pause
  await wait(400);
  await page.keyboard.press(' '); // resume
  await wait(300);

  if (errors.length > 0) {
    throw new Error('Browser errors:\n' + errors.join('\n'));
  }

  console.log('BROWSER SMOKE OK');
  console.log('canvas count:', canvasCount);
  await browser.close();
} finally {
  server.kill();
}
