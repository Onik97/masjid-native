import { fetchMasjid, fetchTimetable } from '@/features/masjidbox/api';
import { SULEYMANIYE, type Mosque } from '@/features/mosques/store';
import { fetchSuleymaniye } from '@/features/suleymaniye/api';
import { queryOptions, skipToken, useQueries } from '@tanstack/react-query';

/** How to fetch a mosque's times, or undefined for one saved before Masjidbox's new API. */
export function timesSource(mosque: Mosque) {
  if (mosque.id === SULEYMANIYE.id) return fetchSuleymaniye;
  const { masjid } = mosque;
  return masjid ? (from: Date, days?: number) => fetchTimetable(masjid, from, days) : undefined;
}

export const timetableQuery = (mosque: Mosque) => {
  const source = timesSource(mosque);
  return queryOptions({
    queryKey: ['timetable', mosque.masjid ?? mosque.id],
    queryFn: source ? () => source(new Date()) : skipToken,
  });
};

export function useTimetables(mosques: Mosque[]) {
  return useQueries({ queries: mosques.map(timetableQuery) });
}

// Masjidbox's report and claim links never expire, so one read lasts as long as the cache does.
export const masjidQuery = (masjid: string) =>
  queryOptions({ queryKey: ['masjid', masjid], queryFn: () => fetchMasjid(masjid), staleTime: Infinity });
