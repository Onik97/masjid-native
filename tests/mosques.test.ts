/// <reference types="bun" />
import { expect, mock, test } from 'bun:test';

// The store persists through expo-sqlite, which only exists on the phone.
mock.module('expo-sqlite/kv-store', () => ({ default: {} }));
const { migrateMosques, useMosques } = await import('../src/features/mosques/store');

test('saved mosques keep their id and name; only ones with a known Masjidbox id get it', () => {
  const v1 = {
    mosques: [
      { id: 'suleymaniye', name: 'Suleymaniye', source: { key: 'PxlRvTyAKL9BxvCG_zoqR' } },
      { id: 'sahabah', name: 'Sahabah', source: { key: 'qr5YbXShClECg8qrrg9sa' } },
      { id: 'shahporan', name: 'Shahporan', source: { slug: 'shahporan' } },
    ],
  };
  expect(migrateMosques(v1)).toEqual({
    mosques: [
      { id: 'suleymaniye', name: 'Suleymaniye', masjid: undefined },
      { id: 'sahabah', name: 'Sahabah', masjid: 'msj_ds62039osv' },
      { id: 'shahporan', name: 'Shahporan', masjid: undefined },
    ],
  });
  // Anything else passes through for the store's own check to reject.
  expect(migrateMosques({ mosques: 'nope' })).toEqual({ mosques: 'nope' });
});

test('an old saved list survives the update: the store reads it back through migrate and merge', async () => {
  const saved = new Map<string, string>([
    [
      'mosques',
      JSON.stringify({
        version: 1,
        state: {
          mosques: [
            { id: 'suleymaniye', name: 'Suleymaniye', source: { key: 'PxlRvTyAKL9BxvCG_zoqR' } },
            { id: 'sahabah', name: 'Sahabah', source: { key: 'qr5YbXShClECg8qrrg9sa' } },
          ],
        },
      }),
    ],
  ]);
  mock.module('expo-sqlite/kv-store', () => ({
    default: {
      getItemSync: (key: string) => saved.get(key) ?? null,
      setItemSync: (key: string, value: string) => saved.set(key, value),
      removeItemSync: (key: string) => saved.delete(key),
    },
  }));
  await useMosques.persist.rehydrate();
  expect(useMosques.getState().mosques).toEqual([
    { id: 'suleymaniye', name: 'Suleymaniye', masjid: undefined },
    { id: 'sahabah', name: 'Sahabah', masjid: 'msj_ds62039osv' },
  ]);
});
