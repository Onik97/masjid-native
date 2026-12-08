import { storage } from '@/lib/storage';
import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** `masjid` is the Masjidbox id (msj_…); a mosque saved before Masjidbox's new API has none until it is added again. */
const MosqueSchema = z.object({ id: z.string(), name: z.string(), masjid: z.string().optional() });
export type Mosque = z.infer<typeof MosqueSchema>;

/** Not on Masjidbox's API; its times come from its own website, keyed by this id. */
export const SULEYMANIYE: Mosque = { id: 'suleymaniye', name: 'Suleymaniye' };

const DEFAULT_MOSQUES: Mosque[] = [SULEYMANIYE, { id: 'sahabah', name: 'Sahabah', masjid: 'msj_ds62039osv' }];

// The old widget keys and slugs that have a known Masjidbox id. Suleymaniye isn't on the new API.
const MIGRATED: Record<string, string> = { qr5YbXShClECg8qrrg9sa: 'msj_ds62039osv' };

/** Version 1 stored `source: { key } | { slug }`; version 2 stores the Masjidbox id. */
export function migrateMosques(stored: unknown) {
  const old = z
    .object({
      mosques: z.array(
        z.object({ id: z.string(), name: z.string(), source: z.record(z.string(), z.string()) }),
      ),
    })
    .safeParse(stored);
  if (!old.success) return stored;
  return {
    mosques: old.data.mosques.map(({ id, name, source }) => ({
      id,
      name,
      masjid: MIGRATED[source.key ?? source.slug ?? ''],
    })),
  };
}

type MosquesState = {
  mosques: Mosque[];
  /** Adds a mosque, at `index` when restoring one that was just removed. */
  add: (mosque: Mosque, index?: number) => void;
  remove: (id: string) => void;
  /** Moves the mosque at `from` to `to`, for drag-to-reorder. */
  move: (from: number, to: number) => void;
};

export const useMosques = create<MosquesState>()(
  persist(
    (set) => ({
      mosques: DEFAULT_MOSQUES,
      add: (mosque, index) =>
        set((s) => {
          const rest = s.mosques.filter((m) => m.id !== mosque.id);
          const at = index ?? rest.length;
          return { mosques: [...rest.slice(0, at), mosque, ...rest.slice(at)] };
        }),
      // The list never empties: the screen and reminders always need at least one mosque.
      remove: (id) =>
        set((s) => (s.mosques.length > 1 ? { mosques: s.mosques.filter((m) => m.id !== id) } : s)),
      move: (from, to) =>
        set((s) => {
          const next = s.mosques.slice();
          next.splice(to, 0, ...next.splice(from, 1));
          return { mosques: next };
        }),
    }),
    {
      name: 'mosques',
      version: 2,
      storage: createJSONStorage(() => storage),
      partialize: (s) => ({ mosques: s.mosques }),
      migrate: (stored, version) => (version < 2 ? migrateMosques(stored) : stored) as MosquesState,
      // Stored JSON is untrusted: fall back to the defaults rather than render a malformed list.
      merge: (stored, current) => {
        const parsed = z.object({ mosques: z.array(MosqueSchema) }).safeParse(stored);
        return parsed.success ? { ...current, ...parsed.data } : current;
      },
    },
  ),
);
