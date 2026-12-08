import { hhmm, zoned, type Day } from '@/features/masjidbox/api';
import { localDate } from '@/features/prayers/times';
import { z } from 'zod';

// Suleymaniye doesn't share its times through Masjidbox, so they come from the timetable its own website reads.
const URL = 'https://www.suleymaniye.org/api/prayer-times';

const Times = z.object({ adhan: hhmm, iqamah: hhmm });
const Site = z.object({
  calendar: z.object({
    timezone: z.string(),
    days: z.array(
      z.object({
        date: z.string(),
        prayers: z.object({ fajr: Times, dhuhr: Times, asr: Times, maghrib: Times, isha: Times }),
      }),
    ),
  }),
});

/** The site's calendar (about a week either side of today) as `days` of the app's days from `from`. */
export function parseSite(json: unknown, from: Date, days: number): Day[] {
  const site = Site.safeParse(json);
  // Not a documented API: say so plainly rather than show zod's issue list.
  if (!site.success) throw new Error('suleymaniye.org changed its timetable. Update the app.');
  const { timezone, days: all } = site.data.calendar;
  const first = localDate(from);
  const last = localDate(new Date(from.getTime() + (days - 1) * 24 * 3600_000));
  return all
    .filter((d) => d.date >= first && d.date <= last)
    .map(({ date, prayers: { fajr, dhuhr, asr, maghrib, isha } }) => {
      const at = (time: string) => zoned(date, time, timezone);
      return {
        date,
        fajr: at(fajr.adhan),
        dhuhr: at(dhuhr.adhan),
        asr: at(asr.adhan),
        maghrib: at(maghrib.adhan),
        isha: at(isha.adhan),
        iqamah: {
          fajr: at(fajr.iqamah),
          dhuhr: at(dhuhr.iqamah),
          asr: at(asr.iqamah),
          maghrib: at(maghrib.iqamah),
          isha: at(isha.iqamah),
        },
        // The calendar has no jumu'ah; on Fridays its dhuhr iqamah is the khutbah.
        jumuah: new Date(`${date}T12:00:00Z`).getUTCDay() === 5 ? [at(dhuhr.iqamah)] : undefined,
      };
    });
}

/** `days` days of Suleymaniye's times starting today; the site has only about a week ahead. */
export async function fetchSuleymaniye(from: Date, days = 31): Promise<Day[]> {
  const res = await fetch(URL);
  if (!res.ok)
    throw Object.assign(new Error(`suleymaniye.org answered ${res.status}`), { status: res.status });
  return parseSite(await res.json(), from, days);
}
