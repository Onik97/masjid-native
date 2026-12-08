# Where prayer times come from

## Masjidbox v1 API

Every mosque except Suleymaniye comes from Masjidbox's developer API
(<https://hub.masjidbox.com/docs>, and `https://hub.masjidbox.com/llms.txt` for agents).
The old `api.masjidbox.com/1.0/masjidbox/landing/athany` endpoint answers 410 for
every mosque since December 2026.

- Base URL `https://hub.masjidbox.com/v1`, header `Authorization: Bearer <key>`.
- The key is a **publishable** key (`mbx_pk_live_…`) with no allowed origins, so it
  works from the phone. It's read from `EXPO_PUBLIC_MASJIDBOX_KEY` in `.env.local`
  (gitignored), so this public repo doesn't hand its quota out. Without it every
  call answers 401.
- Calls the app makes (`src/features/masjidbox/api.ts`):

| Call                                                                    | Used for                                 |
| ----------------------------------------------------------------------- | ---------------------------------------- |
| `GET /masjids/{id}/prayer-times/monthly` (`?month=next` past month-end) | timetables                               |
| `GET /masjids/{id}`                                                     | the attribution's report and claim links |
| `GET /masjids/search?q=`                                                | Add a mosque (name only, not postcode)   |
| `GET /masjids/nearby?lat=&lon=`                                         | Near you                                 |

- Times are wall-clock `HH:mm` plus the mosque's IANA `timezone`; `zoned()` turns
  them into ISO strings with that day's offset. `iqamah` is `null` for timetables
  Masjidbox calculates; the athan stands in.
- Mosques are identified by `msj_…` ids. Sahabah is `msj_ds62039osv`.
- Quota: 3,600 requests an hour shared by every install, 600 a minute per key. A
  429 carries `Retry-After`, and retrying earlier is refused, so 4xx responses
  aren't retried.
- **Attribution is the condition for free use**: every screen that shows times
  says "Prayer times provided by Masjidbox" with each mosque's `links.report`
  ("Report an error") and `links.claim` ("Claim this masjid"), on the same screen,
  not behind a menu (`src/features/prayers/components/attribution.tsx`).

## Suleymaniye's own website

Suleymaniye is on Masjidbox, but has chosen not to share its times with other apps
through the API. Its website reads its own endpoint, and so does the app
(`src/features/suleymaniye/api.ts`):

```
GET https://www.suleymaniye.org/api/prayer-times
```

- No key, `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=300`.
- Not a documented API: the response is checked with Zod, and a changed shape
  shows "suleymaniye.org changed its timetable. Update the app."
- `calendar.days` covers about a week either side of today, with `adhan` and
  `iqamah` per prayer (the `today` object spells it `athan`). No sunrise or Hijri
  date per day.
- On Fridays the calendar's dhuhr iqamah is the jumu'ah khutbah, so it's shown as
  Jumuah.
- Its rows credit "Times from suleymaniye.org" instead of Masjidbox.
