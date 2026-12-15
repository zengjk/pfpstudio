import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';

test('pop-out preview, brush history, templates, autosave and transparent export', async ({ page }, info) => {
  const transfers: string[] = [];
  page.on('request', request => {
    if (!['GET', 'HEAD'].includes(request.method()) || !request.url().startsWith("data:") && !request.url().startsWith('http://127.0.0.1:4173/')) {
      transfers.push(request.url());
    }
  });
  await page.goto('/');
  const editor = page.getByRole('navigation', { name: 'Editor tools' });
  const preview = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute("width", "512");
  await info.attach('sunset-pop-demo', { body: await page.screenshot(), contentType: 'image/png' });
  const reference = await preview.evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext('2d')!;
    const pixel = (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data];
    return { head: pixel(256, 58), lowerOutside: pixel(12, 499), lowerCut: pixel(256, 489) };
  });
  expect(reference.head[2]).toBeGreaterThan(reference.head[0]);
  expect(reference.lowerOutside).toEqual([255, 255, 255, 255]);
  expect(reference.lowerCut).toEqual([255, 255, 255, 255]);

  const png = await page.evaluate(() => {
    const source = document.createElement('canvas');
    source.width = 64;
    source.height = 64;
    const context = source.getContext('2d')!;
    context.fillStyle = '#6a3820';
    context.fillRect(8, 8, 48, 48);
    return source.toDataURL('image/png').split(',')[1];
  });
  await page.locator('input[data-portrait-photo]').setInputFiles({
    name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  });
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await editor.getByRole('button', { name: 'Cutout' }).click();
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  const alpha = () => preview.evaluate((element: HTMLCanvasElement) =>
    element.getContext('2d')!.getImageData(256, 256, 1, 1).data[3]);
  expect(await alpha()).toBe(255);
  const bounds = (await preview.boundingBox())!;
  await preview.click({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
  expect(await alpha()).toBe(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await alpha()).toBe(255);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await alpha()).toBe(0);

  await editor.getByRole('button', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'After Dark', exact: true }).click();
  await editor.getByRole('button', { name: 'Shape' }).click();
  await page.getByLabel('Transparent canvas').check();
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.reload();
  await editor.getByRole('button', { name: 'Shape' }).click();
  await expect(page.getByLabel('Transparent canvas')).toBeChecked();
  await editor.getByRole('button', { name: 'Templates' }).click();
  await expect(page.getByRole('button', { name: 'After Dark', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Export' }).click();
  await page.getByLabel('Longest edge').selectOption('512');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloading;
  const path = await download.path();
  expect(path).toBeTruthy();
  const exported = await readFile(path!);
  const dimensions = await page.evaluate(async data => {
    const blob = new Blob([Uint8Array.from(atob(data), character => character.charCodeAt(0))], { type: 'image/png' });
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    return [bitmap.width, bitmap.height, context.getImageData(0, 0, 1, 1).data[3]];
  }, exported.toString('base64'));
  expect(dimensions).toEqual([512, 512, 0]);
  expect(transfers).toEqual([]);
});

test('portable project restores editable settings', async ({ page }) => {
  await page.goto('/');
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'Blueprint', exact: true }).click();
  await tools.getByRole('button', { name: 'Export' }).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save editable project' }).click();
  const download = await downloadEvent;
  const file = await readFile((await download.path())!);
  await tools.getByRole('button', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'Sunset Pop', exact: true }).click();
  await page.locator('input[accept=".pfp"]').setInputFiles({
    name: 'portrait.pfp', mimeType: 'application/zip', buffer: file,
  });
  await expect(page.getByRole('button', { name: 'Blueprint', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('installed production shell reloads offline', async ({ page, context }) => {
  test.skip(process.env.PFP_E2E_BUILD !== '1', 'Service worker is registered in the production build.');
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
    message: 'Wait for the production service worker to control the page',
    timeout: 15_000,
  }).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload();
    const tools = page.getByRole('navigation', { name: 'Editor tools' });
    await tools.getByRole('button', { name: 'Templates' }).click();
    await page.getByRole('button', { name: 'Blueprint', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Blueprint', exact: true })).toHaveAttribute('aria-pressed', 'true');
  } finally {
    await context.setOffline(false);
  }
});

test('non-square JPEG uses the longest edge and excludes metadata segments', async ({ page }) => {
  await page.goto('/');
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Shape' }).click();
  await page.getByLabel('Aspect ratio', { exact: true }).press('End');
  await tools.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('combobox', { name: 'Format', exact: true }).selectOption('image/jpeg');
  await page.getByRole('combobox', { name: 'Longest edge', exact: true }).selectOption('512');
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await waiting;
  const bytes = await readFile((await download.path())!);
  expect([...bytes.subarray(0, 2)]).toEqual([255, 216]);
  for (let offset = 2; offset + 4 <= bytes.length;) {
    expect(bytes[offset]).toBe(255);
    const kind = bytes[offset + 1];
    if (kind === 218) break;
    expect(kind >= 224 && kind <= 239).toBe(false);
    expect(kind).not.toBe(254);
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  const dimensions = await page.evaluate(async source => {
    const blob = new Blob([Uint8Array.from(atob(source), character => character.charCodeAt(0))], { type: 'image/jpeg' });
    const bitmap = await createImageBitmap(blob);
    const dimensions = [bitmap.width, bitmap.height];
    bitmap.close();
    return dimensions;
  }, bytes.toString('base64'));
  expect(dimensions).toEqual([512, 128]);
});

for (const method of ['drop', 'paste'] as const) {
  test(`imports a transparent photo by ${method}`, async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('canvas[aria-label="Portrait preview"]')).toBeVisible();
    await page.evaluate(async method => {
      const source = document.createElement('canvas');
      source.width = 48;
      source.height = 48;
      const ctx = source.getContext('2d')!;
      ctx.fillStyle = '#136f61';
      ctx.fillRect(20, 20, 8, 8);
      const png = await new Promise<Blob>(resolve => source.toBlob(blob => resolve(blob!), 'image/png'));
      const files = new DataTransfer();
      files.items.add(new File([png], 'example.png', { type: 'image/png' }));
      if (method === 'drop') {
        document.querySelector('.studio')!.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: files }));
      } else {
        // Gecko may discard files passed to the synthetic ClipboardEvent constructor.
        // Send the same file to the real app paste listener without using the OS clipboard.
        const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(paste, 'clipboardData', { value: files });
        window.dispatchEvent(paste);
      }
    }, method);
    await page.getByRole('navigation', { name: 'Editor tools' }).getByRole('button', { name: 'Cutout' }).click();
    await expect(page.getByRole('button', { name: 'Run automatic cutout' })).toBeEnabled();
    await page.getByRole('combobox', { name: 'Preview', exact: true }).selectOption('matte');
    const alpha = await page.locator('canvas[aria-label="Portrait preview"]').evaluate((canvas: HTMLCanvasElement) => {
      const context = canvas.getContext('2d')!;
      return [context.getImageData(256, 256, 1, 1).data[3], context.getImageData(20, 20, 1, 1).data[3]];
    });
    expect(alpha).toEqual([255, 0]);
  });
}

test('oversized and unsupported imports preserve the existing canvas', async ({ page }) => {
  await page.goto('/');
  const preview = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(preview).toHaveAttribute('width', '512');
  const before = await preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const picker = page.locator('input[data-portrait-photo]');
  const oversizedHeader = Buffer.from([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
    0, 0, 32, 0, 0, 0, 32, 0,
  ]);
  await picker.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: oversizedHeader });
  await expect(page.getByRole('status')).toHaveText(/32 megapixels/);
  await picker.setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('plain text') });
  await expect(page.getByRole('status')).toHaveText(/JPEG, PNG or WebP/);
  expect(await preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).toBe(before);
});

test('scrolling the inspector keeps the canvas and tools in view on a phone', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile'), 'Phone layout check.');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Editor tools' });
  await nav.getByRole('button', { name: 'Color' }).click();
  const canvas = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(canvas).toHaveAttribute('width', '512');
  const before = await canvas.boundingBox();
  expect(before?.height).toBeGreaterThan(0);
  const inspector = page.getByRole('complementary', { name: 'Color' });
  const scrolled = await inspector.evaluate(element => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);
  expect(await canvas.boundingBox()).toEqual(before);
  const toolbar = (await nav.boundingBox())!;
  expect(toolbar.y + toolbar.height).toBeLessThanOrEqual((page.viewportSize()?.height ?? 0) + 1);
});

test('Sunset Pop matches the illustrated reference within antialiasing tolerance', async ({ page }, info) => {
  const png = await readFile(new URL('../fixtures/sunset-pop-reference.png', import.meta.url));
  await page.goto('/');
  await page.getByText('Try a sample').click();
  await page.getByRole('button', { name: 'Illustration' }).click();
  const canvas = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(canvas).toHaveAttribute('width', '512');
  const difference = await canvas.evaluate(async (actual: HTMLCanvasElement, fixture) => {
    const bytes = Uint8Array.from(atob(fixture), character => character.charCodeAt(0));
    const reference = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const expected = document.createElement('canvas');
    expected.width = actual.width;
    expected.height = actual.height;
    const context = expected.getContext('2d')!;
    context.drawImage(reference, 0, 0, expected.width, expected.height);
    reference.close();
    const wanted = context.getImageData(0, 0, expected.width, expected.height).data;
    const received = actual.getContext('2d')!.getImageData(0, 0, actual.width, actual.height).data;
    let difference = 0;
    let outliers = 0;
    for (let i = 0; i < wanted.length; i += 4) {
      const dr = Math.abs(wanted[i] - received[i]);
      const dg = Math.abs(wanted[i + 1] - received[i + 1]);
      const db = Math.abs(wanted[i + 2] - received[i + 2]);
      difference += dr + dg + db;
      if (Math.max(dr, dg, db) > 24) outliers++;
    }
    return { meanAbsoluteChannelError: difference / (wanted.length * .75), outlierFraction: outliers / (wanted.length / 4) };
  }, png.toString('base64'));
  await info.attach('sunset-pop-reference-difference.json', {
    body: JSON.stringify(difference), contentType: 'application/json',
  });
  expect(difference.meanAbsoluteChannelError).toBeLessThan(3);
  expect(difference.outlierFraction).toBeLessThan(.025);
});

test('empty manual mask supports restoring and undoing a brush stroke without the model', async ({ page }) => {
  await page.goto('/');
  // The illustration is opaque under its editable matte, including at the brush center.
  await page.getByText('Try a sample').click();
  await page.getByRole('button', { name: 'Illustration' }).click();
  await page.getByRole('navigation', { name: 'Editor tools' }).getByRole('button', { name: 'Cutout' }).click();
  await page.getByLabel('Base mask').selectOption('empty');
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  const preview = page.locator('canvas[aria-label="Portrait preview"]');
  const bounds = (await preview.boundingBox())!;
  const alpha = () => preview.evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext('2d')!.getImageData(256, 256, 1, 1).data[3]);
  expect(await alpha()).toBe(0);
  await preview.click({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
  expect(await alpha()).toBe(255);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await alpha()).toBe(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await alpha()).toBe(255);
});

test('invalid stored data leaves the editor usable and preserves the stored record', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('pfp-studio', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('projects', 'readwrite');
      transaction.objectStore('projects').put({ version: 1, design: { schemaVersion: 1 } }, 'active');
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error);
      };
    };
  }));
  await page.reload();
  await expect(page.getByText('Local storage unavailable')).toBeVisible();
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'Acid', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Acid', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const storedDesign = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('pfp-studio', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const read = database.transaction('projects').objectStore('projects').get('active');
      read.onsuccess = () => {
        database.close();
        resolve(read.result.design);
      };
      read.onerror = () => {
        database.close();
        reject(read.error);
      };
    };
  }));
  expect(storedDesign).toEqual({ schemaVersion: 1 });
});


test('downloads the complete built-in template collection at the chosen size', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Editor tools' }).getByRole('button', { name: 'Export' }).click();
  await page.getByLabel('Longest edge').selectOption('512');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download 12 templates as ZIP' }).click();
  const download = await pending;
  const bytes = await readFile((await download.path())!);
  const images = unzipSync(bytes);
  expect(Object.keys(images)).toHaveLength(12);
  expect(images['01-sunset-pop.png']).toBeDefined();
  expect(images['12-y2k.png']).toBeDefined();
  for (const image of Object.values(images)) {
    const header = new DataView(image.buffer, image.byteOffset, image.byteLength);
    expect([header.getUint32(16), header.getUint32(20)]).toEqual([512, 512]);
  }
});

test('non-square designs show a circular crop without changing the design canvas', async ({ page }) => {
  await page.goto('/');
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Shape' }).click();
  await page.getByLabel('Aspect ratio', { exact: true }).press('End');
  const canvas = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(canvas).toHaveAttribute('width', '512');
  await expect(canvas).toHaveAttribute('height', '128');
  await page.getByLabel('Circle preview').check();
  await expect(page.locator('.paper')).toHaveCSS('clip-path', /^circle\((?:closest-side)?\)$/);
  await expect(canvas).toHaveAttribute('width', '512');
  await expect(canvas).toHaveAttribute('height', '128');
});

test('alignment guide appears during a snapped drag and clears on release', async ({ page }) => {
  await page.goto('/');
  const preview = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(preview).toHaveAttribute('width', '512');
  await page.getByLabel('Snap to center and shape bounds').check();
  const bounds = (await preview.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 4, y + 4);
  await expect(page.locator('.guide-x')).toBeVisible();
  await expect(page.locator('.guide-y')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.guide')).toHaveCount(0);
  await expect(page.getByLabel('Horizontal position', { exact: true })).toHaveValue('0.5');
});

test('glow and offset silhouette stay within the pop-out clip', async ({ page }) => {
  await page.goto('/');
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Shape' }).click();
  await page.getByLabel('Transparent canvas').check();
  await tools.getByRole('button', { name: 'Effects' }).click();
  await page.getByText('Outer glow', { exact: true }).click();
  await page.getByLabel('Glow intensity', { exact: true }).press('End');
  await page.getByText('Offset silhouette', { exact: true }).click();
  await page.getByLabel('Silhouette opacity', { exact: true }).press('End');
  await page.getByLabel('Silhouette Y offset', { exact: true }).press('End');
  const outside = await page.locator('canvas[aria-label="Portrait preview"]').evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext('2d')!.getImageData(256, 489, 1, 1).data[3]);
  expect(outside).toBe(0);
});

test('production document blocks an off-origin fetch before it reaches the network', async ({ page }) => {
  test.skip(process.env.PFP_E2E_BUILD !== '1', 'The release content policy is injected at build time.');
  const probe = 'https://example.invalid/pfp-privacy-probe';
  let networkReached = false;
  await page.route(probe, route => {
    networkReached = true;
    return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto('/');
  await expect(page.locator('canvas[aria-label="Portrait preview"]')).toBeVisible();
  const directive = await page.evaluate(async target => {
    const violation = new Promise<string>(resolve => {
      document.addEventListener('securitypolicyviolation', event => resolve(event.effectiveDirective), { once: true });
    });
    try {
      await fetch(target);
      return 'allowed';
    } catch {
      return Promise.race([violation, new Promise<string>(resolve => setTimeout(() => resolve('no policy event'), 1000))]);
    }
  }, probe);
  expect(directive).toBe('connect-src');
  expect(networkReached).toBe(false);
});

test('a background photo is rendered, saved separately and restored', async ({ page }) => {
  await page.goto('/');
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  await tools.getByRole('button', { name: 'Shape' }).click();
  await page.getByRole('combobox', { name: 'Shape', exact: true }).selectOption('canvas');
  await page.getByRole('combobox', { name: 'Fill', exact: true }).selectOption('photo');
  const fixture = await readFile(new URL('../../public/icon-192.png', import.meta.url));
  await page.locator('[data-background-photo]').setInputFiles({
    name: 'background.png', mimeType: 'image/png', buffer: fixture,
  });
  const preview = page.locator('canvas[aria-label="Portrait preview"]');
  const color = () => preview.evaluate((element: HTMLCanvasElement) =>
    [...element.getContext('2d')!.getImageData(64, 64, 1, 1).data]);
  await expect.poll(color).toEqual([101, 69, 233, 255]);
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.reload();
  await expect(preview).toHaveAttribute('width', '512');
  await expect.poll(color).toEqual([101, 69, 233, 255]);
});

test('precise framing, keyboard nudges and preview modes preserve undo history', async ({ page }) => {
  await page.goto('/');
  const preview = page.getByLabel('Portrait preview', { exact: true });
  const scale = page.getByRole('slider', { name: 'Scale', exact: true });
  const field = page.getByRole('spinbutton', { name: 'Scale value' });
  await field.fill('1.25');
  await field.press('Enter');
  await expect(scale).toHaveValue('1.25');
  await preview.press('ArrowRight');
  await expect(page.getByLabel('Horizontal position', { exact: true })).toHaveValue('0.51');

  const original = page.getByRole('button', { name: 'Original', exact: true });
  await original.click();
  await expect(original).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Reset framing' }).click();
  await expect(original).toHaveAttribute('aria-pressed', 'false');
  await expect(scale).toHaveValue('1');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(scale).toHaveValue('1.25');
  await expect(page.getByLabel('Horizontal position', { exact: true })).toHaveValue('0.51');
});

test('portrait and background filter choices survive a reload independently', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation');
  const warm = page.getByRole('button', { name: 'Warm', exact: true });
  const cool = page.getByRole('button', { name: 'Cool', exact: true });
  await nav.getByText('Shape').click();
  await page.locator('[data-background-photo]').setInputFiles(new URL('../../public/icon-192.png', import.meta.url).pathname);
  await cool.click();
  await nav.getByText('Color').click();
  await page.getByRole('button', { name: 'Use natural colors' }).click();
  await warm.click();
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.reload();
  await nav.getByText('Color').click();
  await expect(warm).toHaveAttribute('aria-pressed', 'true');
  await expect(cool).toHaveAttribute('aria-pressed', 'false');
  await nav.getByText('Shape').click();
  await expect(cool).toHaveAttribute('aria-pressed', 'true');
  await expect(warm).toHaveAttribute('aria-pressed', 'false');
});

test('cutout PNG uses the refined mask and original colors and proportions', async ({ page }) => {
  await page.goto('/');
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#2878a0';
    context.fillRect(8, 0, 112, 64);
    return canvas.toDataURL().split(',')[1];
  });
  await page.locator('[data-portrait-photo]').setInputFiles({
    name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64'),
  });
  const nav = page.getByRole('navigation');
  await nav.getByText('Cutout').click();
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await page.getByLabel('Portrait preview', { exact: true }).click();
  await nav.getByText('Export').click();
  await page.getByLabel('Longest edge').selectOption('512');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download cutout PNG' }).click();
  const png = await readFile((await (await download).path())!);
  const result = await page.evaluate(async encoded => {
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixel = (x: number) => [...context.getImageData(x, 128, 1, 1).data];
    return [image.width, image.height, pixel(0)[3], pixel(128), pixel(256)[3]];
  }, png.toString('base64'));
  expect(result).toEqual([512, 256, 0, [40, 120, 160, 255], 0]);
});
