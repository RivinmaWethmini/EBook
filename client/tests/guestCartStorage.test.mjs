import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readGuestCart,
  writeGuestCart,
  clearGuestCartStorage,
} from '../src/utils/guestCartStorage.js';

function installMockLocalStorage() {
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem(key) {
        return store.has(key) ? store.get(key) : null;
      },
      setItem(key, value) {
        store.set(key, String(value));
      },
      removeItem(key) {
        store.delete(key);
      },
    },
  };
  return store;
}

test('guestCartStorage persists non-sensitive cart items across reads and clears cleanly', () => {
  installMockLocalStorage();

  assert.deepEqual(readGuestCart(), []);

  writeGuestCart([
    {
      bookId: '507f1f77bcf86cd799439011',
      format: 'Paperback',
      quantity: 2,
      title: 'Effective Java Patterns',
      author: 'Nimal Perera',
      coverUrl: '/api/books/507f1f77bcf86cd799439011/cover',
      tamperedPrice: 1, // Must not be persisted
    },
  ]);

  const reloaded = readGuestCart();
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].bookId, '507f1f77bcf86cd799439011');
  assert.equal(reloaded[0].format, 'Paperback');
  assert.equal(reloaded[0].quantity, 2);
  assert.equal('tamperedPrice' in reloaded[0], false);

  clearGuestCartStorage();
  assert.deepEqual(readGuestCart(), []);
});
