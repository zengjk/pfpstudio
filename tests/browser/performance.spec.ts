import { expect, test } from '@playwright/test';

test('records editor interaction and 2048-pixel export timings', async ({ page }, info) => {
  await page.goto('/');
  const tools = page.getByRole('navigation', { name: 'Editor tools' });
  const canvas = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(canvas).toHaveAttribute('width', '512');
  const slider = page.getByLabel('Horizontal position', { exact: true });
  await expect(slider).toBeVisible();
  const sliderMs = await slider.evaluate((element: HTMLInputElement) => {
    return new Promise<number>(resolve => {
      const start = performance.now();
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setValue.call(element, '0.62');
      element.dispatchEvent(new Event('input', { bubbles: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)));
    });
  });
  await expect(slider).toHaveValue('0.62');
  const bounds = (await canvas.boundingBox())!;
  const pointer = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  await page.mouse.move(pointer.x, pointer.y);
  await page.mouse.down();
  const dragStarted = performance.now();
  await page.mouse.move(pointer.x + Math.min(40, bounds.width / 4), pointer.y, { steps: 12 });
  const dragMs = performance.now() - dragStarted;
  await page.mouse.up();

  await tools.getByRole('button', { name: 'Export' }).click();
  await page.getByLabel('Longest edge').selectOption('2048');
  const download = page.waitForEvent('download');
  const exportStarted = performance.now();
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  await (await download).path();
  const exportMs = performance.now() - exportStarted;
  await info.attach('editor-timings.json', {
    body: JSON.stringify({ sliderToTwoFramesMs: sliderMs, automatedDragTwelveStepsMs: dragMs, download2048Ms: exportMs }, null, 2),
    contentType: 'application/json',
  });
});
