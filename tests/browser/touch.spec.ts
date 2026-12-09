import { expect, test } from '@playwright/test';

test('touch pinch and rotation apply as one undoable edit', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Uses Chromium touch input through CDP.');
  await page.goto('/');
  const canvas = page.locator('canvas[aria-label="Portrait preview"]');
  await expect(canvas).toHaveAttribute('width', '512');
  const bounds = (await canvas.boundingBox())!;
  const x = Math.round(bounds.x + bounds.width / 2);
  const y = Math.round(bounds.y + bounds.height / 2);
  const client = await context.newCDPSession(page);
  try {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: x - 30, y, id: 0 }, { x: x + 30, y, id: 1 }],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - 50, id: 0 }, { x, y: y + 50, id: 1 }],
    });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await client.detach();
  }
  const scale = page.getByLabel('Scale', { exact: true });
  const rotation = page.getByLabel('Rotation', { exact: true });
  await expect(scale).toHaveValue('1.67');
  await expect(rotation).toHaveValue('90');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(scale).toHaveValue('1');
  await expect(rotation).toHaveValue('0');
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});
