import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const corpus = process.env.PFP_PORTRAITS;

test('real MODNet cutout benchmark on authorized portrait fixtures', async ({ page }, info) => {
  test.skip(!corpus, 'Set PFP_PORTRAITS to a folder of authorized JPEG, PNG or WebP portraits.');
  const files = (await readdir(corpus!)).filter(file => /\.(jpe?g|png|webp)$/i.test(file)).sort();
  expect(files.length).toBeGreaterThan(0);
  test.setTimeout(Math.max(60_000, files.length * 35_000));
  const requests: { method: string; url: string }[] = [];
  const errors: string[] = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push({ method: request.method(), url: request.url() });
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const production = process.env.PFP_E2E_BUILD === '1';
  if (production) await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Cutout' }).click();
  const report = [];
  for (const name of files) {
    const start = performance.now();
    await page.locator('input[accept*=jpeg]').setInputFiles(join(corpus!, name));
    await expect(page.getByRole('status')).toHaveText('Cutout ready', { timeout: 35_000 });
    const elapsedMs = Math.round(performance.now() - start);
    await page.getByLabel('Preview', { exact: true }).selectOption('matte');
    const counts = await page.locator('canvas[aria-label="Portrait preview"]').evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
      const counts = { foreground: 0, background: 0, soft: 0 };
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 8) counts.background++;
        else if (pixels[i] > 247) counts.foreground++;
        else counts.soft++;
      }
      return counts;
    });
    expect(counts.foreground, name).toBeGreaterThan(0);
    expect(counts.background, name).toBeGreaterThan(0);
    report.push({ fixture: report.length + 1, elapsedMs, ...counts });
  }
  expect(requests.filter(({ method, url }) => method !== 'GET' || new URL(url).origin !== 'http://127.0.0.1:4173')).toEqual([]);
  expect(requests.filter(({ url }) => new URL(url).pathname.endsWith('/modnet.onnx'))).toHaveLength(1);
  if (production) {
    const context = page.context();
    await context.setOffline(true);
    try {
      await page.reload();
      await tools.getByRole('button', { name: 'Cutout' }).click();
      const start = performance.now();
      await page.getByRole('button', { name: 'Run automatic cutout' }).click();
      await expect(page.getByRole('status')).toHaveText('Cutout ready', { timeout: 35_000 });
      await info.attach('offline-matting-timing.json', {
        body: JSON.stringify({ elapsedMs: Math.round(performance.now() - start) }),
        contentType: 'application/json',
      });
    } finally {
      await context.setOffline(false);
    }
  }
  expect(errors).toEqual([]);
  await info.attach('portrait-matting-timings.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });
});
