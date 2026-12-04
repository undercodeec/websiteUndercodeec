import assert from 'node:assert/strict';
import test from 'node:test';
import { createPaymentMutationLocks } from '../src/lib/hermes/payment-mutation-lock.mjs';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

test('start and decision share synchronous exclusion, including during manual resolution', () => {
  const locks = createPaymentMutationLocks(memoryStorage());
  assert.equal(locks.begin('a'), true);
  assert.equal(locks.begin('a'), false);
  assert.equal(locks.resolve('a'), false);
  assert.equal(locks.begin('b'), true);
  locks.finish('a', true);
  assert.equal(locks.locked('a'), false);
  assert.equal(locks.locked('b'), true);
});

test('ambiguous request remains locked across pending reads and reload until explicit resolution', () => {
  const storage = memoryStorage();
  const locks = createPaymentMutationLocks(storage);
  assert.equal(locks.begin('a'), true);
  locks.finish('a', false);
  // A pending read says nothing about a server request still in flight.
  const pendingRead = { status: 'PROOF_RECEIVED' };
  assert.equal(pendingRead.status, 'PROOF_RECEIVED');
  assert.equal(locks.begin('a'), false);
  const reloaded = createPaymentMutationLocks(storage);
  assert.equal(reloaded.locked('a'), true);
  assert.equal(reloaded.resolve('a'), true);
  assert.equal(reloaded.begin('a'), true);
});

test('reload during an in-flight request retains the unresolved lock', () => {
  const storage = memoryStorage();
  const first = createPaymentMutationLocks(storage);
  assert.equal(first.begin('a'), true);
  assert.equal(createPaymentMutationLocks(storage).begin('a'), false);
});

test('storage failures fail closed', () => {
  const locks = createPaymentMutationLocks({ getItem() { throw Error('denied'); } });
  assert.equal(locks.locked('a'), true);
  assert.equal(locks.begin('a'), false);
  assert.equal(locks.resolve('a'), false);
});
