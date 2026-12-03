import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile('public/landing-primary/js/home-hero-particles.js', 'utf8');

function harness({ mobile = false, gpu = {} } = {}) {
  const timers = new Map();
  const frames = [];
  const media = { matches: mobile, listeners: new Set(), addEventListener(_, fn) { this.listeners.add(fn); }, removeEventListener(_, fn) { this.listeners.delete(fn); }, change(matches) { this.matches = matches; for (const fn of [...this.listeners]) fn({ matches }); } };
  const reduced = { ...media, matches: false, listeners: new Set() };
  const host = { clientWidth: 1000, clientHeight: 600, replaceChildren() { this.canvas = null; }, append(canvas) { this.canvas = canvas; }, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const clip = { dataset: {}, isConnected: true, classList: { add() {}, remove() {} }, style: { setProperty() {} }, querySelector: () => host, setAttribute() {} };
  const hero = { closest: (selector) => selector === '[data-page="home"]' ? {} : null, querySelector: (selector) => selector === '.mobile-hero-grid' ? clip : null, prepend() {}, addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ top: 0, bottom: 600, height: 600 }) };
  const context = { setTransform() {}, clearRect() {}, fillRect() {}, fillText() {}, drawImage() {} };
  const scope = {
    document: { readyState: 'complete', hidden: false, querySelector: (selector) => selector === '[data-page="home"] [home-hero]' ? hero : null, createElement: (tag) => tag === 'canvas' ? { style: {}, getContext: () => context } : clip, addEventListener() {}, removeEventListener() {} },
    navigator: { gpu: { requestAdapter: () => gpu } },
    matchMedia: (query) => query === '(max-width: 767px)' ? media : reduced,
    innerWidth: 1000, innerHeight: 700, devicePixelRatio: 1,
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; }, cancelAnimationFrame() {},
    setTimeout(fn) { const id = timers.size + 1; timers.set(id, fn); return id; }, clearTimeout(id) { timers.delete(id); },
    addEventListener() {}, removeEventListener() {},
    performance: { now: () => 100 },
  };
  scope.window = scope;
  runInNewContext(source, scope);
  const flushFrames = () => { for (const fn of frames.splice(0)) fn(100); };
  const fireTimers = () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } };
  return { scope, media, reduced, host, clip, flushFrames, fireTimers, timers };
}

test('home initialized on mobile mounts after widening and disposes after narrowing', async () => {
  const app = harness({ mobile: true, gpu: null });
  app.flushFrames();
  app.fireTimers();
  assert.equal(app.clip.dataset.heroParticlesMounted, undefined);
  app.media.change(false);
  await new Promise(setImmediate);
  assert.equal(app.clip.dataset.heroParticlesMounted, 'true');
  assert.ok(app.host.canvas, '2D fallback appears when WebGPU is absent');
  app.media.change(true);
  assert.equal(app.clip.dataset.heroParticlesMounted, undefined);
  app.media.change(false);
  await new Promise(setImmediate);
  assert.ok(app.host.canvas, '2D fallback remounts on desktop');
});

test('hung WebGPU adapter degrades to 2D, including without IntersectionObserver', async () => {
  const app = harness({ gpu: new Promise(() => {}) });
  app.flushFrames();
  app.fireTimers(); // delayed home mount
  assert.equal(app.host.canvas, undefined);
  app.fireTimers(); // GPU watchdog
  assert.ok(app.host.canvas);
  app.media.change(true);
  assert.equal(app.host.canvas, null);
});

test('home honors changes to reduced motion', async () => {
  const app = harness({ gpu: null });
  app.flushFrames();
  app.fireTimers();
  await new Promise(setImmediate);
  assert.ok(app.host.canvas);
  app.reduced.change(true);
  assert.equal(app.host.canvas, null);
  app.reduced.change(false);
  await new Promise(setImmediate);
  assert.ok(app.host.canvas);
});
