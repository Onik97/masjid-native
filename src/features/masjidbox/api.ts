import { z } from 'zod';
import { localDate } from '@/features/prayers/times';

const API = 'https://hub.masjidbox.com/v1';
// A publishable key, made to ship inside the app; read from .env.local so this public repo doesn't hand its quota out.
const KEY = process.env.EXPO_PUBLIC_MASJIDBOX_KEY;

/** One day at a mosque. Every time is an ISO string carrying the mosque's own UTC offset, e.g. 2026-10-16T06:15:00+01:00. */
export type Day = {
  date: string;
  fajr: string;
  /** Masjidbox only; Suleymaniye's calendar has no sunrise. */
  sunrise?: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  iqamah: { fajr: string; dhuhr: string; asr: string; maghrib: string; isha: string };
  /** On a Friday, each jumu'ah congregation; it is called by dhuhr's athan. */
  jumuah?: string[];
  hijri?: { day: number; month: string };
};

export const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const Times = z.object({ athan: hhmm, iqamah: hhmm.nullable() });
const ScheduleDay = z.object({
  date: z.string(),
  hijri: z.object({ day: z.number(), month: z.number().min(1).max(12) }).optional(),
  sunrise: hhmm,
  prayers: z.object({ fajr: Times, dhuhr: Times, asr: Times, maghrib: Times, isha: Times }),
  jumuah: z.array(hhmm).nullish(),
});
const Schedule = z.object({
  timezone: z.string(),
  period: z.object({ end: z.string() }),
  data: z.array(ScheduleDay),
});

const Masjid = z.object({
  id: z.string(),
  name: z.string(),
  links: z.object({ report: z.string(), claim: z.string().optional() }),
  location: z
    .object({
      address: z.string().optional(),
      latitude: z.number().optional(),
      longitude: z.number().optional(),
    })
    .optional(),
});
const MasjidList = z.object({ data: z.array(Masjid) });

async function get(path: string): Promise<unknown> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${KEY}` } });
  if (!res.ok) {
    const message =
      res.status === 404
        ? "Masjidbox doesn't list this mosque any more"
        : res.status === 429
          ? 'Masjidbox is busy. Try again in a minute.'
          : `Masjidbox answered ${res.status}`;
    // The status lets the query client skip retries that Masjidbox would refuse anyway.
    throw Object.assign(new Error(message), { status: res.status });
  }
  return res.json();
}

const HIJRI_MONTHS = [
  'Muharram',
  'Safar',
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhu al-Qi'dah",
  'Dhu al-Hijjah',
];

const zones = new Map<string, Intl.DateTimeFormat>();

/** Minutes `timeZone` is ahead of UTC at the instant `at`. */
function offsetMinutes(at: number, timeZone: string) {
  let format = zones.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    zones.set(timeZone, format);
  }
  const p = Object.fromEntries(format.formatToParts(at).map((part) => [part.type, Number(part.value)]));
  // Some engines write midnight as hour 24.
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - at) / 60_000);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A wall-clock `18:30` on `2026-12-08` in `timeZone`, as an ISO string with that zone's offset then. */
export function zoned(date: string, time: string, timeZone: string) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  // Read near a clock change, the first guess can be an hour out; the second read from it settles.
  const offset = offsetMinutes(wall - offsetMinutes(wall, timeZone) * 60_000, timeZone);
  const abs = Math.abs(offset);
  return `${date}T${time}:00${offset < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Masjidbox's wall-clock day turned into the app's `Day`. */
function toDay(d: z.infer<typeof ScheduleDay>, timeZone: string): Day {
  const at = (time: string) => zoned(d.date, time, timeZone);
  // shortcut: calculated timetables have no iqamah, so the athan stands in; show "no iqamah" if such mosques get added.
  const iqamah = (t: z.infer<typeof Times>) => at(t.iqamah ?? t.athan);
  const { fajr, dhuhr, asr, maghrib, isha } = d.prayers;
  const jumuah = d.jumuah?.length ? d.jumuah.map(at) : undefined;
  return {
    date: d.date,
    fajr: at(fajr.athan),
    sunrise: at(d.sunrise),
    dhuhr: at(dhuhr.athan),
    asr: at(asr.athan),
    maghrib: at(maghrib.athan),
    isha: at(isha.athan),
    iqamah: {
      fajr: iqamah(fajr),
      dhuhr: iqamah(dhuhr),
      asr: iqamah(asr),
      maghrib: iqamah(maghrib),
      isha: iqamah(isha),
    },
    jumuah,
    hijri: d.hijri && { day: d.hijri.day, month: HIJRI_MONTHS[d.hijri.month - 1] },
  };
}

/** A Masjidbox schedule (a week or a month of times) as the app's days, plus the last day it covers. */
export function parseSchedule(json: unknown) {
  const { timezone, period, data } = Schedule.parse(json);
  return { end: period.end, days: data.map((d) => toDay(d, timezone)) };
}

/** `days` days of a mosque's times starting today. Masjidbox serves only this month and next. */
export async function fetchTimetable(masjid: string, from: Date, days = 31): Promise<Day[]> {
  const first = localDate(from);
  const last = localDate(new Date(from.getTime() + (days - 1) * 24 * 3600_000));
  const path = `/masjids/${encodeURIComponent(masjid)}/prayer-times/monthly`;
  const current = parseSchedule(await get(path));
  const next = last > current.end ? parseSchedule(await get(`${path}?month=next`)).days : [];
  return [...current.days, ...next].filter((d) => d.date >= first && d.date <= last);
}

export type MasjidInfo = {
  id: string;
  name: string;
  address: string;
  lat?: number;
  lng?: number;
  links: { report: string; claim?: string };
};

const info = (m: z.infer<typeof Masjid>): MasjidInfo => ({
  id: m.id,
  name: m.name.trim(),
  address: m.location?.address?.trim() ?? '',
  lat: m.location?.latitude,
  lng: m.location?.longitude,
  links: m.links,
});

/** One mosque, with the report and claim links its attribution needs. */
export async function fetchMasjid(id: string) {
  return info(Masjid.parse(await get(`/masjids/${encodeURIComponent(id)}`)));
}

/** Masjidbox's own name search, best match first. */
export async function searchMosques(name: string) {
  return MasjidList.parse(await get(`/masjids/search?q=${encodeURIComponent(name)}`)).data.map(info);
}

/** The mosques Masjidbox lists around a point, nearest first. */
export async function nearbyMosques(lat: number, lng: number) {
  return MasjidList.parse(await get(`/masjids/nearby?lat=${lat}&lon=${lng}`)).data.map(info);
}
