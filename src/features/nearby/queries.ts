import { nearbyMosques, type MasjidInfo } from '@/features/masjidbox/api';
import { queryOptions } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

const WEEK = 7 * 24 * 3600_000;

export type Point = { lat: number; lng: number };
export type NearbyMosque = MasjidInfo & Point;
export type Position =
  { status: 'locating' | 'denied' | 'failed' } | { status: 'ready'; at: Point; area: Point };

/** The phone's approximate position, asked for once when the screen opens. */
export function usePosition(): Position {
  const [position, setPosition] = useState<Position>({ status: 'locating' });
  useEffect(() => {
    let live = true;
    const set = (p: Position) => live && setPosition(p);
    (async () => {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) return set({ status: 'denied' });
      const fix =
        (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })) ??
        // Android may ask to switch on Location Accuracy here; approximate location needs it.
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() =>
          Location.getLastKnownPositionAsync(),
        ));
      if (!fix) return set({ status: 'failed' });
      const at = { lat: fix.coords.latitude, lng: fix.coords.longitude };
      // The lookup goes by the ~1 km square the phone is in, so nearby visits share one cached result.
      set({ status: 'ready', at, area: { lat: round(at.lat), lng: round(at.lng) } });
    })().catch(() => set({ status: 'failed' }));
    return () => {
      live = false;
    };
  }, []);
  return position;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Great-circle distance in metres. */
export function distanceMetres(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

// Mosques don't move, so a lookup is kept for a week. Ones without coordinates can't go on the map.
export const nearbyQuery = (area: Point) =>
  queryOptions({
    queryKey: ['nearby', area.lat, area.lng],
    queryFn: async () =>
      (await nearbyMosques(area.lat, area.lng)).filter(
        (m): m is NearbyMosque => m.lat != null && m.lng != null,
      ),
    staleTime: WEEK,
  });
