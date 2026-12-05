import { expect, test, type Page } from '@playwright/test';
import { parseRoute } from '../src/routing';
import { gridToScreen, screenToGrid } from '../src/engine/isoMath';
import { findPath } from '../src/engine/pathfinder';
import { samplePose } from '../src/engine/entityActions';

async function openSection(page: Page, name: string) {
  await page.getByRole('button', { name: 'INDEX', exact: false }).click();
  await page.locator('#piezas').getByRole('button', { name, exact: false }).click();
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.locator('#rotulo .section-eyebrow').click();
}
async function boardIdle(page: Page) { await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'BOARD_IDLE'); }

test('routing, projection and A* preserve their contracts', () => {
  expect(parseRoute('', null).locale).toBe('en');
  expect(parseRoute('#/en/projects/mini', 'zh')).toEqual({ locale: 'en', entity: 'projects', article: 'mini' });
  expect(parseRoute('', 'zh').locale).toBe('zh');
  expect(parseRoute('#/zh/notes/%E0%A4%A', 'en').article).toBeNull();
  const projected = gridToScreen(2, -3, 14, -10, 720, 450);
  expect(screenToGrid(projected.x, projected.y, 14, -10, 720, 450)).toEqual({ gx: 2, gy: -3 });
  const path = findPath({ gx: 0, gy: 0 }, { gx: 2, gy: 0 }, new Set(['1,0']));
  expect(path).toHaveLength(5); expect(path.some(p => p.gx === 1 && p.gy === 0)).toBe(false);
  const start = samplePose('projects', 'activate', 0, 0), held = samplePose('projects', 'hold', 0, 0), returned = samplePose('projects', 'return', 440, 0);
  expect(start.lift).toBe(0); expect(held.lift).toBe(8); expect(held.dogX).toBe(8); expect(held.dogY).toBe(4);
  expect(returned.lift).toBe(0); expect(returned.dogX).toBe(0); expect(returned.grip).toBe(0);
});

test('Chinese browser starts in English; dual canvases and offline assets render', async ({ page }) => {
  const errors: string[] = [], external: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:5173') && !request.url().startsWith('data:')) external.push(request.url()); });
  await page.goto('/'); await boardIdle(page); await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#board-canvas')).toHaveAttribute('width', '720');
  await expect(page.locator('#hud-canvas')).toHaveAttribute('height', '450');
  await page.screenshot({ path: 'test-results/desktop-lab.png', animations: 'disabled' });
  expect(errors).toEqual([]); expect(external).toEqual([]);
});

test('each Projects hardware opens the same page and both return together', async ({ page }) => {
  await page.goto('/');
  for (const x of [972, 1140]) {
    await page.mouse.click(x, 405);
    await expect(page).toHaveURL(/#\/en\/projects$/);
    await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ENTITY_ACTIVE');
    await expect(page.locator('#rotulo .project-list > li')).toHaveCount(4);
    await page.screenshot({ path: `test-results/projects-${x}.png`, animations: 'disabled' });
    await page.keyboard.press('Escape'); await boardIdle(page);
  }
});

test('all hardware sections, filters, BibTeX copy, and generated CV work', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await openSection(page, 'Publications');
  await page.getByRole('button', { name: 'VLA', exact: true }).click();
  await expect(page.locator('#rotulo .entry-list > li')).toHaveCount(1);
  await page.getByRole('button', { name: 'BibTeX', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Copied!');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('DexALOHA-Flow');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.keyboard.press('Escape'); await boardIdle(page);
  await openSection(page, 'About Me');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CV (PDF)', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('CV-example.pdf');
  await page.keyboard.press('Escape'); await boardIdle(page);
  await openSection(page, 'Blogs & Notes');
  await expect(page.locator('#rotulo .entry-list > li')).toHaveCount(2);
  await page.keyboard.press('Escape'); await boardIdle(page);
  await openSection(page, 'Contact');
  await page.getByRole('button', { name: 'alex@example.com' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied!');
});

test('language switch preserves project filter, active hardware and article', async ({ page }) => {
  await page.goto('/#/en/projects'); await expect(page.locator('#rotulo')).toBeVisible();
  await page.getByRole('button', { name: 'VLA', exact: true }).click();
  await page.getByRole('button', { name: '中', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  await expect(page.locator('#rotulo .project-list > li')).toHaveCount(2);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ENTITY_ACTIVE');
  await page.getByRole('link', { name: 'MiniALOHA-VLA' }).click();
  await expect(page.locator('#articulo')).toBeVisible();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page).toHaveURL(/#\/en\/projects\/minialoha-vla$/);
  await expect(page.locator('#article-title')).toHaveText('MiniALOHA-VLA');
  await expect(page.locator('#articulo')).toContainText('From demonstration to coordinated action');
  await page.screenshot({ path: 'test-results/desktop-reader.png' });
  await page.reload(); await expect(page.locator('#articulo')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('#rotulo')).toBeVisible();
  await page.keyboard.press('Escape'); await boardIdle(page);
});

test('direct bilingual notes, browser back and invalid article are handled', async ({ page }) => {
  await page.goto('/#/zh/notes/go2-livox-navigation');
  await expect(page.locator('#articulo')).toContainText('从一句话到一个可靠航点');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  await page.getByRole('button', { name: '← 返回', exact: true }).first().click();
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.goBack(); await expect(page.locator('#articulo')).toBeVisible();
  await page.goto('/#/en/projects/does-not-exist');
  await expect(page.locator('#article-title')).toHaveText('This entry could not be found.');
});

test('hidden hatch opens once, enters on second click, and stays open after exit', async ({ page }) => {
  await page.goto('/');
  await page.mouse.click(216, 558);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'HATCH_OPENING');
  await boardIdle(page);
  await page.screenshot({ path: 'test-results/hatch-open.png' });
  await page.mouse.click(216, 558);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ABYSS_ACTIVE');
  await page.mouse.move(950, 350);
  await page.screenshot({ path: 'test-results/sim2real-abyss.png' });
  await page.keyboard.press('Escape'); await boardIdle(page);
  await page.mouse.click(216, 558);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ABYSS_ACTIVE');
  await page.getByRole('button', { name: /RETURN TO LAB/ }).click(); await boardIdle(page);
});

test('keyboard, pan, retained camera, reduced motion, and muted preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.drag-hint')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.locator('#piezas button').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#rotulo')).toBeVisible();
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ENTITY_ACTIVE');
  await page.keyboard.press('Escape'); await boardIdle(page);
  await page.getByRole('button', { name: 'Sound effects: ON' }).click();
  await page.reload(); await expect(page.getByRole('button', { name: 'Sound effects: OFF' })).toBeVisible();
  await expect(page.locator('.drag-hint')).toHaveCount(0);
});

test('390×844 touch layout supports browsing and inner scrolling', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const page = await context.newPage(); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:5173/'); await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#board-canvas')).toHaveAttribute('width', '195');
  await expect(page.locator('#board-canvas')).toHaveAttribute('height', '422');
  await page.screenshot({ path: 'test-results/mobile-lab.png', animations: 'disabled', scale: 'css' });
  await page.getByRole('button', { name: 'INDEX', exact: false }).tap();
  await page.locator('#piezas').getByRole('button', { name: 'Projects', exact: false }).tap();
  await expect(page.locator('#rotulo')).toBeVisible();
  await expect(page).toHaveURL(/projects/);
  await page.screenshot({ path: 'test-results/mobile-projects.png', animations: 'disabled', scale: 'css' });
  await page.getByRole('button', { name: '中', exact: true }).tap();
  await page.locator('#rotulo .section-eyebrow').tap();
  await page.screenshot({ path: 'test-results/mobile-projects-zh.png', animations: 'disabled', scale: 'css' });
  expect(await page.locator('#rotulo').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('link', { name: 'Go2-VLN-Stack' }).tap();
  await expect(page.locator('#articulo')).toBeVisible();
  await page.locator('#articulo').evaluate(el => { el.scrollTop = 400; });
  expect(await page.locator('#articulo').evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth)).toBe(true);
  expect(errors).toEqual([]); await context.close();
});

test('Chinese canvas text contains only transparent or solid pixels', async ({ page }) => {
  await page.goto('/#/zh/about'); await expect(page.locator('.pixel-heading canvas')).toBeVisible();
  const alphas = await page.locator('.pixel-heading canvas').evaluate((element: HTMLCanvasElement) => {
    const data = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data;
    return [...new Set(Array.from(data).filter((_, i) => i % 4 === 3))].sort((a, b) => a - b);
  });
  expect(alphas).toEqual([0, 255]);
});

test('content images switch color and Markdown strips executable HTML', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const modulePath = '/src/content/projects.ts';
    const content = await import(modulePath);
    const image = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#007a66"/></svg>');
    content.projects[0].detailMarkdown.en += `\n\n![Inline research figure](${image})\n\n<script>window.unsafeMarkdown = true</script><img src="${image}" onerror="window.unsafeMarkdown = true" alt="Sanitization check">`;
  });
  await page.goto('/#/en/projects/go2-vln-stack');
  await expect(page.locator('#articulo')).toBeVisible();
  const image = page.getByRole('button', { name: 'RAW COLOR: Inline research figure' });
  await expect(image).toBeVisible();
  await expect(page.locator('.markdown script')).toHaveCount(0);
  await expect(page.locator('.markdown [onerror]')).toHaveCount(0);
  await page.getByRole('button', { name: 'RAW COLOR', exact: true }).click();
  await expect(page.locator('#articulo')).toHaveClass('raw-color');
  await image.click();
  await expect(page.locator('#articulo')).not.toHaveClass('raw-color');
});

test('cancelling a queued section does not reactivate it after return', async ({ page }) => {
  await page.goto('/#/en/about'); await expect(page.locator('#rotulo')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/en/projects'; });
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ENTITY_RETURNING');
  await page.keyboard.press('Escape'); await boardIdle(page);
  await expect(page).toHaveURL(/#\/en\/$/);
  await expect(page.locator('#rotulo')).toHaveCount(0);
});
