import { expect, test, type Page } from '@playwright/test';
import { parseRoute } from '../src/routing';
import { gridToScreen, screenToGrid } from '../src/engine/isoMath';
import { findPath } from '../src/engine/pathfinder';
import { samplePose } from '../src/engine/entityActions';

async function openSection(page: Page, name: string) {
  await page.keyboard.press('Tab');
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

test('all 5 hardware entities respond to distinct gestures and outer wings require panning', async ({ page }) => {
  await page.goto('/');
  // Verify bilingual identity (EN: Yibo Song + Welcome to my page., ZH: 宋翌博) & no INDEX button
  await expect(page.locator('.site-mark h1')).toHaveText('Yibo Song');
  await expect(page.locator('.site-mark p')).toHaveText('Welcome to my page.');
  await expect(page.locator('.top-hud').getByRole('button', { name: /INDEX/i })).toHaveCount(0);
  await page.getByRole('button', { name: '中', exact: true }).click();
  await expect(page.locator('.site-mark h1')).toHaveText('宋翌博');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.locator('.site-mark h1')).toHaveText('Yibo Song');

  // Click mid-right Micro Drone Easter-egg prop at (2, -2) -> (1168, 435)
  await page.mouse.click(1168, 435);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'BOARD_IDLE');

  // 1. About Me (Stereo RGB-D + Livox at 720, 400): Press & Hold (650ms) to scan
  await page.mouse.move(720, 400);
  await page.mouse.down();
  await page.waitForTimeout(760);
  await page.mouse.up();
  await expect(page).toHaveURL(/#\/en\/about$/);
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.screenshot({ path: 'test-results/about-humanoid.png', animations: 'disabled' });
  await page.keyboard.press('Escape'); await boardIdle(page);

  // 2. Pan up to Publications (GPU Compute Rack at 384, 320): Pull blade out ↘
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
  await page.mouse.move(384, 320);
  await page.mouse.down();
  await page.mouse.move(465, 390, { steps: 10 });
  await page.mouse.up();
  await expect(page).toHaveURL(/#\/en\/publications$/);
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.keyboard.press('Escape'); await boardIdle(page);

  // 3. Pan down to Contact (Waypoint Flag at 944, 550): Rapid 3x Tap to hoist (1 tap does NOT open!)
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
  await page.mouse.click(944, 550);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'BOARD_IDLE');
  await page.mouse.click(944, 550);
  await page.mouse.click(944, 550);
  await expect(page).toHaveURL(/#\/en\/contact$/);
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.keyboard.press('Escape'); await boardIdle(page);

  // 4. Pan right to discover outer-right Projects (ALOHA Dual-Arm at 736, 260): Pull UP to grasp & lift cube
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowRight');
  await page.screenshot({ path: 'test-results/desktop-pan-right.png', animations: 'disabled' });
  await page.mouse.move(736, 260);
  await page.mouse.down();
  await page.mouse.move(736, 170, { steps: 10 });
  await page.mouse.up();
  await expect(page).toHaveURL(/#\/en\/projects$/);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ENTITY_ACTIVE');
  await expect(page.locator('#rotulo .project-list > li')).toHaveCount(3);
  await page.screenshot({ path: 'test-results/projects-arms.png', animations: 'disabled' });
  await page.keyboard.press('Escape'); await boardIdle(page);

  // 5. Pan far left to discover outer-left Blogs & Notes (Lab Research Desk at 592, 425): Swipe LEFT ← to turn notebook page
  for (let i = 0; i < 32; i++) await page.keyboard.press('ArrowLeft');
  await page.screenshot({ path: 'test-results/desktop-pan-left.png', animations: 'disabled' });
  await page.mouse.move(612, 425);
  await page.mouse.down();
  await page.mouse.move(532, 425, { steps: 10 });
  await page.mouse.up();
  await expect(page).toHaveURL(/#\/en\/notes$/);
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.screenshot({ path: 'test-results/notes-desk.png', animations: 'disabled' });
  await page.keyboard.press('Escape'); await boardIdle(page);
});

test('all hardware sections render resume content and respect peer-review anonymity', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await openSection(page, 'Publications');
  await expect(page.locator('#rotulo .entry-list > li')).toHaveCount(3);
  const pubText = await page.locator('#rotulo').innerText();
  expect(pubText).toContain('[UNDER REVIEW]');
  expect(pubText).not.toMatch(/CVPR|T-PAMI|T-CSVT|180-3795-2020/i);
  await expect(page.getByRole('button', { name: 'BibTeX', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Navigation', exact: true }).click();
  await expect(page.locator('#rotulo .entry-list > li')).toHaveCount(1);
  await page.keyboard.press('Escape'); await boardIdle(page);
  await openSection(page, 'About Me');
  await expect(page.locator('#rotulo')).toContainText('UESTC');
  await expect(page.locator('#rotulo')).toContainText('3.99/4.0');
  await expect(page.getByRole('button', { name: 'Download CV (PDF)' })).toHaveCount(0);
  await page.keyboard.press('Escape'); await boardIdle(page);
  await openSection(page, 'Blogs & Notes');
  await expect(page.locator('#rotulo .empty-state')).toHaveText('No notes published yet.');
  await page.keyboard.press('Escape'); await boardIdle(page);
  await openSection(page, 'Contact');
  await page.getByRole('button', { name: 'yibo_song@std.uestc.edu.cn' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied!');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('yibo_song@std.uestc.edu.cn');
});

test('language switch preserves project filter, active hardware and article', async ({ page }) => {
  await page.goto('/#/en/projects'); await expect(page.locator('#rotulo')).toBeVisible();
  await page.getByRole('button', { name: 'VLA', exact: true }).click();
  await expect(page.locator('#rotulo .project-list > li')).toHaveCount(2);
  await page.getByRole('button', { name: '中', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  await expect(page).toHaveURL(/#\/zh\/projects$/);
  await expect(page.locator('#rotulo .project-list > li')).toHaveCount(2);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ENTITY_ACTIVE');
  await page.getByRole('link', { name: '基于快慢脑 Harness 架构的多机协同智能摄影系统' }).click();
  await expect(page.locator('#articulo')).toBeVisible();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page).toHaveURL(/#\/en\/projects\/harness-multi-robot-cinematography$/);
  await expect(page.locator('#article-title')).toHaveText('Fast-Slow Brain Harness Multi-Robot Cinematography System');
  await expect(page.locator('#articulo')).toContainText('100 ms');
  await page.screenshot({ path: 'test-results/desktop-reader.png' });
  await page.reload(); await expect(page.locator('#articulo')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('#rotulo')).toBeVisible();
  await page.keyboard.press('Escape'); await boardIdle(page);
});

test('direct bilingual sections, browser back and invalid article are handled', async ({ page }) => {
  await page.goto('/#/zh/notes');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  await expect(page.locator('#rotulo .empty-state')).toHaveText('暂无博客与笔记，敬请期待。');
  await page.goto('/#/en/projects/does-not-exist');
  await expect(page.locator('#article-title')).toHaveText('This entry could not be found.');
  await page.getByRole('button', { name: '← Back', exact: true }).first().click();
  await expect(page.locator('#rotulo')).toBeVisible();
  await page.goBack(); await expect(page.locator('#articulo')).toBeVisible();
});

test('hidden hatch opens, sends iEbo diving in from front, and exits with iEbo emerging + lid auto-closing', async ({ page }) => {
  await page.goto('/');
  await page.mouse.click(272, 450);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'HATCH_OPENING');
  await boardIdle(page);
  await page.screenshot({ path: 'test-results/hatch-open.png' });
  await page.mouse.click(272, 450);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'DOG_ENTERING_HATCH');
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ABYSS_ACTIVE', { timeout: 10000 });
  await page.mouse.move(950, 350);
  await page.screenshot({ path: 'test-results/sim2real-abyss.png' });
  // Exit abyss: iEbo leaps out front first, then hatch lid automatically closes back to BOARD_IDLE
  await page.keyboard.press('Escape');
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'DOG_EXITING_HATCH');
  await boardIdle(page);
  // Because the lid auto-closed, clicking once re-opens it, and clicking again enters abyss!
  await page.mouse.click(272, 450);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'HATCH_OPENING');
  await boardIdle(page);
  await page.mouse.click(272, 450);
  await expect(page.locator('#board-canvas')).toHaveAttribute('data-phase', 'ABYSS_ACTIVE', { timeout: 10000 });
  await page.getByRole('button', { name: /RETURN TO LAB/ }).click();
  await boardIdle(page);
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
  await page.goto('http://127.0.0.1:5173/#/en/projects');
  await expect(page.locator('#rotulo')).toBeVisible();
  await expect(page).toHaveURL(/projects/);
  await page.screenshot({ path: 'test-results/mobile-projects.png', animations: 'disabled', scale: 'css' });
  await page.getByRole('button', { name: '中', exact: true }).tap();
  await page.locator('#rotulo .section-eyebrow').tap();
  await page.screenshot({ path: 'test-results/mobile-projects-zh.png', animations: 'disabled', scale: 'css' });
  expect(await page.locator('#rotulo').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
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
    content.projects.push({
      id: 'sanitization-test',
      domain: 'vla',
      title: { en: 'Sanitization Test', zh: '安全测试' },
      year: '2026',
      tags: ['Test'],
      tagline: { en: 'Synthetic test entry.', zh: '测试条目。' },
      detailMarkdown: {
        en: `![Inline research figure](${image})\n\n<script>window.unsafeMarkdown = true</script><img src="${image}" onerror="window.unsafeMarkdown = true" alt="Sanitization check">`,
        zh: `![Inline research figure](${image})`,
      },
    });
  });
  await page.goto('/#/en/projects/sanitization-test');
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
