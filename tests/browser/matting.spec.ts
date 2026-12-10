import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { basename, extname, join } from 'node:path';
import { expect, test } from '@playwright/test';

import { scoreMatte } from '../matte-metrics.mjs';

const groundTruth = process.env.PFP_GROUND_TRUTH;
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
  if (production) await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
    message: 'Wait for the production service worker to control the page',
    timeout: 15_000,
  }).toBe(true);
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Cutout' }).click();
  const report = [];
  for (const name of files) {
    const start = performance.now();
    await page.locator('input[data-portrait-photo]').setInputFiles(join(corpus!, name));
    await expect(page.getByRole('status')).toHaveText('Cutout ready', { timeout: 35_000 });
    const elapsedMs = Math.round(performance.now() - start);
    await page.getByRole('combobox', { name: 'Preview', exact: true }).selectOption('matte');
    const preview = page.locator('canvas[aria-label="Portrait preview"]');
    const counts = await preview.evaluate((canvas: HTMLCanvasElement) => {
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
    const reference = groundTruth ? await readFile(join(groundTruth, basename(name, extname(name)) + '.png')) : undefined;
    let accuracy;
    if (reference) {
      const planes = await preview.evaluate(async (canvas: HTMLCanvasElement, encoded) => {
        const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        try {
          const width = canvas.width;
          const height = canvas.height;
          const scale = Math.min(width / bitmap.width, height / bitmap.height);
          const w = Math.round(bitmap.width * scale);
          const h = Math.round(bitmap.height * scale);
          const left = Math.floor((width - w) / 2);
          const top = Math.floor((height - h) / 2);
          const fixture = document.createElement('canvas');
          fixture.width = w;
          fixture.height = h;
          const context = fixture.getContext('2d')!;
          context.drawImage(bitmap, 0, 0, w, h);
          const expected = context.getImageData(0, 0, w, h).data;
          const actual = canvas.getContext('2d')!.getImageData(left, top, w, h).data;
          const reference = [];
          const predicted = [];
          for (let i = 0; i < actual.length; i += 4) {
            reference.push(expected[i]);
            predicted.push(actual[i + 3]);
          }
          return { reference, predicted };
        } finally {
          bitmap.close();
        }
      }, reference.toString('base64'));
      accuracy = scoreMatte(planes.predicted, planes.reference);
    }
    if (process.env.PFP_BENCHMARK_PREVIEWS === '1') {
      await info.attach(`fixture-${report.length + 1}-alpha`, { body: await preview.screenshot(), contentType: 'image/png' });
    }
    report.push({ fixture: report.length + 1, elapsedMs, ...counts, accuracy });
  }
  expect(requests.filter(({ method, url }) => method !== 'GET' || new URL(url).origin !== 'http://127.0.0.1:4173')).toEqual([]);
  const artifact = process.env.VITE_PFP_MODEL === 'quantized' ? 'modnet-quantized.onnx' : 'modnet.onnx';
  expect(requests.filter(({ url }) => new URL(url).pathname.endsWith('/' + artifact))).toHaveLength(1);
  if (production) {
    await expect(page.getByText('Saved on this device')).toBeVisible();
    const context = page.context();
    await context.setOffline(true);
    try {
      await page.reload();
      await tools.getByRole('button', { name: 'Cutout' }).click();
      const start = performance.now();
      const cutout = page.getByRole('button', { name: 'Run automatic cutout' });
      await expect(cutout).toBeEnabled();
      await cutout.click();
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
  await info.attach('portrait-matting-timings.json', { body: JSON.stringify({ artifact, fixtures: report }, null, 2), contentType: 'application/json' });
});

const faceFixture = fileURLToPath(new URL('../fixtures/downloaded/astronaut.png', import.meta.url));
const faceModel = new URL('../../public/models/yunet.onnx', import.meta.url);

test('real YuNet frames the detected face as one undoable edit', async ({ page }) => {
  test.skip(!existsSync(faceFixture) || !existsSync(faceModel),
    'Install the optional face model and download the public portrait fixture.');
  await page.goto('/');
  await page.locator('input[data-portrait-photo]').setInputFiles(faceFixture);
  await expect(page.getByRole('status')).toHaveText('Cutout ready', { timeout: 35_000 });

  const scale = page.getByRole('slider', { name: 'Scale', exact: true });
  const vertical = page.getByRole('slider', { name: 'Vertical position', exact: true });
  const previousScale = await scale.inputValue();
  const previousVertical = await vertical.inputValue();
  const fitting = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/models/yunet.onnx'));
  await page.getByRole('button', { name: 'Fit face', exact: true }).click();
  expect((await fitting).ok()).toBe(true);
  await expect.poll(async () => Number(await scale.inputValue()), { timeout: 15_000 }).toBeCloseTo(1.48, 1);
  const framedScale = await scale.inputValue();
  const framedVertical = await vertical.inputValue();
  // Browser resampling can shift the detected box by one slider step.
  expect(Math.abs(Number(framedVertical) - .78)).toBeLessThan(.015);

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(scale).toHaveValue(previousScale);
  await expect(vertical).toHaveValue(previousVertical);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(scale).toHaveValue(framedScale);
  await expect(vertical).toHaveValue(framedVertical);
});

test.describe('request interception', () => {
  test.use({ serviceWorkers: 'block' });
  test('cancel releases a stalled automatic cutout and permits retry', async ({ page }) => {
    const model = '**/models/*.onnx';
    let requestCount = 0;
    let release: () => void = () => {};
    const stalled = new Promise<void>(resolve => { release = resolve; });
    await page.route(model, async route => {
      requestCount++;
      if (requestCount === 1) await stalled;
      await route.abort().catch(() => {});
    });
    await page.goto('/');
    const tools = page.getByRole('navigation', { name: 'Editor tools' });
    await tools.getByRole('button', { name: 'Cutout' }).click();
    const photo = await page.evaluate(() => {
      const image = document.createElement('canvas');
      image.width = 32;
      image.height = 32;
      const context = image.getContext('2d')!;
      context.fillStyle = '#a89473';
      context.fillRect(0, 0, image.width, image.height);
      return image.toDataURL('image/png').split(',')[1];
    });
    await page.locator('input[data-portrait-photo]').setInputFiles({
      name: 'opaque.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64'),
    });
    try {
      await expect.poll(() => requestCount).toBe(1);
      await expect(page.getByRole('status')).toHaveText('Downloading cutout model…');
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.getByRole('button', { name: 'Run automatic cutout' }).click();
      await expect.poll(() => requestCount).toBe(2);
      await expect(page.getByRole('button', { name: 'Run automatic cutout' })).toBeEnabled();
    } finally {
      release();
    }
  });

});
