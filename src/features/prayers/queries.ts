import { fetchMasjid, fetchTimetable } from '@/features/masjidbox/api';
import type { Mosque } from '@/features/mosques/store';
import { queryOptions, skipToken, useQueries } from '@tanstack/react-query';

export const timetableQuery = (mosque: Mosque) =>
  queryOptions({
    queryKey: ['timetable', mosque.masjid],
    queryFn: mosque.masjid ? () => fetchTimetable(mosque.masjid!, new Date()) : skipToken,
  });

export function useTimetables(mosques: Mosque[]) {
  return useQueries({ queries: mosques.map(timetableQuery) });
}

// Masjidbox's report and claim links never expire, so one read lasts as long as the cache does.
export const masjidQuery = (masjid: string) =>
  queryOptions({ queryKey: ['masjid', masjid], queryFn: () => fetchMasjid(masjid), staleTime: Infinity });
