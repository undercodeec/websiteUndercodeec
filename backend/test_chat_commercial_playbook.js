const assert = require('assert');
const {
  buildCommercialSnapshot,
  buildWhatsAppUrl,
  classifyCommercialIntent,
  getStaticChatReply,
  SYSTEM_INSTRUCTION,
} = require('./chatCommercialPlaybook');

function assertIncludes(value, expected) {
  assert.ok(
    String(value).includes(expected),
    `Expected "${value}" to include "${expected}"`
  );
}

const priceIntent = classifyCommercialIntent('Cuanto cuesta una pagina web?');
assert.strictEqual(priceIntent.intent, 'faq_price');
assert.strictEqual(priceIntent.shouldOfferPayment, false);

// Primer toque de precio: rango gancho (una landing), no la tabla completa.
const priceReply = getStaticChatReply('Cuanto cuesta una pagina web?');
assertIncludes(priceReply, 'desde $80');
assertIncludes(priceReply, 'Para no recomendarte algo que no necesitas');
assert.ok(!priceReply.includes('tienda online desde'), 'El primer toque no debe volcar todos los planes');

// Tanto las plantillas como el contexto del modelo reflejan el contrato comercial.
for (const query of ['Cuanto cuesta el plan Autoridad?', 'Precio Autoridad']) {
  const reply = getStaticChatReply(query);
  assertIncludes(reply, 'USD 1.100');
  assertIncludes(reply, 'un año de soporte');
}
for (const query of ['Que soporte incluye la landing?', 'Soporte del sitio web', 'La tienda online tiene soporte?', 'Cuanto soporte incluye el plan?']) {
  const reply = getStaticChatReply(query);
  assertIncludes(reply, 'Landing Page, Sitio Web y Tienda Online');
  assertIncludes(reply, 'un año de soporte');
}
assertIncludes(getStaticChatReply('Incluye hosting?'), 'un año de soporte');
assertIncludes(SYSTEM_INSTRUCTION, 'Plan Autoridad de Sitio Web: USD 1.100');
assertIncludes(SYSTEM_INSTRUCTION, 'Todos los planes de Landing Page, Sitio Web y Tienda Online incluyen un año de soporte');

// Una solicitud de asesor tiene prioridad sobre la consulta del plan.
const authorityHandoff = getStaticChatReply('Quiero hablar con un asesor sobre el precio del plan Autoridad');
assertIncludes(authorityHandoff, 'hablar con ventas por WhatsApp');
assert.ok(!authorityHandoff.includes('USD 1.100'));

// No atribuir soporte web al software o aplicaciones, incluso si preguntan precio.
for (const query of ['Que soporte tiene mi app?', 'El software incluye soporte?', 'Precio del mantenimiento de aplicaciones', 'Soporte de mi plataforma web']) {
  assert.strictEqual(getStaticChatReply(query), null, query);
}
assertIncludes(getStaticChatReply('Que soporte incluyen?'), 'un año de soporte');
const personRequest = 'Quiero hablar con una persona sobre el precio del plan autoridad';
assert.strictEqual(classifyCommercialIntent(personRequest).intent, 'human_handoff');
assertIncludes(getStaticChatReply(personRequest), 'hablar con ventas por WhatsApp');
assert.strictEqual(getStaticChatReply('Qué soporte tiene el plan autoridad de mi app'), null);
const appHistory = [
  { role: 'user', content: 'Quiero una app para mi negocio' },
  { role: 'assistant', content: 'Cuentame que necesitas' },
  { role: 'user', content: '¿Cuánto soporte incluye?' },
];
assert.strictEqual(getStaticChatReply('¿Cuánto soporte incluye?', appHistory), null);
assert.strictEqual(getStaticChatReply('¿Cuánto soporte incluye?', appHistory, { botMode: true }), null);
assertIncludes(getStaticChatReply('¿Cuánto soporte incluye la landing?', appHistory, { botMode: true }), 'un año de soporte');
assertIncludes(getStaticChatReply('¿Cuánto soporte incluye?', [{ role: 'user', content: 'Necesito una tienda online' }], { botMode: true }), 'un año de soporte');
assert.strictEqual(getStaticChatReply('¿Cuánto cuesta?', appHistory, { botMode: true }), null);

// "Cotizar un proyecto nuevo" ya no se trata como consulta de precios:
// debe pasar a diagnostico (sin respuesta estatica de precios).
const quoteIntent = classifyCommercialIntent('Quiero cotizar un proyecto nuevo');
assert.notStrictEqual(quoteIntent.intent, 'faq_price');
assert.strictEqual(getStaticChatReply('Quiero cotizar un proyecto nuevo'), null);

// En seguimiento (mas de un turno del usuario) las intenciones consultivas
// las maneja el modelo con contexto: no se repite el bloque estatico.
const followUpHistory = [
  { role: 'assistant', content: 'Hola, soy Karen.' },
  { role: 'user', content: 'Quiero cotizar un proyecto nuevo' },
  { role: 'assistant', content: 'Cual es el objetivo principal?' },
  { role: 'user', content: 'Ya compre hosting y quiero saber el costo total y el tiempo' },
];
assert.strictEqual(getStaticChatReply('Ya compre hosting y quiero saber el costo total', followUpHistory), null);
// El primer toque de precio si conserva la respuesta estatica barata.
assert.ok(getStaticChatReply('Cuanto cuesta una pagina web?', [{ role: 'user', content: 'Cuanto cuesta una pagina web?' }]));

const seoIntent = classifyCommercialIntent('Quiero aparecer en Google con SEO');
assert.strictEqual(seoIntent.intent, 'seo_marketing');

const seoReply = getStaticChatReply('Hacen Google Ads y SEO?');
assertIncludes(seoReply, 'SEO basico inicia desde $50');
assertIncludes(seoReply, 'SEO organico, anuncios pagados o ambos');

const handoffIntent = classifyCommercialIntent('Quiero hablar con un asesor por WhatsApp');
assert.strictEqual(handoffIntent.intent, 'human_handoff');

const purchaseIntent = classifyCommercialIntent('Me interesa, quiero empezar. Como pago?');
assert.strictEqual(purchaseIntent.intent, 'purchase_ready');
assert.strictEqual(purchaseIntent.shouldOfferPayment, true);
assert.strictEqual(getStaticChatReply('Me interesa, quiero empezar. Como pago?'), null);

const hotSnapshot = buildCommercialSnapshot('Tengo presupuesto de $500, es urgente y quiero captar clientes por WhatsApp');
assert.ok(hotSnapshot.leadScore >= 65, `Expected commercial score >= 65, got ${hotSnapshot.leadScore}`);
assert.strictEqual(hotSnapshot.shouldOfferPayment, false);

const urlSnapshot = buildCommercialSnapshot('Mi web actual es https://example.com y quiero mejorarla');
assert.strictEqual(urlSnapshot.intent, 'redesign');
assert.ok(urlSnapshot.leadScore >= 40, `Expected URL redesign score >= 40, got ${urlSnapshot.leadScore}`);

const waUrl = buildWhatsAppUrl('seo_marketing', { name: 'Ana', projectType: 'Aparecer en Google' });
assertIncludes(decodeURIComponent(waUrl), 'Ana');
assertIncludes(decodeURIComponent(waUrl), 'Aparecer en Google');

console.log('chatCommercialPlaybook tests passed');
