/* Tessie → RTAM_DATA adapter.
 *
 * job/fetch-snapshot.mjs imports this file to shape Tessie data into the
 * published snapshot. The page itself reads odometer.json (see app.jsx) and
 * falls back to data.js (static figures) so it never renders empty.
 *
 * SECURITY MODEL — the website never touches Tessie.
 * A Tessie access token is a single full-access credential; there is no
 * read-only token. So the public site is not given one. Instead a scheduled job
 * (cron / GitHub Action / Lambda) runs `shape()` against Tessie and writes a
 * static odometer.json to the CDN. The site fetches that file and nothing else.
 * A total compromise of the website yields a stale JSON file — there is no
 * credential there to steal and no path from the browser to the car.
 *
 * Belt and braces, configured outside this repo:
 *   Do not install Tessie's Tesla Virtual Key on the car. 2021+ vehicles
 *   require signed commands; without the key paired, commands are rejected by
 *   the car itself. (This also disables Tessie's in-app remote controls.)
 *   Note: Tessie usually does NOT appear under tesla.com → third-party apps,
 *   because it connects via the fleet integration — there is no scope toggle
 *   there to rely on, which is why the Virtual Key is the real control.
 *
 * DRIVER SAFETY — locations are embargoed on their own clock.
 * Distance may run live; anything that reveals a PLACE is held back at least
 * LOCATION_EMBARGO_HOURS (24, floored) and rounded to town, so
 * the dashboard can never be used to find the car or the driver. With
 * EMBARGO_HOURS at 0 the km figures run as fresh as the last snapshot, a
 * deliberate choice (see README "Driver safety"); nothing that names a place
 * is ever newer than the location cutoff.
 *
 * Field names below follow developer.tessie.com and are confirmed against a
 * live account: timestamps arrive as Unix SECONDS and the /state odometer is
 * nested and in miles. See toDate() and odometerKm().
 */

const ENDPOINT = '/odometer.json';
const REFRESH_MS = 15 * 60 * 1000;

/* SPLIT EMBARGO. Two clocks, deliberately different.
 *
 *   EMBARGO_HOURS          — the DISTANCE clock. Settable via env (0 = live).
 *   LOCATION_EMBARGO_HOURS — the LOCATION clock. Floored at 24, always.
 *
 * Distance figures (odometer, daily km, charge counts) publish on the first
 * clock, so they can run live. Anything that says WHERE — towns, provinces,
 * the plotted route — publishes on the second, which no env var can pull below
 * 24 hours. Setting EMBARGO_HOURS=0 now makes the numbers live and leaves the
 * map a day behind, rather than blanking the map. The web tier never reads
 * either value; only the job does. */
const ENV = (typeof process !== 'undefined' && process.env) || {};
/* An unset GitHub Actions variable arrives as '', and Number('') is 0 — which
   would silently disable the embargo. Anything unparseable falls back to 24. */
const RAW_EMBARGO = ENV.EMBARGO_HOURS;
const PARSED_EMBARGO = RAW_EMBARGO === undefined || String(RAW_EMBARGO).trim() === ''
  ? 24 : Number(RAW_EMBARGO);
const EMBARGO_HOURS = Number.isFinite(PARSED_EMBARGO) ? Math.max(0, PARSED_EMBARGO) : 24;
/* Hard floor. Deliberately not derived from EMBARGO_HOURS — a location is the
   one field that can put a person in danger, so it does not take instruction
   from configuration. Raise it here if you want a longer hold; it cannot go
   below 24 from outside this file. */
const LOCATION_EMBARGO_HOURS = Math.max(24, EMBARGO_HOURS);
const LIVE_KM = EMBARGO_HOURS < 24;

const DEPARTURE = '2026-09-02'; // day 1 — Ron departed the morning of Sept 2, 2026
const GOAL = 1000000;
/* How many days get a plotted route. Every plotted day costs ~500 bytes in
   odometer.json, so this is a rolling window rather than the whole trip —
   at 1,000 days the file would otherwise pass half a megabyte. Older days
   keep their log row and their distance, they just stop being clickable. */
const MAP_DAYS = 30;
/* How many days the log lists. */
const LOG_DAYS = 10;

/* --- the scheduled job ----------------------------------------------------
 * Runs somewhere private on a timer. Never in the web tier.
 *
 *   import { shape } from './tessie.js';
 *
 *   const H = { Authorization: `Bearer ${process.env.TESSIE_TOKEN}` };
 *   const VIN = process.env.TESSIE_VIN;
 *   const q = 'distance_format=km&timezone=America/Winnipeg';
 *
 *   const state  = await fetch(`https://api.tessie.com/${VIN}/state`, { headers: H }).then(r => r.json());
 *   const drives = await fetch(`https://api.tessie.com/${VIN}/drives?${q}&limit=200`, { headers: H }).then(r => r.json());
 *
 *   await putToCdn('odometer.json', JSON.stringify(shape({ state, drives: drives.results })));
 *
 * Only these two GET paths are ever called. If you would rather run a live
 * proxy route than a snapshot job, allowlist those two paths explicitly so a
 * bug cannot turn the route into a general Tessie passthrough.
 * ------------------------------------------------------------------------ */

const TZ = 'America/Winnipeg';
const MI_TO_KM = 1.609344;
const km = (n) => Math.round(n || 0);

/* Tessie sends timestamps as Unix SECONDS, not ISO strings. Everything that
   touches a date goes through here — a raw `new Date(d.started_at)` yields
   1970 and every derived label reads NaN. */
function toDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' || /^\d+$/.test(String(v))) {
    const n = Number(v);
    return new Date(n < 1e12 ? n * 1000 : n);
  }
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

/* Local calendar day, not UTC — a 9pm drive belongs to that evening. */
function dayKey(v) {
  const d = toDate(v);
  return d ? d.toLocaleDateString('en-CA', { timeZone: TZ }) : null;
}

/* The trip day a moment belongs to: the day the driving session it falls in set
   out (see "trip days" below), so a drive past midnight stays on its day. A charge
   counts with the session until the car has been parked OVERNIGHT_GAP_H; after
   that it goes by the local date where the car is. Before setTripDays() has run,
   and before the trip, this is the plain Winnipeg date. */
let SESSIONS = [];
export function tripKey(v) {
  const t = secs(v);
  if (t === null) return null;
  let hit = null;
  for (const x of SESSIONS) { if (x.s > t) break; hit = x; }
  if (!hit) return dayKey(v);
  return t < hit.e + OVERNIGHT_GAP_H * 3600 ? hit.date : localDate(t, hit.tzEnd);
}

/* Format a YYYY-MM-DD day key for display. Built from parts on purpose —
   new Date('2026-09-02') is UTC midnight, which renders as Sep 1 in Winnipeg. */
function fmtDayKey(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  if (!y || !m || !d) return '—';
  return new Date(y, m - 1, d).toLocaleDateString('en-CA', { day: 'numeric', month: 'short' });
}

function dayIndex(v) {
  const d = toDate(v);
  if (!d) return null;
  return Math.floor((d - new Date(DEPARTURE)) / 864e5) + 1;
}

/* Tessie mirrors Tesla's payload, where the odometer is nested and in MILES.
   Prefer an explicitly-km field if one appears; otherwise convert. */
function odometerKm(state) {
  const s = state || {};
  const v = s.vehicle_state || {};
  const candidates = [
    [s.odometer_km, 'km'], [v.odometer_km, 'km'],
    [s.odometer, 'mi'], [v.odometer, 'mi'],
  ];
  for (const [val, unit] of candidates) {
    if (typeof val === 'number' && val > 0) return unit === 'km' ? val : val * MI_TO_KM;
  }
  return 0;
}

/* "1240 18th St, Brandon, Manitoba R7A 7S1, Canada" → "Brandon, Manitoba".
   Drops the street line, the country, and the postal code — a postal code is a
   few blocks, which defeats the point of rounding to a town. */
/* Reverse geocoding on a remote stretch often returns the road rather than a
   settlement — "Alaska Highway Frontage Road, British Columbia". A road name is
   not a town and reads as noise on the map, so it is dropped in favour of
   whatever comes after it. */
const ROADISH = /\b(highway|hwy|freeway|expressway|frontage|road|rd|route|rte|street|ave|avenue|drive|lane|boulevard|blvd|trail|parkway|pkwy|access|service)\b/i;

function town(loc) {
  if (!loc) return '—';
  let parts = String(loc).split(',').map((s) => s.trim()).filter(Boolean);
  parts = parts.filter((p) => !/^(canada|usa|u\.s\.a\.|united states|mexico)$/i.test(p));
  if (parts.length > 2 || /^\d/.test(parts[0] || '')) parts = parts.slice(1);
  parts = parts.map((p) => p
    .replace(/\s+[A-Za-z]\d[A-Za-z]\s*\d[A-Za-z]\d$/, '')
    .replace(/\s+\d{5}(-\d{4})?$/, '')
    .trim());
  while (parts.length > 1 && ROADISH.test(parts[0])) parts = parts.slice(1);
  return parts.filter(Boolean).join(', ') || '—';
}

/* Tessie returns one record per drive; the dashboard wants one per day.
   Sorted before folding so `starting` is genuinely the day's first departure
   and `ending` its last arrival — the records do not arrive in order. */
function byDay(drives, tripDays) {
  /* A closed day's km come from the odometer (ledger/days.json), so the page and
     every tool agree. The day still being driven is summed from its drives. */
  const odoKm = new Map((tripDays || []).filter((d) => !d.open && d.driveIds.length).map((d) => [d.date, d.km]));
  const acc = new Map();
  const ordered = [...(drives || [])].sort((a, b) => (toDate(a.started_at) || 0) - (toDate(b.started_at) || 0));
  for (const d of ordered) {
    const key = tripKey(d.started_at);
    if (!key) continue;
    const row = acc.get(key) || { date: key, km: 0, drives: 0, energy: 0, autopilot: 0, starting: null, ending: null };
    row.km += d.odometer_distance || 0;
    row.energy += d.energy_used || 0;
    row.autopilot += d.autopilot_distance || 0;
    row.drives += 1;
    if (row.starting === null) row.starting = d.starting_location || null;
    row.ending = d.ending_location || row.ending;
    acc.set(key, row);
  }
  for (const row of acc.values()) if (odoKm.has(row.date)) row.km = odoKm.get(row.date);
  return [...acc.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/* Tessie flags Tesla-network sessions with a boolean; the text fields are a
   fallback for records that predate it or come from a different shape. Checked
   in order of reliability \u2014 an explicit false is respected, not overridden. */
function isSupercharger(c) {
  if (!c) return false;
  for (const key of ['is_supercharger', 'supercharger', 'is_tesla_charger']) {
    if (typeof c[key] === 'boolean') return c[key];
  }
  const text = [
    c.location, c.site_name, c.site, c.charger_type, c.network,
    c.address, c.name, c.fast_charger_brand, c.conn_charge_cable,
  ].filter(Boolean).join(' ');
  if (/supercharg|tesla/i.test(text)) return true;
  /* A DC fast charge on the Tesla cable is a Supercharger in practice. */
  if (c.is_fast_charger === true && /tesla|tpc/i.test(text)) return true;
  return false;
}

/* Charge sessions, split Tesla-network vs everything else. Published sessions
   only — anything inside the embargo window is held with the drives. */
function chargeCounts(charges, cutoff, targetDay) {
  const out = { day: 0, daySc: 0, dayOther: 0, life: 0, lifeSc: 0, lifeOther: 0, lastDay: targetDay || null };
  const published = (charges || []).filter((c) => {
    const d = toDate(c.started_at);
    return d && d <= cutoff;
  });
  for (const c of published) {
    out.life += 1;
    if (isSupercharger(c)) out.lifeSc += 1; else out.lifeOther += 1;
  }
  if (!targetDay) return out;
  for (const c of published.filter((c) => tripKey(c.started_at) === targetDay)) {
    out.day += 1;
    if (isSupercharger(c)) out.daySc += 1; else out.dayOther += 1;
  }
  return out;
}

/* Town-level rounding for plotted coordinates. 0.05° is roughly 5km — enough
   to draw the day's corridor, far too coarse to locate a car. Applied BEFORE
   anything is normalised, so full-precision coordinates never leave here. */
const GRID = 0.05;
const snap = (n) => Math.round(n / GRID) * GRID;

function coords(o, prefix) {
  const lat = o[prefix + 'latitude'] ?? o.latitude;
  const lon = o[prefix + 'longitude'] ?? o.longitude;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  if (!lat && !lon) return null;
  return [snap(lat), snap(lon)];
}

/* The viewBox DayMap draws into. Projection needs these to keep one scale on
   both axes, so they live here and must match Panels.jsx. */
const VB_W = 720, VB_H = 460, PAD = 0.05, DEG_KM = 111.0;

/* Project one day's drives into the normalised 0–1 points DayMap plots.

   EQUAL SCALE ON BOTH AXES. An earlier version normalised lat and lon
   independently, which made every day fill the frame regardless of length —
   fine for a single latest-day panel, wrong the moment days can be compared.
   One px-per-degree factor is used for both axes and reported back as
   kmPerPx, so the panel can draw an honest scale bar and a 90km day reads as
   visibly smaller than a 1,300km one.

   Callers must pass only location-embargoed drives — this function does not
   police the clock, it just draws what it is handed. */
function projectDay(drives, charges, targetDay, trackCells, trackGrid) {
  const empty = { path: [], stops: [], kmPerPx: 0 };
  if (!targetDay) return empty;

  const dayDrives = (drives || [])
    .filter((d) => tripKey(d.started_at) === targetDay)
    .sort((a, b) => (toDate(a.started_at) || 0) - (toDate(b.started_at) || 0));
  if (!dayDrives.length) return empty;

  const raw = [];
  for (const d of dayDrives) {
    const s = coords(d, 'starting_');
    const e = coords(d, 'ending_');
    if (s) raw.push({ ll: s, town: town(d.starting_location) });
    if (e) raw.push({ ll: e, town: town(d.ending_location) });
  }
  /* Snapping collapses consecutive points inside the same 5km cell. */
  const pts = raw.filter((p, i) => !i || p.ll[0] !== raw[i - 1].ll[0] || p.ll[1] !== raw[i - 1].ll[1]);
  if (pts.length < 2) return empty;

  /* The day's real GPS track, when the job has it — already grid-snapped and
     no fresher than the location embargo. Without it the line falls back to
     joining drive endpoints, which is all the drives payload carries. */
  const track = [];
  const tg = trackGrid || GRID;
  if (Array.isArray(trackCells)) for (let i = 0; i + 1 < trackCells.length; i += 2) track.push([trackCells[i] * tg, trackCells[i + 1] * tg]);
  const useTrack = track.length > 1;
  const lineLL = useTrack ? track : pts.map((p) => p.ll);

  const lats = [...pts.map((p) => p.ll[0]), ...(useTrack ? track.map((t) => t[0]) : [])];
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  /* Equirectangular: squeeze longitude by cos(lat) so a degree east covers the
     same ground as a degree north at this latitude. y inverted — north is up. */
  const kx = Math.cos((midLat * Math.PI) / 180);
  const mu = (ll) => [ll[1] * kx, -ll[0]];
  const units = lineLL.map(mu);
  const extent = [...units, ...pts.map((p) => mu(p.ll))];
  const xs = extent.map((m) => m[0]), ys = extent.map((m) => m[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  /* Floor matches the 5km snap grid — below it the points are one cell and
     there is nothing real left to magnify. */
  const FLOOR = GRID;
  const boxW = Math.max(maxX - minX, FLOOR), boxH = Math.max(maxY - minY, FLOOR);
  const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
  /* One factor, both axes: px per degree, whichever axis is tighter. */
  const k = Math.min((VB_W * (1 - PAD * 2)) / boxW, (VB_H * (1 - PAD * 2)) / boxH);
  const at = (m) => [
    Number((0.5 + ((m[0] - midX) * k) / VB_W).toFixed(4)),
    Number((0.5 + ((m[1] - midY) * k) / VB_H).toFixed(4)),
  ];

  /* Thinned to what the panel can show: a point that sits within ~1px of
     the line through its neighbours is dropped. Keeps a 1,300km day to a
     few dozen points in odometer.json. */
  const path = useTrack ? simplify(units.map(at), 0.0015) : units.map(at);

  /* One marker per place — but a place can hold several charges. Two sessions
     in the same town stack onto one pin and both ride in its `sessions` list,
     which is what the popup reads. Three "FORT NELSON" labels piled on each
     other is what this prevents. Coordinates are checked as well as names,
     since two towns can snap into the same 5km cell. */
  const stops = [];
  const byCoord = new Map(), byTown = new Map();
  const add = (p, kind, session) => {
    const [x, y] = at(mu(p.ll));
    const ck = x + ',' + y;
    const tk = String(p.town || '').trim().toLowerCase();
    let stop = byCoord.get(ck) || (tk && tk !== '\u2014' ? byTown.get(tk) : null);
    if (!stop) {
      stop = { x, y, town: p.town || '\u2014', kind, sessions: [] };
      stops.push(stop);
      byCoord.set(ck, stop);
      if (tk && tk !== '\u2014') byTown.set(tk, stop);
    }
    /* A charge at the start or end town keeps the stronger marker but still
       gains the session, so hovering the end pin reports the charge there. */
    if (session) stop.sessions.push(session);
  };
  add(pts[0], 'start');
  add(pts[pts.length - 1], 'end');

  /* Charge stops for the day, snapped and matched to the nearest path point so
     a marker always sits on the drawn line. */
  const dayCharges = (charges || [])
    .filter((c) => tripKey(c.started_at) === targetDay)
    .sort((a, b) => (toDate(a.started_at) || 0) - (toDate(b.started_at) || 0));
  for (const c of dayCharges) {
    const ll = coords(c, 'starting_');
    if (!ll) continue;
    const near = pts.reduce((best, p) => {
      const dist = Math.hypot(p.ll[0] - ll[0], p.ll[1] - ll[1]);
      return !best || dist < best.dist ? { p, dist } : best;
    }, null);
    if (near && near.dist < 0.6) {
      add({ ll: near.p.ll, town: town(c.location) || near.p.town }, 'charge', session(c));
    }
  }

  /* track carries the drawing version, so the archive can tell a day drawn
     by an older, buggier pass from a current one. 2 = loop-safe thinning. */
  return { path, stops, kmPerPx: Number((DEG_KM / k).toFixed(4)), track: useTrack ? TRACK_DRAW : undefined };
}

const TRACK_DRAW = 3; // 3 = fine mid-drive track, drive ends cut back to the town cell

/* Douglas–Peucker on normalised viewBox points. */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let worst = -1, wi = -1;
    for (let i = a + 1; i < b; i++) {
      /* A day that ends where it started (a loop out of Winkler) has a
         zero-length baseline — measure from the point instead, or every
         distance reads 0 and the whole track collapses to two points. */
      const d = len < 1e-9
        ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay)
        : Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > worst) { worst = d; wi = i; }
    }
    if (worst > tol) { keep[wi] = 1; stack.push([a, wi], [wi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/* Minutes plugged in across one day's sessions. Duration is not location data,
   so it publishes on whichever clock the caller hands it — the log passes the
   distance cutoff, the map passes the location one so its footer agrees with
   the pins drawn above it. */
function chargeMinutes(charges, cutoff, targetDay) {
  if (!targetDay) return 0;
  let total = 0;
  for (const c of charges || []) {
    const d = toDate(c.started_at);
    if (!d || d > cutoff || tripKey(c.started_at) !== targetDay) continue;
    const mins = session(c).minutes;
    if (mins) total += mins;
  }
  return total;
}

/* What one charge session reports to a map popup: who the charger belonged to,
   how long the car was plugged in, and what the pack did while it sat there.
   Duration comes off the timestamps rather than any duration field, which
   Tessie only sometimes sends and in inconsistent units. Anything missing is
   null and the popup simply omits that line. */
function session(c) {
  const s = toDate(c.started_at);
  const e = toDate(c.ended_at ?? c.finished_at ?? c.ended ?? c.end_date);
  const mins = s && e && e > s ? Math.round((e - s) / 60000) : null;
  let network = 'Other network';
  if (isSupercharger(c)) network = 'Supercharger';
  else {
    const named = [c.network, c.fast_charger_brand, c.charger_type].find((v) => typeof v === 'string' && v.trim());
    if (named) network = named.trim();
    else if (c.is_fast_charger === true) network = 'DC fast';
    else network = 'AC / destination';
  }
  const socStart = pick(c, F_SOC_START), socEnd = pick(c, F_SOC_END);
  return {
    network,
    /* Capped at a day — a session left open by a dropped connection would
       otherwise report a nonsense figure like 51h. */
    minutes: mins !== null && mins <= 1440 ? mins : null,
    socStart: typeof socStart === 'number' ? Math.round(socStart) : null,
    socEnd: typeof socEnd === 'number' ? Math.round(socEnd) : null,
  };
}

/* Tessie mirrors Tesla's field names, which have drifted across firmware and
   are not identical between the drives and charges payloads. Every optional
   figure is read through this rather than a single hard-coded key, so a
   renamed field degrades to "no data" instead of NaN on the page. */
function pick(obj, keys) {
  for (const k of keys) {
    const v = obj && obj[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

const F_OUTSIDE_TEMP = ['average_outside_temperature', 'outside_temp', 'outside_temperature', 'avg_outside_temp'];
const F_ENERGY_USED = ['energy_used', 'energy_used_kwh', 'kwh_used'];
const F_ENERGY_ADDED = ['energy_added', 'charge_energy_added', 'energy_added_kwh'];
const F_COST = ['cost', 'total_cost', 'charge_cost'];
const F_SOC_END = ['ending_battery', 'end_battery_level', 'battery_level_end', 'ending_battery_level'];
const F_SOC_START = ['starting_battery', 'start_battery_level', 'battery_level_start', 'starting_battery_level'];
const F_POWER = [
  'max_charger_power', 'charger_power', 'peak_power_kw',
  /* Tessie has shipped this figure under several names across firmware and
     across the charges vs. charging_state payloads. None of the first three
     appear in current /charges summaries, which is why the curve read empty. */
  'charger_power_max', 'max_power', 'peak_power', 'power', 'max_charger_power_kw',
];

/* Everything the nerd section reads. Built from the payloads already fetched
   for the odometer \u2014 no extra Tessie calls except battery health, which the
   job passes in. Anything naming a place is built from locPublished, so the
   province colouring on the scatter is 24h behind like every other location. */
const MIN_SCATTER_KM = 20;
const CA_PROVINCES = new Set(['Alberta', 'British Columbia', 'Manitoba', 'New Brunswick', 'Newfoundland and Labrador', 'Nova Scotia', 'Ontario', 'Prince Edward Island', 'Quebec', 'Québec', 'Saskatchewan', 'Northwest Territories', 'Nunavut', 'Yukon']);
function countryOf(prov) { return CA_PROVINCES.has(prov) ? 'CA' : prov && prov !== '\u2014' ? 'US' : null; }

function nerdBlock({ published, locPublished, charges, health, history }) {
  /* The nerd section is about the trip, not the car's life before it — drives
     and sessions from before DEPARTURE would otherwise sit in the scatter and
     the totals as if they were part of the run. */
  const onTrip = (x) => (dayIndex(x.started_at) || 0) >= 1;
  published = (published || []).filter(onTrip);
  locPublished = (locPublished || []).filter(onTrip);
  const chargeList = (charges || []).filter(onTrip);

  /* Efficiency. One dot per drive: outside temperature against Wh/km. Short
     hops are dropped — under 20km the figure is dominated by warm-up and
     start-up draw (the 300–500 Wh/km outliers) and says nothing about the
     drive. Each dot carries what its tooltip shows: day, town, province or
     state, and country — all town-level and on the location clock. */
  const points = [];
  const ordered = [...locPublished].sort((a, b) => (toDate(a.started_at) || 0) - (toDate(b.started_at) || 0));
  for (const d of ordered) {
    const km2 = d.odometer_distance || 0;
    const kwh = pick(d, F_ENERGY_USED);
    const t = pick(d, F_OUTSIDE_TEMP);
    if (km2 < MIN_SCATTER_KM || kwh === null || kwh <= 0 || t === null) continue;
    const prov = d._prov || town(d.ending_location).split(',').pop().trim() || '\u2014';
    const key = tripKey(d.started_at);
    points.push({
      t: Number(t.toFixed(1)),
      wh: Math.round((kwh * 1000) / km2),
      km: km(km2),
      prov,
      ctry: countryOf(prov),
      town: (d._town || town(d.ending_location).split(',')[0].trim()).replace(/^\u2014$/, '') || null,
      day: key ? dayIndex(key) : null,
      date: key ? fmtDayKey(key) : null,
    });
  }
  /* Newest last, capped — the whole trip's drives would eventually dominate
     the file, and the pattern is legible long before then. */
  const scatter = points.slice(-600);
  /* Trend: the median Wh/km in each 2°C band with at least 3 drives — the
     "typical" consumption at that temperature, drawn as one line. */
  const bands = new Map();
  for (const p of scatter) { const b = Math.floor(p.t / 2) * 2; if (!bands.has(b)) bands.set(b, []); bands.get(b).push(p.wh); }
  const trend = [...bands.entries()].filter(([, v]) => v.length >= 3).sort((a, b) => a[0] - b[0])
    .map(([b, v]) => { v.sort((x, y) => x - y); return { t: b + 1, wh: v[Math.floor(v.length / 2)], n: v.length }; });
  const whVals = scatter.map((p) => p.wh).sort((a, b) => a - b);
  const median = whVals.length ? whVals[Math.floor(whVals.length / 2)] : 0;

  /* Autopilot and energy totals run on the distance clock \u2014 no place in them. */
  let apKm = 0, totalKm = 0, usedKwh = 0;
  for (const d of published) {
    totalKm += d.odometer_distance || 0;
    apKm += d.autopilot_distance || 0;
    const e = pick(d, F_ENERGY_USED);
    if (e !== null && e > 0) usedKwh += e;
  }

  let addedKwh = 0, cost = 0, costSc = 0, costOther = 0, costed = 0;
  /* Usable pack size, measured rather than assumed. A session that moved the
     battery a long way gives energy added per percent; the median across such
     sessions is a far better figure than a spec-sheet number, and it needs no
     guess about which Model 3 this is. Short top-ups are excluded — taper and
     rounding make them wildly inaccurate. */
  const packSamples = [];
  const curve = new Map(); // state of charge bucket -> [kW samples]
  let derived = 0;         // sessions whose power had to be computed, not read
  for (const c of chargeList) {
    const a = pick(c, F_ENERGY_ADDED);
    if (a !== null && a > 0) addedKwh += a;
    const money = pick(c, F_COST);
    if (money !== null && money > 0) {
      cost += money; costed += 1;
      if (isSupercharger(c)) costSc += money; else costOther += money;
    }
    /* Aggregate charge curve. A session summary gives one peak-power reading at
       one state of charge, so a single session is a dot, not a curve \u2014 pooled
       across every session the shape of the taper appears. Bucketed in 5% steps. */
    const soc = pick(c, F_SOC_END);
    const soc0 = pick(c, F_SOC_START);
    let kw = pick(c, F_POWER), atSoc = soc;
    /* No reported power field. Derive average power over the session from the
       energy it added and how long it was plugged in — less sharp than a true
       peak, but it is real data rather than an empty panel, and the taper still
       shows because a session that ends high charges slower throughout. Plotted
       at the midpoint state of charge, which is where an average belongs. */
    if (kw === null) {
      const st = toDate(c.started_at);
      const en = toDate(c.ended_at ?? c.finished_at ?? c.ended ?? c.end_date);
      const hrs = st && en && en > st ? (en - st) / 3600000 : null;
      /* Under six minutes the duration rounding swamps the result, and a
         session left open by a dropped connection reports a nonsense figure. */
      if (a !== null && a > 0 && hrs !== null && hrs >= 0.1 && hrs <= 24) {
        kw = a / hrs;
        derived += 1;
        if (soc !== null && soc0 !== null) atSoc = (soc + soc0) / 2;
      }
    }
    if (atSoc !== null && kw !== null && kw > 0) {
      const b = Math.round(atSoc / 5) * 5;
      if (!curve.has(b)) curve.set(b, []);
      curve.get(b).push(kw);
    }
    if (a !== null && a > 0 && soc !== null && soc0 !== null && soc - soc0 >= 20) {
      packSamples.push((a / (soc - soc0)) * 100);
    }
  }
  packSamples.sort((x, y) => x - y);
  const packKwh = packSamples.length ? packSamples[Math.floor(packSamples.length / 2)] : null;
  /* Charge times. One dot per session in three lanes: Supercharger, other
     quick charges, and overnight (a non-Supercharger session of 4h+, hotel or
     destination). Each lane carries its median ("typical"), mean, and the
     shortest and longest sessions with their towns. Places are on the location
     clock, so sessions inside the 24h embargo are left out entirely. */
  const locCut = Date.now() - LOCATION_EMBARGO_HOURS * 36e5;
  const lanes = { sc: [], other: [], night: [] };
  const sortedCharges = [...chargeList].sort((a, b) => (toDate(a.started_at) || 0) - (toDate(b.started_at) || 0));
  for (const c of sortedCharges) {
    const st = toDate(c.started_at);
    const en = toDate(c.ended_at ?? c.finished_at ?? c.ended ?? c.end_date);
    if (!st || !en || en <= st || en > locCut) continue;
    const min = Math.round((en - st) / 60000);
    if (min < 1 || min > 36 * 60) continue; // a session left open by a dropped connection
    const sc = isSupercharger(c);
    const place = c.location ? town(c.location) : '';
    const prov = c._prov || place.split(',').pop().trim().replace(/^\u2014$/, '') || null;
    const key = tripKey(c.started_at);
    const a = pick(c, F_ENERGY_ADDED);
    const soc0 = pick(c, F_SOC_START), soc1 = pick(c, F_SOC_END);
    (sc ? lanes.sc : min >= 240 ? lanes.night : lanes.other).push({
      min,
      kwh: a !== null && a > 0 ? Number(a.toFixed(1)) : null,
      soc0: soc0 !== null ? Math.round(soc0) : null,
      soc1: soc1 !== null ? Math.round(soc1) : null,
      prov,
      ctry: countryOf(prov),
      town: (c._town || place.split(',')[0].trim()).replace(/^\u2014$/, '') || null,
      day: key ? dayIndex(key) : null,
      date: key ? fmtDayKey(key) : null,
    });
  }
  const laneSummary = (key, label, pts) => {
    pts = pts.slice(-600);
    const mins = pts.map((p) => p.min).sort((x, y) => x - y);
    const byMin = [...pts].sort((x, y) => x.min - y.min);
    return {
      key, label, points: pts, n: pts.length,
      median: mins.length ? mins[Math.floor(mins.length / 2)] : null,
      mean: mins.length ? Math.round(mins.reduce((s, v) => s + v, 0) / mins.length) : null,
      shortest: byMin[0] || null,
      longest: byMin[byMin.length - 1] || null,
    };
  };
  const chargeTimes = {
    lanes: [
      laneSummary('sc', 'Supercharger', lanes.sc),
      laneSummary('other', 'Other quick charges', lanes.other),
      laneSummary('night', 'Overnight', lanes.night),
    ],
    nightMin: 240,
  };

  const curvePoints = [...curve.entries()]
    .map(([soc, vals]) => ({ soc, kw: Math.round(vals.reduce((s, v) => s + v, 0) / vals.length), n: vals.length }))
    .sort((a, b) => a.soc - b.soc);

  return {
    efficiency: {
      points: scatter,
      median,
      best: whVals.length ? whVals[0] : 0,
      worst: whVals.length ? whVals[whVals.length - 1] : 0,
      /* Distinct provinces/states present, so the legend is built from the data. */
      provinces: [...new Set(scatter.map((p) => p.prov))].filter((p) => p && p !== '\u2014'),
      trend,
      minKm: MIN_SCATTER_KM,
    },
    chargeTimes,
    autopilot: {
      km: km(apKm),
      pct: totalKm > 0 ? Number(((apKm / totalKm) * 100).toFixed(1)) : 0,
    },
    energy: {
      used: Math.round(usedKwh),
      added: Math.round(addedKwh),
      /* Charging losses and preconditioning \u2014 added is always the larger. */
      overhead: addedKwh > 0 && usedKwh > 0 ? Number((((addedKwh - usedKwh) / addedKwh) * 100).toFixed(1)) : null,
      whPerKm: totalKm > 0 && usedKwh > 0 ? Math.round((usedKwh * 1000) / totalKm) : 0,
      /* Plain-language translation of Wh/km for readers who don't think in it.
         Range is only offered when the pack size was actually measured. */
      kmPerKwh: totalKm > 0 && usedKwh > 0 ? Number((totalKm / usedKwh).toFixed(1)) : 0,
      packKwh: packKwh ? Math.round(packKwh) : null,
      rangeEst: packKwh && totalKm > 0 && usedKwh > 0
        ? Math.round(packKwh / (usedKwh / totalKm))
        : null,
    },
    cost: {
      total: Number(cost.toFixed(2)),
      supercharger: Number(costSc.toFixed(2)),
      other: Number(costOther.toFixed(2)),
      perKm: totalKm > 0 && cost > 0 ? Number((cost / totalKm).toFixed(3)) : 0,
      /* How many sessions actually carried a price \u2014 free chargers and missing
         invoices both show as no cost, and the average lies without this. */
      sessions: costed,
      currency: 'CAD',
    },
    chargeCurve: {
      points: curvePoints,
      sessions: chargeList.length,
      /* The label has to be honest about which figure is on the axis — a
         derived average reads materially lower than a reported peak. */
      note: derived > 0 && derived === curvePoints.reduce((s, p) => s + p.n, 0)
        ? 'Average power per session, pooled by state of charge'
        : 'Peak power per session, pooled by state of charge',
    },
    battery: (() => {
      /* Tessie wraps some endpoints in `results` and the health payload's key
         names vary; normalise here so the panel has no guessing to do. */
      const hb = health && (health.results || health);
      if (!hb || typeof hb !== 'object') return null;
      const healthPct = pick(hb, ['battery_health', 'health', 'health_percent', 'state_of_health']);
      const rangeNow = pick(hb, ['max_range', 'current_max_range', 'rated_range']);
      const rangeOriginal = pick(hb, ['original_max_range', 'original_range', 'as_new_max_range']);
      const degradation = pick(hb, ['degradation', 'degradation_percent']);
      const derived = healthPct !== null ? healthPct
        : degradation !== null ? 100 - degradation
        : rangeNow && rangeOriginal ? Number(((rangeNow / rangeOriginal) * 100).toFixed(1))
        : null;
      if (derived === null && rangeNow === null) return null;
      return { healthPct: derived, rangeNow, rangeOriginal };
    })(),
    firmware: (history && history.firmware) || [],
  };
}

/* One day's route + stats, in the shape both the live map and the static
   archive pages draw from. Pulled out so the two never drift apart — the
   live page's dayMaps is a recent window of this; the archive is all of it,
   grouped by month, never pruned. */
/* Which way of counting days a record was built with. 2 = trip days (a drive past
   midnight stays on its day). The job rebuilds archived days with an older rule. */
export const DAY_RULE = 2;
function dayRecord(d, locPublished, charges, locCutoff, dayPaths) {
  const dp = dayPaths && dayPaths[d.date];
  const g = projectDay(locPublished, charges, d.date, dp && dp.c, dp && dp.g);
  return {
    key: d.date,
    dr: DAY_RULE,
    day: dayIndex(d.date),
    date: fmtDayKey(d.date),
    label: 'Day ' + dayIndex(d.date) + ' \u00b7 ' + fmtDayKey(d.date),
    km: km(d.km),
    from: town(d.starting),
    to: town(d.ending),
    corridor: town(d.ending),
    province: town(d.ending).split(',').pop().trim() || '\u2014',
    /* Counted from the charge records, not the plotted markers — a session
       without coordinates still counts but never gets a pin. */
    chargeStops: chargeCounts(charges, locCutoff, d.date).day,
    chargeMinutes: chargeMinutes(charges, locCutoff, d.date),
    note: 'Town level \u00b7 delayed ' + LOCATION_EMBARGO_HOURS + 'h',
    path: g.path,
    stops: g.stops,
    /* km per viewBox pixel — what the panel's scale bar is drawn from. */
    kmPerPx: g.kmPerPx,
    plotted: g.path.length > 1 || undefined,
    /* True when the line is the real GPS track rather than joined endpoints. */
    track: g.track || undefined,
  };
}

/* --- the all-time route ----------------------------------------------------
 * The whole trip as one line, like Tessie's all-time map, on the same safety
 * terms as everything else here: nothing younger than the location embargo,
 * and every point snapped to the GRID (0.05°, ~5km) before it is kept. Points
 * are stored as integer grid cells, so full-precision GPS never reaches disk.
 *
 * Growth is bounded by the road network, not the odometer: an edge between
 * two cells is stored once, ever. The hundredth run down the Trans-Canada adds
 * nothing. A new road adds one cell per ~5km.
 * ------------------------------------------------------------------------ */
export const ROUTE_START = Math.floor(new Date(DEPARTURE + 'T00:00:00-05:00').getTime() / 1000);
export function routeCutoff() { return Math.floor((Date.now() - LOCATION_EMBARGO_HOURS * 36e5) / 1000); }

/* Tessie's /path returns [lat, lng] pairs, or objects when details are on. */
function pathPoints(payload) {
  const list = (payload && (payload.results || payload.path || payload)) || [];
  const flat = Array.isArray(list[0]) && Array.isArray(list[0][0]) ? list.flat() : list;
  const out = [];
  for (const p of flat) {
    /* Default shape is a "lat,lng" string per point; arrays and objects
       (details=true) are accepted too. */
    let lat, lng;
    if (typeof p === 'string') { const [a, b] = p.split(','); lat = parseFloat(a); lng = parseFloat(b); }
    else if (Array.isArray(p)) { lat = Number(p[0]); lng = Number(p[1]); }
    else if (p) { lat = Number(p.latitude); lng = Number(p.longitude); }
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) out.push([lat, lng]);
  }
  return out;
}

/* Fold one /path payload into the route ledger { until, lines: [[c,c,...]] }
   where each line is a flat [latCell, lngCell, latCell, lngCell, ...] run. */
export const ROUTE_VERSION = 2;
export function routeFold(ledger, payload) {
  const lines = (ledger && ledger.lines) || [];
  const seen = new Set();
  const ek = (a, b, c, d) => (a < c || (a === c && b < d)) ? a + ',' + b + ',' + c + ',' + d : c + ',' + d + ',' + a + ',' + b;
  for (const l of lines) for (let i = 2; i < l.length; i += 2) seen.add(ek(l[i - 2], l[i - 1], l[i], l[i + 1]));
  const cells = pathPoints(payload).map(([la, ln]) => [Math.round(la / GRID), Math.round(ln / GRID)]);
  let cur = null, prev = (ledger && ledger.tail) || null, added = 0;
  const close = () => { if (cur && cur.length >= 4) lines.push(cur); cur = null; };
  for (const c of cells) {
    if (prev && prev[0] === c[0] && prev[1] === c[1]) continue;
    /* A jump of more than ~2° is a GPS gap (ferry, dead zone), not a road. */
    if (prev && Math.max(Math.abs(prev[0] - c[0]), Math.abs(prev[1] - c[1])) > 40) { close(); prev = c; continue; }
    if (prev) {
      const k = ek(prev[0], prev[1], c[0], c[1]);
      if (seen.has(k)) { close(); }
      else {
        seen.add(k); added += 1;
        if (!cur) cur = [prev[0], prev[1]];
        cur.push(c[0], c[1]);
      }
    }
    prev = c;
  }
  close();
  return { lines, tail: prev, added, read: cells.length, raw: rawCount(payload) };
}
function rawCount(payload) {
  const list = (payload && (payload.results || payload.path || payload)) || [];
  return Array.isArray(list) ? list.length : 0;
}

/* What the page reads: the ledger lines with straight runs collapsed, plus
   the newest cleared point so the map can mark where the line ends. */
export function routePublic(ledger) {
  const lines = ((ledger && ledger.lines) || []).map((l) => {
    const out = [l[0], l[1]];
    for (let i = 2; i < l.length; i += 2) {
      const n = l.length > i + 2;
      if (n) {
        const ox = out[out.length - 2], oy = out[out.length - 1];
        const d1 = [l[i] - ox, l[i + 1] - oy], d2 = [l[i + 2] - l[i], l[i + 3] - l[i + 1]];
        if (d1[0] * d2[1] - d1[1] * d2[0] === 0 && d1[0] * d2[0] + d1[1] * d2[1] > 0) continue; // collinear
      }
      out.push(l[i], l[i + 1]);
    }
    return out;
  });
  const tail = ledger && ledger.tail;
  return {
    grid: GRID,
    asOf: ledger && ledger.until ? new Date(ledger.until * 1000).toISOString() : null,
    end: tail ? [Number((tail[0] * GRID).toFixed(2)), Number((tail[1] * GRID).toFixed(2))] : null,
    note: 'Town level · delayed ' + LOCATION_EMBARGO_HOURS + 'h',
    lines,
  };
}

/* What the zoomable route map reads (routemap.json): every trip day's own
   track, so the page can tell a road driven once from one driven five times,
   plus the town each day ended in. Nothing new is published here: the tracks
   are the ledger/daypaths cells (already past the location embargo, ends
   snapped to GRID) and the towns are the drive ledger's town names. A town
   that is only a province or state name ("Ontario") is left out. */
export const ROUTEMAP_VERSION = 1;
export function routeMapPublic(dayPaths, driveRows, until) {
  const lastDrive = {};
  for (const r of driveRows || []) {
    const key = tripKey(r.s);
    if (!key || !r.town || !r.e) continue;
    if (!lastDrive[key] || r.e > lastDrive[key].e) lastDrive[key] = r;
  }
  const days = [], towns = [];
  for (const key of Object.keys(dayPaths || {}).sort()) {
    const v = dayPaths[key];
    const f = (v && v.g ? v.g : TRACK_GRID) / TRACK_GRID;   // every stored day is on TRACK_GRID today; convert if not
    const c = ((v && v.c) || []).map((x) => (f === 1 ? x : Math.round(x * f)));
    const d = dayIndex(key);
    if (!d || d < 1 || c.length < 4) continue;
    days.push({ k: key, d, c });
    const r = lastDrive[key];
    if (r && r.town !== r.prov) towns.push({ k: key, d, name: r.town, at: [c[c.length - 2], c[c.length - 1]] });
  }
  const last = days[days.length - 1];
  return {
    v: ROUTEMAP_VERSION,
    grid: TRACK_GRID,
    edgeGrid: GRID,
    asOf: until ? new Date(until * 1000).toISOString() : null,
    end: last ? [Number((last.c[last.c.length - 2] * TRACK_GRID).toFixed(2)), Number((last.c[last.c.length - 1] * TRACK_GRID).toFixed(2))] : null,
    note: 'Town level · delayed ' + LOCATION_EMBARGO_HOURS + 'h',
    days,
    towns,
  };
}

/* --- per-day tracks --------------------------------------------------------
 * The all-time route stores each road once, so it cannot say what one day
 * drove. Each day's own track is fetched once from /path and kept in
 * ledger/daypaths-YYYY-MM.json as grid cells, on the same safety terms: only
 * the part of the day older than the location embargo, snapped to GRID.
 * A day still straddling the cutoff is marked unfinished and topped up.
 * ------------------------------------------------------------------------ */
export function dayWindow(key) {
  /* Local midnight to midnight, Winnipeg. The offset is read off the zone for
     that date so the DST switch in November lands on the right hour. */
  const probe = new Date(key + 'T12:00:00Z');
  const tzName = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' }).formatToParts(probe).find((p) => p.type === 'timeZoneName').value;
  const m = /GMT([+-]\d+)/.exec(tzName); const off = m ? Number(m[1]) : -6;
  const start = Math.floor(new Date(key + 'T00:00:00Z').getTime() / 1000) - off * 3600;
  return { from: start, to: start + 86400 };
}
/* Each trip day's driving span, from its ledger rows: first start to last
   end, grouped the same way the day maps group drives (by trip day).
   Only drives that cleared the location embargo are in the ledger, so the
   span can never reach past it. calendarSpans is the old midnight split, kept so
   the job can tell which stored tracks still match and need no re-fetch. */
export const calendarSpans = (rows) => dayDriveSpans(rows, dayKey);
export function dayDriveSpans(rows, keyOf = tripKey) {
  const spans = {};
  for (const r of rows || []) {
    const key = keyOf(r.s);
    if (!key || (dayIndex(key) || 0) < 1 || !r.e) continue;
    const sp = spans[key] || (spans[key] = { from: r.s, to: r.e });
    if (r.s < sp.from) sp.from = r.s;
    if (r.e > sp.to) sp.to = r.e;
  }
  return spans;
}
/* --- trip days ---------------------------------------------------------------
 * The one definition of a trip day, published as ledger/days.json for every
 * tool that splits the trip by day (the map animations, the episode blog).
 *
 * Drives are grouped into driving sessions: a session ends once the car has
 * been parked OVERNIGHT_GAP_H or longer. A session belongs to the local date,
 * in the car's own time zone, of its first drive's start. So a drive that
 * starts at 10:30 p.m. and runs past midnight stays on that day, as does a
 * short hop after midnight with no long stop before it. Sessions that start
 * on the same local date are one day (a rest day of short errands).
 *
 * A day's km come from the odometer, not the drive log (Tessie misses drives
 * with no signal): the reading while parked after the day's last drive, minus
 * the same reading for the day before. Any reading inside an overnight stop
 * gives the same number, because the car isn't moving.
 *
 * Built only from drive rows that cleared the location embargo. The time zone
 * is no finer than the province or state those rows already publish.
 * ------------------------------------------------------------------------ */
export const OVERNIGHT_GAP_H = 4;
export const DAY1_START_ODO = 793;   // 1,141 at 10:51 Winnipeg on Sep 2 minus the 348 km already driven that morning
const PROV_TZ = {
  'Alberta': 'America/Edmonton', 'British Columbia': 'America/Vancouver', 'Manitoba': 'America/Winnipeg',
  'New Brunswick': 'America/Moncton', 'Newfoundland and Labrador': 'America/St_Johns', 'Northwest Territories': 'America/Yellowknife',
  'Nova Scotia': 'America/Halifax', 'Nunavut': 'America/Iqaluit', 'Ontario': 'America/Toronto', 'Prince Edward Island': 'America/Halifax',
  'Quebec': 'America/Toronto', 'Saskatchewan': 'America/Regina', 'Yukon': 'America/Whitehorse',
  'Alabama': 'America/Chicago', 'Alaska': 'America/Anchorage', 'Arizona': 'America/Phoenix', 'Arkansas': 'America/Chicago',
  'California': 'America/Los_Angeles', 'Colorado': 'America/Denver', 'Connecticut': 'America/New_York', 'Delaware': 'America/New_York',
  'District of Columbia': 'America/New_York', 'Florida': 'America/New_York', 'Georgia': 'America/New_York', 'Hawaii': 'Pacific/Honolulu',
  'Idaho': 'America/Boise', 'Illinois': 'America/Chicago', 'Indiana': 'America/Indiana/Indianapolis', 'Iowa': 'America/Chicago',
  'Kansas': 'America/Chicago', 'Kentucky': 'America/New_York', 'Louisiana': 'America/Chicago', 'Maine': 'America/New_York',
  'Maryland': 'America/New_York', 'Massachusetts': 'America/New_York', 'Michigan': 'America/Detroit', 'Minnesota': 'America/Chicago',
  'Mississippi': 'America/Chicago', 'Missouri': 'America/Chicago', 'Montana': 'America/Denver', 'Nebraska': 'America/Chicago',
  'Nevada': 'America/Los_Angeles', 'New Hampshire': 'America/New_York', 'New Jersey': 'America/New_York', 'New Mexico': 'America/Denver',
  'New York': 'America/New_York', 'North Carolina': 'America/New_York', 'North Dakota': 'America/Chicago', 'Ohio': 'America/New_York',
  'Oklahoma': 'America/Chicago', 'Oregon': 'America/Los_Angeles', 'Pennsylvania': 'America/New_York', 'Rhode Island': 'America/New_York',
  'South Carolina': 'America/New_York', 'South Dakota': 'America/Chicago', 'Tennessee': 'America/Chicago', 'Texas': 'America/Chicago',
  'Utah': 'America/Denver', 'Vermont': 'America/New_York', 'Virginia': 'America/New_York', 'Washington': 'America/Los_Angeles',
  'West Virginia': 'America/New_York', 'Wisconsin': 'America/Chicago', 'Wyoming': 'America/Denver',
};
/* Towns on the other side of a time-zone line inside their province or state.
   Add one here when the trip reaches a new split area. */
const TOWN_TZ = {
  'British Columbia|Dawson Creek': 'America/Dawson_Creek', 'British Columbia|Tomslake': 'America/Dawson_Creek',
  'British Columbia|Buick': 'America/Fort_Nelson', 'British Columbia|Fort Nelson': 'America/Fort_Nelson',
  'British Columbia|Golden': 'America/Edmonton', 'British Columbia|Cranbrook': 'America/Edmonton', 'British Columbia|Fernie': 'America/Edmonton',
  'Ontario|Kenora': 'America/Winnipeg', 'Ontario|Clearwater Bay': 'America/Winnipeg', 'Ontario|Dryden': 'America/Winnipeg',
  'Arizona|Kayenta': 'America/Denver',   // Navajo Nation keeps daylight time
  'Idaho|Post Falls': 'America/Los_Angeles', 'Idaho|Kellogg': 'America/Los_Angeles', 'Idaho|Coeur d\'Alene': 'America/Los_Angeles',
  'Indiana|Evansville': 'America/Chicago', 'Indiana|Haubstadt': 'America/Chicago', 'Indiana|Fair Oaks': 'America/Chicago',
  'Kentucky|Smiths Grove': 'America/Chicago', 'Kentucky|Bowling Green': 'America/Chicago',
  'South Dakota|Spearfish': 'America/Denver', 'South Dakota|Whitewood': 'America/Denver', 'South Dakota|Wall': 'America/Denver',
  'South Dakota|Rapid City': 'America/Denver',
  'Tennessee|Maryville': 'America/New_York', 'Tennessee|Knoxville': 'America/New_York', 'Tennessee|Chattanooga': 'America/New_York',
  'Texas|El Paso': 'America/Denver',
  'Oregon|Ontario': 'America/Boise',
  'Florida|Pensacola': 'America/Chicago',
};
export const tzOf = (row) => (row && (TOWN_TZ[row.prov + '|' + row.town] || PROV_TZ[row.prov])) || TZ;
const localDate = (ts, tz) => new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: tz });

/* Drive rows, sorted by start -> driving sessions, each dated by its first drive.
   A row without a province yet (a drive still inside the location embargo) uses
   the zone of the drive before it, so its place plays no part in the date. */
const TRIP_START = Math.floor(new Date(DEPARTURE + 'T00:00:00-05:00').getTime() / 1000);   // midnight Sep 2, Winnipeg (CDT)
function driveSessions(rows) {
  const out = [];
  let ses = null, tz = TZ;
  for (const r of rows) {
    if (r.prov) tz = tzOf(r);
    if (!ses || r.s - ses.e >= OVERNIGHT_GAP_H * 3600) out.push(ses = { s: r.s, e: r.e, tz, tzEnd: tz, date: localDate(r.s, tz), drives: [] });
    ses.drives.push(r); ses.e = Math.max(ses.e, r.e); ses.tzEnd = tz;
  }
  return out;
}
/* Call before anything that splits by day: the ledger's drives plus Tessie's
   recent window, which carries the drives too fresh for the ledger. */
export function setTripDays(ledgerDrives, windowDrives) {
  const byId = new Map();
  for (const d of windowDrives || []) {
    const s = secs(d.started_at), e = secs(d.ended_at) || s;
    if (s) byId.set(idOf(d), { s, e, prov: null });
  }
  for (const r of ledgerDrives || []) if (r && r.s && r.e) byId.set(String(r.id), r);
  SESSIONS = driveSessions([...byId.values()].filter((r) => r.s >= TRIP_START).sort((a, b) => a.s - b.s));
}

/* readings: [[t, km], ...] sorted by t (ledger/odometer.json). */
export function tripDaysPublic(driveRows, readings, cutoff) {
  const rows = (driveRows || []).filter((r) => r && r.s && r.e && r.s >= TRIP_START && r.s <= cutoff).sort((a, b) => a.s - b.s);
  const byDate = new Map();
  for (const x of driveSessions(rows)) {
    const d = byDate.get(x.date);
    if (d) { d.drives.push(...x.drives); d.tzEnd = x.tzEnd; }
    else byDate.set(x.date, { date: x.date, tz: x.tz, tzEnd: x.tzEnd, drives: [...x.drives] });
  }
  /* odometer at each overnight stop */
  const R = (readings || []).filter((x) => x && x[1] > 0).sort((a, b) => a[0] - b[0]);
  const firstAfter = (t0, t1) => { for (const [t, km] of R) { if (t > t1) break; if (t >= t0) return km; } return null; };
  /* Only a reading taken since the last drive counts. GitHub sometimes skips every
     run overnight, and a reading from mid-drive put km on the wrong day (Dec 1-3).
     With none, the day is summed from its drives and the next stop evens it out. */
  const lastBetween = (t0, t1) => { let v = null; for (const [t, km] of R) { if (t > t1) break; if (t >= t0) v = km; } return v; };
  const dates = [...byDate.keys()].sort();
  const out = [];
  let odo = DAY1_START_ODO;
  /* every calendar day from Day 1 to the last driving day, rest days included */
  const lastDate = dates[dates.length - 1];
  for (let t = new Date(DEPARTURE + 'T12:00:00Z').getTime(); lastDate && new Date(t).toISOString().slice(0, 10) <= lastDate; t += 864e5) {
    const date = new Date(t).toISOString().slice(0, 10);
    const d = byDate.get(date);
    const day = dayIndex(date);
    if (!d) { out.push({ day, date, tz: null, from: null, to: null, odoStart: odo, odoEnd: odo, km: 0, driveIds: [] }); continue; }
    const from = Math.min(...d.drives.map((x) => x.s)), to = Math.max(...d.drives.map((x) => x.e));
    const next = dates[dates.indexOf(date) + 1];
    const nextFrom = next ? Math.min(...byDate.get(next).drives.map((x) => x.s)) : null;
    let end = null, est = false, open = false;
    if (nextFrom) end = firstAfter(to + 600, nextFrom) ?? lastBetween(to, nextFrom);
    else { open = true; end = lastBetween(to, cutoff); }
    const logged = d.drives.reduce((s, x) => s + (x.km || 0), 0);
    if (end === null || end < odo) { end = Math.round(odo + logged); est = true; }
    const row = { day, date, tz: d.tz, from, to, odoStart: odo, odoEnd: end, km: end - odo, driveIds: d.drives.map((x) => x.id) };
    if (d.tzEnd !== d.tz) row.tzEnd = d.tzEnd;
    if (est) row.est = true;
    if (open) row.open = true;
    out.push(row);
    odo = end;
  }
  return out;
}

export function tripDayKeys() {
  const out = [];
  const cutoff = Date.now() - LOCATION_EMBARGO_HOURS * 36e5;
  for (let t = new Date(DEPARTURE + 'T12:00:00Z').getTime(); t <= cutoff + 864e5; t += 864e5) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}
/* Day-map tracks. Along the road the line keeps ~50m precision (TRACK_GRID)
   — below a pixel even on a short, tightly zoomed day — so it reads like a
   map app; mid-drive road geometry gives nothing away. The first and last
   TRACK_END_KM of every drive are dropped and replaced by one point: the
   drive's end snapped to the 5km GRID, exactly where the town pin sits.
   That is where a parking spot is (hotel, driveway, lunch stop), and an
   exact line would point at it far more precisely than the pin. The result
   is a straight connector from the pin to the road ~3km out.

   Drives are split only where the car really parked: at the boundaries of
   the drive ledger's rows (passed in as driveRows), never at a gap in the
   points alone. Tessie's simplify=true leaves points more than 10 minutes
   apart on a long straight interstate, and splitting there used to drop
   3 km either side and snap both "ends" to the town grid, which broke the
   line mid-drive (Nov 21, I-29 south of Sioux Falls: a 72 km jump). Points
   no ledger drive covers fall back to: a gap over TRACK_STOP_S with the car
   less than TRACK_STOP_KM from where it was. DAYPATH_VERSION marks tracks
   built this way; older ones are re-fetched. */
export const TRACK_GRID = 0.0005;
export const DAYPATH_VERSION = 2;
const TRACK_END_KM = 3;
const TRACK_STOP_S = 600;
const TRACK_STOP_KM = 0.5;
const R_KM = 6371;
const hav = (a, b) => {
  const D = Math.PI / 180, dLa = (b[0] - a[0]) * D, dLo = (b[1] - a[1]) * D;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * D) * Math.cos(b[0] * D) * Math.sin(dLo / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
};
function timedPoints(payload) {
  const list = (payload && (payload.results || payload.path || payload)) || [];
  const flat = Array.isArray(list[0]) && Array.isArray(list[0][0]) ? list.flat() : list;
  const out = [];
  for (const p of flat) {
    let lat, lng, t = null;
    if (typeof p === 'string') { const [a, b] = p.split(','); lat = parseFloat(a); lng = parseFloat(b); }
    else if (Array.isArray(p)) { lat = Number(p[0]); lng = Number(p[1]); }
    else if (p) { lat = Number(p.latitude); lng = Number(p.longitude); t = typeof p.timestamp === 'number' ? p.timestamp : null; }
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) out.push({ ll: [lat, lng], t });
  }
  return out;
}
export function dayTrackCells(payload, driveRows) {
  const pts = timedPoints(payload);
  /* Which ledger drive each point belongs to (needs details=true for the
     timestamps). Without timestamps the whole day is one drive, ends coarse
     at the day's ends. */
  const rows = (driveRows || []).filter((r) => r && r.s && r.e).sort((a, b) => a.s - b.s);
  const driveOf = (t) => {
    if (t === null) return null;
    for (let i = 0; i < rows.length; i++) if (t >= rows[i].s - 60 && t <= rows[i].e + 60) return i;
    return null;
  };
  const drives = [];
  let cur = [], curDrive = null;
  for (const p of pts) {
    const last = cur[cur.length - 1];
    const id = driveOf(p.t);
    let split = false;
    if (last) {
      if (id !== null && curDrive !== null) split = id !== curDrive;   // a real drive boundary: the car parked
      else if (last.t !== null && p.t !== null) split = p.t - last.t > TRACK_STOP_S && hav(last.ll, p.ll) < TRACK_STOP_KM;
    }
    if (split) { drives.push(cur); cur = []; }
    cur.push(p);
    if (id !== null) curDrive = id;
    if (split && id === null) curDrive = null;
  }
  if (cur.length) drives.push(cur);
  const F = Math.round(GRID / TRACK_GRID); // coarse cell in fine units (10)
  const cells = [];
  let prev = null;
  const push = (c) => { if (prev && prev[0] === c[0] && prev[1] === c[1]) return; cells.push(c[0], c[1]); prev = c; };
  for (const d of drives) {
    const fromStart = [0];
    for (let i = 1; i < d.length; i++) fromStart.push(fromStart[i - 1] + hav(d[i - 1].ll, d[i].ll));
    const total = fromStart[fromStart.length - 1];
    const coarse = ([la, ln]) => [Math.round(la / GRID) * F, Math.round(ln / GRID) * F];
    push(coarse(d[0].ll));
    for (let i = 0; i < d.length; i++) {
      if (fromStart[i] < TRACK_END_KM || total - fromStart[i] < TRACK_END_KM) continue;
      const [la, ln] = d[i].ll;
      push([Math.round(la / TRACK_GRID), Math.round(ln / TRACK_GRID)]);
    }
    push(coarse(d[d.length - 1].ll));
  }
  return { cells, grid: TRACK_GRID, read: pts.length, raw: rawCount(payload) };
}

/* --- the ledger -----------------------------------------------------------
 * Tessie is asked for a fixed recent window every run, so the request stays
 * the same size on day 900 as on day 9. Everything that has cleared the
 * LOCATION embargo is folded into ledger/*.json, one file per month, and the
 * whole-trip figures read from that instead of from the window.
 *
 * The repo is public, so a ledger row is limited to what the page already
 * publishes: times, distance, energy, temperature, town and province for a
 * drive (the town-level name the daily log and maps already show); times,
 * energy, cost, network and battery levels for a charge. No coordinates, no
 * addresses — and nothing younger than the location embargo, so the ledger
 * can never be fresher than the map.
 * ------------------------------------------------------------------------ */
const secs = (v) => { const d = toDate(v); return d ? Math.round(d.getTime() / 1000) : null; };
const num = (v, dp) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(dp)) : null);
const idOf = (x) => (x && x.id !== undefined && x.id !== null ? String(x.id) : 's' + secs(x && x.started_at));

function mergeById(older, newer) {
  const m = new Map();
  for (const x of older || []) m.set(idOf(x), x);
  for (const x of newer || []) m.set(idOf(x), x); // the live record wins
  return [...m.values()];
}

/* Rows to add to the ledger from this run's window. Only records that ended
   before the location cutoff qualify. */
export function ledgerRows({ drives, charges }) {
  const locCutoff = Date.now() - LOCATION_EMBARGO_HOURS * 36e5;
  const cleared = (x) => { const t = toDate(x.ended_at || x.started_at); return t && t <= locCutoff; };
  const d = (drives || []).filter(cleared).map((x) => ({
    id: idOf(x),
    s: secs(x.started_at),
    e: secs(x.ended_at),
    km: num(x.odometer_distance, 2),
    ap: num(x.autopilot_distance, 2),
    kwh: num(pick(x, F_ENERGY_USED), 3),
    t: num(pick(x, F_OUTSIDE_TEMP), 1),
    prov: (() => { const p = town(x.ending_location).split(',').pop().trim(); return p && p !== '—' ? p : null; })(),
    /* Town name only — the same town-level label the log and maps publish. */
    town: (() => { const t = town(x.ending_location).split(',')[0].trim(); return t && t !== '—' ? t : null; })(),
  })).filter((r) => r.s);
  const c = (charges || []).filter(cleared).map((x) => ({
    id: idOf(x),
    s: secs(x.started_at),
    e: secs(x.ended_at ?? x.finished_at ?? x.ended ?? x.end_date),
    kwh: num(pick(x, F_ENERGY_ADDED), 3),
    cost: num(pick(x, F_COST), 2),
    sc: isSupercharger(x),
    soc0: num(pick(x, F_SOC_START), 1),
    soc1: num(pick(x, F_SOC_END), 1),
    kw: num(pick(x, F_POWER), 1),
    /* Town and province of the charger, town level only, like drive rows. */
    prov: (() => { const p = town(x.location).split(',').pop().trim(); return p && p !== '\u2014' ? p : null; })(),
    town: (() => { const t = town(x.location).split(',')[0].trim(); return t && t !== '\u2014' ? t : null; })(),
  })).filter((r) => r.s);
  return { drives: d, charges: c };
}

/* Month a ledger row files under, Winnipeg time. */
export function ledgerMonth(row) { return (dayKey(row.s) || '0000-00').slice(0, 7); }

/* What the trip has spent on charging, from the whole ledger rather than the
   recent Tessie window, so the totals never drop off as the trip grows. The
   ledger only holds charges past the location embargo, so these run a day
   behind and every town in `recent` is at least LOCATION_EMBARGO_HOURS old.
   Tessie reports a cost for Tesla Supercharger sessions; other networks come
   through with none, and anything paid there belongs in costs.json. */
/* Charge currency. Tessie's `cost` carries no currency. Tesla bills in the
   currency of the country charged in, so a charge in a US state is taken to be
   US dollars and one in a province to be Canadian dollars (assumed, Dec 2026;
   Dan to confirm against the Tesla app). US amounts are converted to CAD at the
   Bank of Canada daily rate for the charge's date (job/fetch-snapshot.mjs keeps
   ledger/fx-usdcad.json). */
const CA_PROVS = new Set(['British Columbia', 'Alberta', 'Saskatchewan', 'Manitoba', 'Ontario', 'Quebec', 'New Brunswick', 'Nova Scotia', 'Prince Edward Island', 'Newfoundland and Labrador', 'Yukon', 'Northwest Territories', 'Nunavut']);
export function chargeCurrency(c) { return !c.prov || CA_PROVS.has(c.prov) ? 'CAD' : 'USD'; }
/* The rate for a day: that day's, else the closest earlier business day, else the earliest known. */
function fxFor(fx, day) {
  if (!fx || !day) return null;
  if (fx[day]) return fx[day];
  const days = Object.keys(fx).sort();
  if (!days.length) return null;
  let best = null;
  for (const d of days) { if (d <= day) best = d; else break; }
  return fx[best || days[0]] || null;
}
export function usdDaysNeeded(ledger) {
  return [...new Set(((ledger && ledger.charges) || []).filter((c) => c.cost > 0 && chargeCurrency(c) === 'USD').map((c) => dayKey(c.s)).filter(Boolean))].sort();
}

export function chargingSummary(ledger, recentCount = 12, fx = null) {
  const charges = ((ledger && ledger.charges) || []).slice().sort((a, b) => a.s - b.s);
  const km = ((ledger && ledger.drives) || []).reduce((t, d) => t + (d.km || 0), 0);
  let cost = 0, priced = 0, kwh = 0, pricedKwh = 0, sc = 0, usd = 0, usdUnconverted = 0;
  /* A charge's cost in CAD, or null when it is US dollars with no rate known. */
  const toCad = (c) => {
    if (!(c.cost > 0)) return 0;
    if (chargeCurrency(c) === 'CAD') return c.cost;
    const r = fxFor(fx, dayKey(c.s));
    return r ? c.cost * r : null;
  };
  const months = new Map();
  for (const c of charges) {
    const add = c.kwh > 0 ? c.kwh : 0;
    const cad = toCad(c);
    if (c.cost > 0 && chargeCurrency(c) === 'USD') { usd += c.cost; if (cad === null) usdUnconverted += c.cost; }
    const money = cad || 0;
    kwh += add;
    if (c.sc) sc += 1;
    if (money) { cost += money; priced += 1; pricedKwh += add; }
    const m = ledgerMonth(c);
    if (!months.has(m)) months.set(m, { month: m, sessions: 0, kwh: 0, cost: 0 });
    const row = months.get(m);
    row.sessions += 1; row.kwh += add; row.cost += money;
  }
  const r2 = (n) => Number(n.toFixed(2));
  return {
    through: charges.length ? dayKey(charges[charges.length - 1].e || charges[charges.length - 1].s) : null,
    sessions: charges.length,
    supercharger: sc,
    other: charges.length - sc,
    priced,
    kwh: Math.round(kwh),
    cost: r2(cost),
    perKwh: pricedKwh > 0 ? Number((cost / pricedKwh).toFixed(3)) : 0,
    km: Math.round(km),
    perKm: km > 0 ? Number((cost / km).toFixed(3)) : 0,
    currency: 'CAD',
    usd: r2(usd),
    usdUnconverted: r2(usdUnconverted),
    byMonth: [...months.values()].map((m) => ({ ...m, kwh: Math.round(m.kwh), cost: r2(m.cost) })),
    recent: charges.slice(-recentCount).reverse().map((c) => ({
      date: dayKey(c.s), town: c.town || null, prov: c.prov || null,
      kwh: c.kwh > 0 ? Number(c.kwh.toFixed(1)) : null,
      cost: c.cost > 0 ? r2(c.cost) : null,
      currency: chargeCurrency(c),
      costCad: c.cost > 0 && toCad(c) !== null ? r2(toCad(c)) : null,
      network: c.sc ? 'Supercharger' : 'Other',
    })),
  };
}

/* Back into Tessie field names so every existing reader works unchanged. */
function expandLedgerDrives(ledger) {
  return ((ledger && ledger.drives) || []).map((r) => ({
    id: r.id, started_at: r.s, ended_at: r.e,
    odometer_distance: r.km, autopilot_distance: r.ap,
    energy_used: r.kwh, average_outside_temperature: r.t,
    _prov: r.prov || null,
    _town: r.town || null,
  }));
}
function expandLedgerCharges(ledger) {
  return ((ledger && ledger.charges) || []).map((r) => ({
    id: r.id, started_at: r.s, ended_at: r.e,
    energy_added: r.kwh, cost: r.cost, is_supercharger: !!r.sc,
    starting_battery: r.soc0, ending_battery: r.soc1, max_charger_power: r.kw,
    _prov: r.prov || null,
    _town: r.town || null,
  }));
}

export function shape({ state, drives, charges, health, history, ledger, dayPaths, tripDays }) {
  setTripDays(ledger && ledger.drives, drives);
  const windowDrives = drives || [];
  const windowCharges = charges || [];
  /* The window is the last few hundred drives Tessie hands back; the ledger is
     everything that has ever cleared the location embargo. Merged, they cover
     the whole trip without the fetch growing with it. Anything that draws a
     place (maps, log towns, position) still reads the window only — the ledger
     deliberately carries no coordinates or addresses. */
  const all = mergeById(expandLedgerDrives(ledger), windowDrives);
  const allCharges = mergeById(expandLedgerCharges(ledger), windowCharges);
  charges = windowCharges;
  const now = Date.now();
  const cutoff = now - EMBARGO_HOURS * 36e5;
  const locCutoff = now - LOCATION_EMBARGO_HOURS * 36e5;

  /* Split at the distance line. Held drives are never published as km — they
     are kept only to walk the live odometer back to the cutoff. */
  const at = (d) => toDate(d.ended_at || d.started_at);
  const published = all.filter((d) => { const t = at(d); return t && t <= cutoff; });
  const held = all.filter((d) => { const t = at(d); return t && t > cutoff; });
  const heldKm = held.reduce((s, d) => s + (d.odometer_distance || 0), 0);

  /* Split again, later, for anything that reveals a place. Window only. */
  const locPublished = windowDrives.filter((d) => { const t = at(d); return t && t <= locCutoff; });
  /* Same clock, whole trip, for the province-coloured scatter. Ledger rows
     carry only the province, never an address. */
  const locPublishedAll = all.filter((d) => { const t = at(d); return t && t <= locCutoff; });

  const days = byDay(published, tripDays);
  const locDays = byDay(locPublished, tripDays);
  /* Which day keys may show a place at all, and the whole row so the log can
     name both ends of the day. A day appears here as soon as some of it clears
     the location window; the locations it carries are drawn from those cleared
     drives, so they are never fresher than the window. */
  const placeOf = new Map(locDays.map((d) => [d.date, d]));

  /* The dashboard is about the challenge, not the car's whole history. Days
     before departure are dropped — otherwise they render as "Day -15". The
     lifetime odometer stays lifetime; only the daily figures are trip-scoped. */
  const trip = days.filter((d) => (dayIndex(d.date) || 0) >= 1);
  const recent = trip.slice(-30);
  const last = trip[trip.length - 1] || null;
  /* Day number is calendar-based, not drive-based — it advances every morning
     whether or not the car moved, so a rest day doesn't freeze the counter. The
     one exception: driving past midnight, the day lasts until the car is parked
     for the night. */
  const ses = SESSIONS[SESSIONS.length - 1];
  const stillOut = ses && EMBARGO_HOURS === 0 && now / 1000 < ses.e + OVERNIGHT_GAP_H * 3600;
  const dayNo = stillOut ? dayIndex(ses.date) : Math.max(dayIndex(new Date()) || 0, last ? dayIndex(last.date) : 0);

  /* Position comes from the last location-embargoed drive whatever its date, so
     the location box isn't blank before day 1 closes. Town-rounded, and at
     least LOCATION_EMBARGO_HOURS old by construction. */
  const position = locDays[locDays.length - 1] || { date: null, starting: null, ending: null };
  const locTrip = locDays.filter((d) => (dayIndex(d.date) || 0) >= 1);
  const mapDay = locTrip[locTrip.length - 1] || null;

  const odometer = km(odometerKm(state) - heldKm);
  const driving = trip.filter((d) => d.km > 0);
  const ch = chargeCounts(allCharges, cutoff, last ? last.date : null);
  /* Charge STOPS are plotted, so the maps are built off the location clock and
     the location-side drives — never off `last`, which may be today. One entry
     per day in the rolling window, oldest first, so the page can let the reader
     click back through the trip. */
  const dayMaps = locTrip.slice(-MAP_DAYS).map((d) => dayRecord(d, locPublished, charges, locCutoff, dayPaths));
  const plottedKeys = new Set(dayMaps.filter((m) => m.plotted).map((m) => m.key));

  return {
    odometer,
    goal: GOAL,
    day: dayNo,
    province: town(position.ending).split(',').pop().trim() || '—',
    route: town(position.ending),
    today: km(last ? last.km : 0),
    best: km(Math.max(0, ...trip.map((d) => d.km))),
    /* Which day set that best — the panel reports it alongside the figure. */
    bestDay: trip.length
      ? dayIndex(trip.reduce((b, d) => (!b || d.km > b.km ? d : b), null).date)
      : dayNo,
    avgPerDay: driving.length ? km(driving.reduce((s, d) => s + d.km, 0) / driving.length) : 0,
    chargeSessions: ch.day,
    chargeSupercharger: ch.daySc,
    chargeOther: ch.dayOther,
    chargeLifetime: ch.life,
    chargeLifetimeSupercharger: ch.lifeSc,
    chargeLifetimeOther: ch.lifeOther,
    /* Plotted from the location-embargoed drives, snapped to a 5km grid. Its
       label reports the day it actually shows, which under live km is a day
       behind the odometer above it — say so on the page rather than letting the
       two read as the same day. `dayMap` is the newest plotted day; `dayMaps`
       carries the rolling window the log rows select from. */
    dayMap: dayMaps[dayMaps.length - 1] || {
      label: 'Awaiting day 1',
      corridor: town(position.ending),
      from: '\u2014',
      to: '\u2014',
      km: 0,
      chargeStops: 0,
      chargeMinutes: 0,
      note: 'Town level \u00b7 delayed ' + LOCATION_EMBARGO_HOURS + 'h',
      path: [],
      stops: [],
      kmPerPx: 0,
    },
    dayMaps,
    asOf: (last && last.date) || position.date || dayKey(cutoff),
    /* Wall-clock time the job ran. asOf is the day the DATA covers, which only
       moves once a day — this is the only field that proves the feed is alive. */
    updatedAt: new Date().toISOString(),
    embargoHours: EMBARGO_HOURS,
    locationEmbargoHours: LOCATION_EMBARGO_HOURS,
    liveKm: LIVE_KM || undefined,
    nerd: nerdBlock({ published, locPublished: locPublishedAll, charges: allCharges, health, history }),
    /* Last 30 days of distance. The page slices this to 8 or shows all 30 — it
       is one honest series either way, not a short one repeated to look long. */
    days: recent.map((d) => ({ key: d.date, label: 'D ' + dayIndex(d.date), km: km(d.km) })),
    /* Every trip day's km as [date, km], oldest first. The Shopify blocks use it to
       leave a break (set in the theme editor) out of the daily average and the pace
       estimate. Distance only, already public in ledger/drives-*; no places. */
    tripDays: trip.map((d) => [d.date, km(d.km)]),
    log: trip.slice(-LOG_DAYS).reverse().map((d) => {
      const place = placeOf.get(d.date) || null;
      return {
        key: d.date,
        day: 'Day ' + dayIndex(d.date),
        date: fmtDayKey(d.date),
        province: place ? town(place.ending).split(',').pop().trim() : '—',
        /* Both ends of the day, town level. Held on the location clock like
           everything else, so today's row reads "—" until it clears. */
        from: place ? town(place.starting) : '—',
        to: place ? town(place.ending) : '—',
        /* Whether this row has a route to show when clicked. */
        plotted: plottedKeys.has(d.date) || undefined,
        km: km(d.km).toLocaleString('en-CA'),
        chargeMinutes: chargeMinutes(allCharges, cutoff, d.date),
        note: '', // written by hand — Tessie has no field for what broke
      };
    }),
  };
}

/* Every closed day, forever, grouped by calendar month — for the static
   archive pages. odometer.json only ever ships MAP_DAYS of these (dayMaps
   above) to keep the live page light; nothing is actually discarded, it just
   stops being reachable from the live feed once a day ages out. This runs
   the same projection over the whole trip and buckets the result by month
   so the job can write one small file per month instead of one file that
   only grows. Archive pages are not live, so there is no cost to rebuilding
   every month on every run — the job only commits a month's file when its
   content actually changed. */
export function archiveByMonth({ drives, charges, dayPaths, tripDays }) {
  const all = drives || [];
  const locCutoff = Date.now() - LOCATION_EMBARGO_HOURS * 36e5;
  const locPublished = all.filter((d) => { const t = toDate(d.ended_at || d.started_at); return t && t <= locCutoff; });
  const locTrip = byDay(locPublished, tripDays).filter((d) => (dayIndex(d.date) || 0) >= 1);
  const months = new Map();
  for (const d of locTrip) {
    const rec = dayRecord(d, locPublished, charges, locCutoff, dayPaths);
    const monthKey = d.date.slice(0, 7); // 'YYYY-MM'
    if (!months.has(monthKey)) months.set(monthKey, []);
    months.get(monthKey).push(rec);
  }
  return months;
}

/* The browser reads the pre-shaped snapshot — no shaping, no token, no Tessie. */
export async function load() {
  const res = await fetch(ENDPOINT, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('odometer.json ' + res.status);
  return res.json();
}

/* Hydrate in place, then keep it current. Falls back to the static figures in
   data.js if the snapshot is unreachable, so the page never renders empty. */
export function mount(onData) {
  const tick = () => load().then(onData).catch((e) => console.warn('[rtam] odometer feed:', e.message));
  tick();
  setInterval(tick, REFRESH_MS);
}
