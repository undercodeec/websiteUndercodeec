import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getPriceCards } from '../public/landing-primary/js/offbrand-wizard-flow.mjs';

test('public wizard offers one year of support for every web plan', () => {
  for (const project of ['Sitio Web', 'Landing Page', 'Tienda Online']) {
    const cards = getPriceCards(project);
    assert.equal(cards.length, 3);
    for (const card of cards) {
      assert.ok(card.features.some((feature) => /soporte/i.test(feature) && /1 año/i.test(feature)), card.label);
    }
  }
  assert.equal(getPriceCards('Sitio Web').find((card) => card.id === 'web-authority').price, 1100);
});

test('legacy plan cards show matching support and authority price', async () => {
  const source = await readFile('src/components/Preview/InnerPages.jsx', 'utf8');
  for (const name of ['landingPriceCards', 'sitioWebPriceCards', 'ecommercePriceCards']) {
    const section = source.split(`const ${name} = [`)[1].split('\n];')[0];
    assert.equal((section.match(/title: "(?:1 año de soporte|Soporte VIP prioritario por 1 año)/g) ?? []).length, 3, name);
  }
  assert.match(source, /id: 'autoridad',\s*price: 1100,\s*originalPrice: 2000,\s*discount: 45/);
});

test('contract selector uses the updated Autoridad minimum as its amount', async () => {
  const config = JSON.parse(await readFile('src/data/Preview/wizard-config.json', 'utf8'));
  const authority = config.sitioWeb.budgetRanges.find((plan) => plan.label === 'Plan de Autoridad');
  assert.equal(authority.min, 1100);

  const contracts = await readFile('src/components/Contratos/ContratosContent.tsx', 'utf8');
  assert.match(contracts, /plans:\s*wizardData\.sitioWeb\.budgetRanges/);
  assert.match(contracts, /montoTotal:\s*`\$\{plan\.min\}`/);
  assert.match(contracts, /\$\{plan\.min\}/);
});
