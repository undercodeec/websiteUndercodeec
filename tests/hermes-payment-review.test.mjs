import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('CRM routes payment-review SSE to a distinct operator alert and the matching Inbox', () => {
  const shell = source('../src/app/admin/crm/_components/CrmShell.jsx');
  const inbox = source('../src/app/admin/crm/inbox/page.jsx');
  const api = source('../src/lib/hermes/api.js');
  assert.match(api, /HERMES_PAYMENT_REVIEW_EVENT = "hermes:payment-review"/);
  assert.match(shell, /event\.type === "payment_review_needed"/);
  assert.match(shell, /receivedProofIds\.current\.has\(messageId\)/);
  assert.match(shell, /Comprobantes por revisar/);
  assert.match(shell, /markCustomerMessageRead\(review\.proofMessageId\)/);
  assert.match(inbox, /addEventListener\(HERMES_PAYMENT_REVIEW_EVENT, handlePaymentReview\)/);
  assert.match(inbox, /event\.detail\?\.conversationId === selectedId/);
});

test('CRM never equates an uploaded file or an approved decision with a delivered WhatsApp notice', () => {
  const inbox = source('../src/app/admin/crm/inbox/page.jsx');
  assert.match(inbox, /El archivo no confirma el pago/);
  assert.match(inbox, /Aprobación guardada\. Verifica abajo si se envió el aviso/);
  assert.match(inbox, /requestError\?\.status === 409/);
  assert.match(inbox, /transfer\.decisionNotice\?\.status === 'CONFIRMED'/);
  assert.match(inbox, /No enviado; requiere seguimiento del operador/);
});
