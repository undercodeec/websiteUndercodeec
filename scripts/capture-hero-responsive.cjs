// Run after `pnpm dev --port 3107`: node scripts/capture-hero-responsive.cjs
const { chromium } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');

const baseURL = process.env.HERO_URL || 'http://127.0.0.1:3107';
const output = path.resolve(process.env.HERO_OUTPUT || 'artifacts/hero-responsive-20261202');
const viewports = [
  ['celular-390x844', 390, 844],
  ['tablet-767x1024', 767, 1024],
  ['tablet-768x1024', 768, 1024],
  ['laptop-1366x768', 1366, 768],
  ['escritorio-1920x1080', 1920, 1080],
];

async function main() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch(process.env.HERO_GPU === '1' ? {
    args: ['--enable-unsafe-webgpu', '--enable-webgpu-developer-features',
      '--enable-features=Vulkan,WebGPUDeveloperFeatures', '--use-angle=swiftshader'],
  } : {});
  const results = [];
  try {
    for (const [name, width, height] of viewports) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.locator('[data-page="home"] [home-hero]').waitFor({ timeout: 20000 });
        await page.locator('[preloader]').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {});
        if (width > 767) {
          await page.locator('.hero-particles-canvas-ready canvas').waitFor({ state: 'visible', timeout: 18000 }).catch(() => {});
        }
        const canvas = await page.evaluate(() => {
          const clip = document.querySelector('[data-page="home"] [home-hero] .hero-particles');
          const node = clip?.querySelector('canvas');
          if (!node) return { present: false, ready: false, gridVisible: !!document.querySelector('[data-page="home"] .mobile-hero-grid') };
          const bounds = node.getBoundingClientRect();
          const context = node.classList.contains('home-hero-particles-fallback') ? node.getContext('2d') : null;
          let paintedPixels = null;
          if (context && node.width && node.height) {
            const pixels = context.getImageData(0, 0, node.width, node.height).data;
            paintedPixels = 0;
            for (let index = 3; index < pixels.length; index += 4) if (pixels[index] !== 0) paintedPixels++;
          }
          return {
            present: true, ready: clip.classList.contains('hero-particles-canvas-ready'),
            renderer: context ? '2D fallback' : 'WebGPU', paintedPixels,
            width: node.width, height: node.height,
            visible: getComputedStyle(node).display !== 'none' && bounds.width > 0 && bounds.height > 0,
            gridVisible: !!document.querySelector('[data-page="home"] .mobile-hero-grid'),
          };
        });
        if (canvas.renderer === '2D fallback') {
          canvas.movingPixels = await page.evaluate(async () => {
            const node = document.querySelector('[data-page="home"] [home-hero] canvas');
            const context = node.getContext('2d');
            const before = context.getImageData(0, 0, node.width, node.height).data;
            await new Promise((resolve) => setTimeout(resolve, 500));
            const after = context.getImageData(0, 0, node.width, node.height).data;
            let changed = 0;
            for (let i = 0; i < before.length; i += 64) {
              if (before[i] !== after[i] || before[i + 3] !== after[i + 3]) changed++;
            }
            return changed;
          });
        }
        await page.screenshot({ path: path.join(output, `${name}.png`), animations: 'disabled' });
        if (canvas.present) {
          const node = page.locator('[data-page="home"] [home-hero] canvas').first();
          const first = await node.screenshot({ path: path.join(output, `${name}-fotograma-1.png`) });
          await page.waitForTimeout(500);
          const second = await node.screenshot({ path: path.join(output, `${name}-fotograma-2.png`) });
          canvas.framesDiffer = !first.equals(second);
        }
        const rejectButton = page.locator('[data-reject]');
        if (await rejectButton.count()) {
          await rejectButton.click();
          await page.screenshot({ path: path.join(output, `${name}-sin-banner.png`), animations: 'disabled' });
        }
        results.push({ viewport: name, canvas, pageErrors: errors, screenshot: `${name}.png`, cleanScreenshot: `${name}-sin-banner.png` });
        console.log(`${name}: ${JSON.stringify(canvas)}; page errors: ${errors.length}`);
      } catch (error) {
        results.push({ viewport: name, error: error.message, pageErrors: errors });
        console.error(`${name}: ${error.message}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  await fs.writeFile(path.join(output, 'resultados.json'), JSON.stringify(results, null, 2));
  if (results.some(({ viewport, canvas, error }) => {
    if (error) return true;
    if (viewport.startsWith('celular') || viewport.includes('767x')) return canvas?.present;
    return !canvas?.ready || !canvas.visible || !canvas.framesDiffer ||
      (canvas.renderer === '2D fallback' && (!canvas.paintedPixels || !canvas.movingPixels));
  })) {
    process.exitCode = 1;
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
