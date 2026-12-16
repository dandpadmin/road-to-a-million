const { Eyebrow, StatReadout, ProgressRule, Badge } = window.RoadToAMillionDesignSystem_6606d4;

/* No boxes: sections sit straight on the page background (Dan, Dec 2026).
   Plate is kept as a name so call sites don't change, but it draws a plain
   grid with no fill, border, radius or padding. */
const Plate = ({ style, className, children }) => <div className={className} style={{ display: 'grid', alignContent: 'start', ...(style || {}), borderRadius: 0 }}>{children}</div>;

/* The data panels sit on a raised grey rather than on the page ground — 6% bone
   over midnight, so stacked panels separate without the page flipping light.
   Figures go cyan, everything smaller stays bone. */
const PANEL = '#252D35';
const INK = '#F6F0E3';
const INK_2 = 'rgba(246,240,227,.78)';
const INK_3 = 'rgba(246,240,227,.58)';
const INK_4 = 'rgba(246,240,227,.42)';
const BRONZE_D = '#A47D51';
const CYAN_D = '#00B4D9';
const CYAN_LINE = '#00B4D9';
const CYAN = '#00B4D9';
const HAIR = 'rgba(246,240,227,.16)';
const HAIR_2 = 'rgba(246,240,227,.10)';
const GRID = 'rgba(246,240,227,.07)';
const SEL = 'rgba(0,180,217,.12)';
/* One radius for every corner on the page — see --rtam-r in index.html. */
const RR = 'var(--rtam-r)';

const NAVY = '#1C242C';

window.RTAM_INK = { RR, PANEL, INK, INK_2, INK_3, INK_4, BRONZE_D, CYAN_D, CYAN_LINE, CYAN, HAIR, HAIR_2, GRID, SEL, NAVY };

/* Header face: Montserrat SemiBold (600) at -3% letter spacing — exactly the
   driveprotected.com theme's heading setting (montserrat_n6, spacing -30) — shipped with the page in assets/. Etna X Condensed was tried for headers and figures and
   dropped — it reads poorly at these sizes. Figures stay in IBM Plex Mono. */
const HEAD_FONT = '"Montserrat", "Arial", sans-serif';
(function loadBoldFont() {
  /* Montserrat Bold (700) for headings on bone, where 600 reads light. */
  if (typeof document === 'undefined' || document.getElementById('rtam-head-bold')) return;
  const l = document.createElement('link');
  l.id = 'rtam-head-bold'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@700&display=swap';
  document.head.appendChild(l);
})();
(function loadHeadFont() {
  if (typeof document === 'undefined' || document.getElementById('rtam-head-font')) return;
  const url = window.RTAM_HEAD_FONT_URL || 'assets/montserrat-600.woff2';
  const st = document.createElement('style');
  st.id = 'rtam-head-font';
  /* One weight: SemiBold 600, as driveprotected.com sets its headings. */
  st.textContent = '@font-face{font-family:"Montserrat";font-weight:600;font-style:normal;font-display:swap;src:url("' + url + '") format("woff2")}';
  document.head.appendChild(st);
})();

/* Panel header: Bronze Montserrat SemiBold, -3% tracking (the store's heading
   setting), on the panel, with a rule under
   it in the panel's own outline (1px, Bone 18%) running the full width (it
   cancels the panel's side padding). Panels that hold a framed box of their
   own (maps, charts) pass rule={false} — the inner frame already separates.
   `right` holds the panel's controls or a short caption. */
const OUTLINE = 'rgba(246,240,227,.18)';
function BandHead({ children, right, pad = 26, inset, size = 18, rule = true, color, weight = 600 }) {
  const x = inset !== undefined ? inset : Math.max(pad, 18);
  return (
    <div className="rtam-band" style={{ margin: '-' + pad + 'px -' + pad + 'px 0', padding: Math.max(14, Math.round(pad * 0.7)) + 'px ' + x + 'px ' + (rule ? Math.round(size * 0.6) : 0) + 'px', borderBottom: rule ? '1px solid ' + OUTLINE : 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', columnGap: 14, rowGap: 8, flexWrap: 'wrap' }}>
      <span style={{ fontFamily: HEAD_FONT, fontWeight: weight, fontSize: size, lineHeight: 1.15, letterSpacing: '-.03em', color: color || BRONZE_D }}>{children}</span>
      {right && <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>{right}</span>}
    </div>
  );
}
/* Caption and control styles for use in a header row. */
const bandNote = { fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', color: 'rgba(246,240,227,.6)' };
function BandButton({ active, onClick, href, children, tone }) {
  const L = tone === 'light';
  /* Round pill, as the driveprotected.com theme's tab and secondary buttons:
     filled Bone when selected, a 2px outline otherwise, sentence case. */
  const st = { display: 'inline-flex', alignItems: 'center', padding: '8px 16px', cursor: 'pointer', borderRadius: 999, background: active ? (L ? NAVY : INK) : 'transparent', color: active ? (L ? INK : NAVY) : (L ? NAVY : INK), border: '2px solid ' + (active ? (L ? NAVY : INK) : (L ? 'rgba(28,36,44,.22)' : 'rgba(246,240,227,.28)')), ['--pill-hover']: L ? NAVY : undefined, fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', textDecoration: 'none', lineHeight: 1.2, whiteSpace: 'nowrap' };
  return href ? <a href={href} className="rtam-pill" style={st}>{children}</a> : <button type="button" onClick={onClick} className="rtam-pill" aria-pressed={active ? 'true' : 'false'} style={st}>{children}</button>;
}

/* Number counters, after the driveprotected.com theme's Number Counter section:
   no box, a big figure that counts up once as it scrolls into view (1.5 s,
   the theme's [0.16, 1, 0.3, 1] ease), and a title under it. Figures keep
   RTAM's mono and cyan, units bronze. In a row they sit in columns on desktop
   and become a swipeable strip on phones, like the theme's mobile slider. */
(function counterStyles() {
  if (typeof document === 'undefined' || document.getElementById('rtam-counter-style')) return;
  const st = document.createElement('style');
  st.id = 'rtam-counter-style';
  st.textContent = [
    /* Half the page gap between the header photo and the first counters (48 -> 24, 34 -> 17 on phones). */
    '.rtam-under-hero{margin-top:-24px}@media (max-width:860px){.rtam-under-hero{margin-top:-17px}}',
    '.rtam-counters{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:clamp(28px,3.5vw,56px)}',
        '.rtam-daystrip::-webkit-scrollbar{display:none}',
    /* Wide/narrow label pairs: .rtam-lg on desktop, .rtam-sm on phones. */
    '.rtam-sm{display:none}@media (max-width:560px){.rtam-sm{display:inline}.rtam-lg{display:none!important}}',
    '.rtam-recordband{margin-bottom:-90px;padding-bottom:90px}@media (max-width:860px){.rtam-recordband{margin-bottom:-64px;padding-bottom:64px}}',
    /* Bone section: solid bone to the foot of the page, navy type. */
    '.rtam-bone{background:#F6F0E3;color:#1C242C}',
    '.rtam-bone .rtam-dds,.rtam-bone .rtam-dd+.rtam-dd{border-color:rgba(28,36,44,.18)}',
    '.rtam-bone .rtam-dd-title{color:#1C242C;font-weight:700}',
    '.rtam-bone .rtam-dd-meta{color:rgba(28,36,44,.62)}',
    '.rtam-bone .rtam-dd-icon{color:#1C242C}',
    '.rtam-bone .rtam-dd>summary:hover .rtam-dd-title,.rtam-bone .rtam-dd>summary:focus-visible .rtam-dd-title{color:#A47D51}',
    '@media (max-width:860px){.rtam-counters{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:18px;gap:28px;margin:0 -18px;padding:0 18px 6px;scrollbar-width:none}.rtam-counters::-webkit-scrollbar{display:none}.rtam-counters>*{flex:0 0 72%;scroll-snap-align:start}}',
  ].join('');
  document.head.appendChild(st);
})();

const EASE_OUT = (t) => { /* cubic-bezier(0.16, 1, 0.3, 1), solved for x = t */
  let lo = 0, hi = 1, u = t;
  for (let i = 0; i < 20; i++) { u = (lo + hi) / 2; const x = 3 * (1 - u) * (1 - u) * u * 0.16 + 3 * (1 - u) * u * u * 0.3 + u * u * u; if (x < t) lo = u; else hi = u; }
  return 3 * (1 - u) * (1 - u) * u * 1 + 3 * (1 - u) * u * u * 1 + u * u * u;
};
function CountUp({ text }) {
  /* Counts the first number in the text up from zero, keeping its commas and
     decimals and anything around it ($, min, %). Runs once, when first seen. */
  const str = String(text);
  const m = str.match(/\d[\d,]*(?:\.\d+)?/);
  const ref = React.useRef(null);
  const [shown, setShown] = React.useState(str);
  const done = React.useRef(false);
  React.useEffect(() => {
    if (!m || done.current) { setShown(str); return; }
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || typeof IntersectionObserver === 'undefined') { done.current = true; setShown(str); return; }
    const target = parseFloat(m[0].replace(/,/g, ''));
    const dec = (m[0].split('.')[1] || '').length;
    const fmt = (v) => v.toLocaleString('en-CA', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: m[0].includes(',') });
    setShown(str.replace(m[0], fmt(0)));
    let raf = 0;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / 1500);
        setShown(p === 1 ? str : str.replace(m[0], fmt(target * EASE_OUT(p))));
        if (p < 1) raf = requestAnimationFrame(step); else done.current = true;
      };
      raf = requestAnimationFrame(step);
    }, { rootMargin: '0px 0px -10% 0px' });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [str]);
  return <span ref={ref}>{shown}</span>;
}

function Counter({ value, unit, label, sub, color, size = 'clamp(40px, 4.6vw, 60px)', tone }) {
  /* tone="light" for the bone section: navy type, deeper cyan and bronze. */
  const L = tone === 'light';
  const fig = color || (L ? '#A47D51' : CYAN_D);
  return (
    <div style={{ display: 'grid', gap: 12, alignContent: 'start', minWidth: 0 }}>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: '-.04em', color: fig, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}><CountUp text={value} /></span>
        {unit && <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 16, letterSpacing: '.04em', color: L ? '#1C242C' : BRONZE_D }}>{unit}</span>}
      </span>
      <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 'clamp(19px, 1.7vw, 23px)', lineHeight: 1.15, letterSpacing: '-.03em', color: L ? '#1C242C' : INK }}>{label}</span>
      {sub && <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 14, lineHeight: 1.5, letterSpacing: '-.01em', color: L ? 'rgba(28,36,44,.64)' : INK_3 }}>{sub}</span>}
    </div>
  );
}
function Counters({ children }) {
  return <div className="rtam-counters">{children}</div>;
}

/* Metric and SplitMetric keep their old call shapes but now draw counters. */
function Metric({ label, value, unit, sub }) {
  return <Counter value={value} unit={unit} label={label} sub={sub} />;
}
function SplitMetric({ label, a, b }) {
  return (
    <React.Fragment>
      <Counter value={String(a.value)} unit={a.unit} label={a.label} sub={label} />
      <Counter value={String(b.value)} unit={b.unit} label={b.label} sub={label} color={BRONZE_D} />
    </React.Fragment>
  );
}


/* Sparkline of the last N days' distance, on bone. Bars are selectable when the
   day has a route to show. */
function DistanceBars({ days, activeKey, onSelect, head, headRight, tone }) {
  const max = Math.max(...days.map(d => d.km));
  /* tone="light" for a bone band: navy rules and labels, bronze peak, navy bars. */
  const L = tone === 'light';
  return (
    <Plate tone="raised" pad={24} style={{ gap: 12, borderRadius: RR }}>
      {head && <BandHead pad={0} inset={0} right={headRight} rule={false} color={L ? NAVY : undefined} weight={L ? 700 : 600}>{head}</BandHead>}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 96, marginTop: head ? 12 : 0, borderBottom: '1px solid ' + (L ? 'rgba(28,36,44,.2)' : HAIR) }}>
        {days.map((d, i) => {
          const selectable = !!(onSelect && d.key);
          const active = !!(d.key && d.key === activeKey);
          return (
            <div key={i} title={d.label + ' · ' + d.km + ' km'}
              onClick={selectable ? () => onSelect(d.key) : undefined}
              style={{ flex: 1, height: Math.max(3, Math.round((d.km / max) * 96)) + 'px', cursor: selectable ? 'pointer' : 'default', borderRadius: '3px 3px 0 0', background: active ? CYAN_LINE : i === days.length - 1 ? 'rgba(0,180,217,.5)' : (L ? 'rgba(28,36,44,.22)' : 'rgba(246,240,227,.28)') }}></div>
          );
        })}
      </div>
      <div style={{ fontFamily: HEAD_FONT, fontWeight: 600, display: 'flex', justifyContent: 'space-between', fontSize: 13, letterSpacing: '-.01em', color: L ? 'rgba(28,36,44,.64)' : INK_3 }}>
        <span>{days[0].label}</span><span style={{ color: L ? NAVY : BRONZE_D }}>peak {max.toLocaleString()} km</span><span>{days[days.length - 1].label}</span>
      </div>
    </Plate>
  );
}

/* "Whitehorse, Yukon" → "Whitehorse". The province is repeated on both ends of
   a day far more often than not, so it is hoisted out rather than printed twice. */
const townOnly = (s) => String(s || '—').split(',')[0].trim();
const provinceOf = (s) => { const p = String(s || '').split(','); return p.length > 1 ? p[p.length - 1].trim() : ''; };

/* Province and state names shortened to their postal codes for the route
   line, so it stays on one line on a phone ("New Hamburg, ON → Newaygo, MI"). */
const REGION_CODE = {
  'British Columbia': 'BC', 'Alberta': 'AB', 'Saskatchewan': 'SK', 'Manitoba': 'MB', 'Ontario': 'ON', 'Quebec': 'QC', 'Québec': 'QC',
  'New Brunswick': 'NB', 'Nova Scotia': 'NS', 'Prince Edward Island': 'PE', 'Newfoundland and Labrador': 'NL', 'Yukon': 'YT',
  'Northwest Territories': 'NT', 'Nunavut': 'NU',
  'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA', 'Colorado': 'CO', 'Connecticut': 'CT',
  'Delaware': 'DE', 'District of Columbia': 'DC', 'Florida': 'FL', 'Georgia': 'GA', 'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL',
  'Indiana': 'IN', 'Iowa': 'IA', 'Kansas': 'KS', 'Kentucky': 'KY', 'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD',
  'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN', 'Mississippi': 'MS', 'Missouri': 'MO', 'Montana': 'MT',
  'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY',
  'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH', 'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA',
  'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT',
  'Vermont': 'VT', 'Virginia': 'VA', 'Washington': 'WA', 'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY',
};
const regionCode = (p) => REGION_CODE[p] || p;
const shortPlace = (s) => { const t = townOnly(s), p = provinceOf(s); return p ? t + ', ' + regionCode(p) : t; };

function routeLabel(from, to, fallback) {
  if (!from || !to || from === '—' || to === '—') return fallback ? regionCode(fallback) : '—';
  const pf = provinceOf(from), pt = provinceOf(to);
  if (pf && pf === pt) return townOnly(from) + ' → ' + townOnly(to) + ', ' + regionCode(pt);
  return shortPlace(from) + ' → ' + shortPlace(to);
}

/* Today is still inside the location embargo, so it has no route and no map.
   Say that in the row rather than printing an em dash — a reader who taps and
   gets nothing assumes the page is broken. */
const SOON = 'Location & map available tomorrow';

/* The full-width daily log row. Rows with a plotted route are selectable and
   drive the map; rows still inside the embargo read the SOON line and stay inert. */
function LogRow({ day, date, province, from, to, km, note, plotted, active, onSelect }) {
  const clickable = !!(plotted && onSelect);
  return (
    <div
      onClick={clickable ? onSelect : undefined}
      title={clickable ? 'Show this day on the map' : undefined}
      style={{ display: 'grid', gridTemplateColumns: '90px 120px 1fr 110px', gap: 20, padding: '18px 14px', margin: '0 -14px', borderBottom: '1px solid ' + HAIR_2, alignItems: 'baseline', cursor: clickable ? 'pointer' : 'default', background: active ? SEL : 'transparent', boxShadow: active ? 'inset 2px 0 0 ' + CYAN_LINE : 'none' }}>
      <div style={{ fontFamily: HEAD_FONT, fontSize: 15, fontWeight: 600, letterSpacing: '-.01em', color: CYAN_D }}>{day}</div>
      <div style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', color: INK_3 }}>{date}</div>
      <div style={{ display: 'grid', gap: 5 }}>
        {plotted
          ? <div style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 15, letterSpacing: '-.01em', color: active ? INK : INK_2 }}>{routeLabel(from, to, province)}</div>
          : <div style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', color: INK_4 }}>{SOON}</div>}
        {note && <div style={{ fontSize: 13, lineHeight: 1.6, color: INK_3 }}>{note}</div>}
      </div>
      <div style={{ fontSize: 15, fontWeight: 600, fontVariantNumeric: 'tabular-nums', textAlign: 'right', color: INK }}>{km} <span style={{ color: BRONZE_D, fontSize: 11, letterSpacing: '.18em' }}>KM</span></div>
    </div>
  );
}

/* A day's route, town level and at least 24h old — never a live position.

   Each day is framed to fill the panel, so the scale changes from day to day:
   a 90km morning and a 1,300km haul both fill the box. The scale bar below the
   map is the correction — its width is a real fraction of the frame, taken from
   the kmPerPx the job reports. Nice round distances only; the bar picks the
   largest that fits. */
const SCALE_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 150, 200, 250, 500, 750, 1000, 1500];

/* Monospace at 11px with 1.4px tracking. Used to measure a label before it is
   placed — close enough to reserve the right box. */
const CHAR_W = 7.0;

/* Labels are laid out, not just drawn. Each one tries a ring of positions
   around its marker and takes the first that clears the frame, every marker,
   and every label already placed. Anything with nowhere to go is dropped
   rather than stacked — an unreadable pile of names is worse than a missing
   one, and the Daily log carries the full list anyway. Start and end are
   placed first so they are never the ones dropped. */
function layoutLabels(stops, W, H) {
  const rank = { start: 0, end: 1, charge: 2 };
  const ordered = [...stops].map((s, i) => ({ s, i })).sort((a, b) => (rank[a.s.kind] ?? 3) - (rank[b.s.kind] ?? 3) || a.i - b.i);
  /* Markers are obstacles too — a label must not sit on a dot. */
  const taken = stops.map((s) => ({ x1: s.x * W - 11, x2: s.x * W + 11, y1: s.y * H - 11, y2: s.y * H + 11 }));
  const hits = (a, b) => !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);
  const out = [];
  for (const { s } of ordered) {
    const text = townOnly(s.town).toUpperCase();
    if (!text || text === '—') continue;
    const w = text.length * CHAR_W;
    const cx = s.x * W, cy = s.y * H;
    const cands = [
      { dx: 0, dy: -16, a: 'middle' }, { dx: 0, dy: 24, a: 'middle' },
      { dx: 13, dy: 4, a: 'start' }, { dx: -13, dy: 4, a: 'end' },
      { dx: 13, dy: -13, a: 'start' }, { dx: -13, dy: -13, a: 'end' },
      { dx: 13, dy: 20, a: 'start' }, { dx: -13, dy: 20, a: 'end' },
      { dx: 0, dy: -30, a: 'middle' }, { dx: 0, dy: 38, a: 'middle' },
    ];
    for (const c of cands) {
      const tx = cx + c.dx, ty = cy + c.dy;
      const x1 = c.a === 'middle' ? tx - w / 2 : c.a === 'start' ? tx : tx - w;
      const box = { x1, x2: x1 + w, y1: ty - 10, y2: ty + 4 };
      if (box.x1 < 4 || box.x2 > W - 4 || box.y1 < 2 || box.y2 > H - 4) continue;
      if (taken.some((t) => hits(t, box))) continue;
      taken.push(box);
      out.push({ text, tx, ty, anchor: c.a });
      break;
    }
  }
  return out;
}

/* Touch browsers fire a synthetic mouseenter/mouseleave pair around a tap, so
   a hover-opened popup closed itself the instant it appeared. Hover is bound
   only on devices that genuinely have one; everywhere else it is tap only. */
const CAN_HOVER = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(hover: hover) and (pointer: fine)').matches
  : true;

/* Minutes → "1h 04m" / "42 min". */
function plugged(m) {
  if (typeof m !== 'number' || m < 0) return null;
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
}

/* The charge popup. Hover on a pointer device, tap on touch — one open at a
   time either way. Positioned in percentages over the map box so it tracks the
   svg as the column resizes, and flipped away from whichever edge it is near
   so it never opens off-frame. */
function StopPopup({ stop, yFrac }) {
  const sy = yFrac !== undefined ? yFrac : stop.y;
  const left = stop.x <= 0.18 ? '0%' : stop.x >= 0.82 ? '100%' : stop.x * 100 + '%';
  const shiftX = stop.x <= 0.18 ? '0' : stop.x >= 0.82 ? '-100%' : '-50%';
  const below = sy < 0.38;
  const P = 18;
  return (
    <div style={{ position: 'absolute', left, top: sy * 100 + '%', transform: 'translate(' + shiftX + ',' + (below ? 'calc(0% + 18px)' : 'calc(-100% - 18px)') + ')', zIndex: 3, pointerEvents: 'none', minWidth: 250, maxWidth: 340, padding: P, display: 'grid', gap: 14, background: NAVY, border: '1px solid ' + HAIR, borderRadius: RR, boxShadow: '0 12px 32px rgba(0,0,0,.5)', overflow: 'hidden' }}>
      <BandHead pad={P} size={18}>{stop.town}</BandHead>
      {stop.sessions.map((c, i) => (
        <div key={i} style={{ display: 'grid', gap: 5, paddingTop: i ? 12 : 0, borderTop: i ? '1px solid ' + HAIR_2 : 'none' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 18 }}>
            <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 15, letterSpacing: '-.01em', color: INK }}>{c.network}</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 22, color: CYAN, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{plugged(c.minutes) || '\u2014'}</span>
          </div>
          {c.socStart !== null && c.socEnd !== null && (
            <div style={{ fontSize: 13, letterSpacing: '.12em', color: INK_3, fontVariantNumeric: 'tabular-nums' }}>{c.socStart}% → {c.socEnd}%</div>
          )}
        </div>
      ))}
    </div>
  );
}

function refitDay(map, W0, H0, W, H) {
  const P = (map.path || []).map(([x, y]) => [x * W0, y * H0]);
  const S = (map.stops || []).map((s) => [s.x * W0, s.y * H0]);
  const all = P.concat(S);
  if (!all.length) return { ...map };
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const r = Math.min(1, (W * 0.9) / Math.max(maxX - minX, 1), (H * 0.9) / Math.max(maxY - minY, 1));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const fx = (X) => (W / 2 + (X - cx) * r) / W, fy = (Y) => (H / 2 + (Y - cy) * r) / H;
  return {
    ...map,
    path: P.map(([X, Y]) => [fx(X), fy(Y)]),
    stops: (map.stops || []).map((s, i) => ({ ...s, x: fx(S[i][0]), y: fy(S[i][1]) })),
    kmPerPx: map.kmPerPx ? map.kmPerPx / r : 0,
  };
}

function DayMap({ map, right, tone, titleTone }) {
  const L = tone === 'light';
  const T1 = L ? NAVY : INK, T3 = L ? 'rgba(28,36,44,.64)' : INK_3, TC = L ? BRONZE_D : CYAN_D, RULE = L ? 'rgba(28,36,44,.45)' : 'rgba(246,240,227,.45)';
  /* The job lays each day out for a 720x460 map. This map is shorter
     (720x288), so the day is refitted here: one scale on both axes, centred,
     and never enlarged past its original size, so the scale bar stays honest. */
  const src = React.useMemo(() => refitDay(map, 720, 460, 720, 288), [map]);
  const W = 720, H = 288;
  const pts = (src.path || []).map(([x, y]) => [x * W, y * H]);
  const plotted = pts.length > 1;
  const line = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const stops = src.stops || [];
  const labels = layoutLabels(stops, W, H);
  const kmPerPx = src.kmPerPx || 0;
  let barKm = 0;
  if (kmPerPx > 0) { for (const n of SCALE_STEPS) { if (n / kmPerPx <= W * 0.34) barKm = n; } if (!barKm) barKm = SCALE_STEPS[0]; }
  const barPct = barKm ? (barKm / kmPerPx / W) * 100 : 0;
  const [openStop, setOpenStop] = React.useState(null);
  /* The hit circles (and the visible pins themselves) are drawn in viewBox
     units, so on a phone — where the map renders well under its authored
     width — a fixed r read as a ~10px target and taps mostly missed, and the
     dot itself shrank to a couple of visible pixels with nothing to signal
     it was tappable. Measure the rendered box once and derive both from it:
     the hit area never drops below a 44px finger, and the visible marker
     grows to match rather than staying pinned at its desktop size. */
  const boxRef = React.useRef(null);
  const [renderedPx, setRenderedPx] = React.useState(W);
  React.useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => setRenderedPx(el.clientWidth || W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);
  const hitR = Math.max(15, (22 * W) / renderedPx);
  /* Never below the size the map was drawn at; capped so a very narrow
     screen doesn't blow the pins up into blobs. */
  const markScale = Math.min(2.4, Math.max(1, W / renderedPx));
  /* The day can change under the panel — a popup pinned to the old day's
     geometry would hang in the wrong place. */
  React.useEffect(() => { setOpenStop(null); }, [map.key]);
  const charged = stops.filter((s) => (s.sessions || []).length);
  const active = charged.find((s) => s.x + ',' + s.y === openStop) || null;
  /* On a phone the short map would be a strip, so it shows a taller window
     (the old 720x460) with the route centred in it. */
  const tall = renderedPx < 560;
  const vbY = tall ? -(460 - H) / 2 : 0, vbH = tall ? 460 : H;
  const VB = '0 ' + vbY + ' ' + W + ' ' + vbH;
  /* Square the map's top corner on a side where the selected tab runs flush
     with the end of the strip, so the tab's edge runs straight into the map's. */
  const [flush, setFlush] = React.useState({ l: false, r: false });
  React.useEffect(() => {
    /* This map's own day tabs: the strip beside it, not the first one on the page
       (a Shopify page can hold both the Daily Log and the Archive). */
    const sec = boxRef.current && boxRef.current.closest('section');
    const strip = (sec && sec.parentElement && sec.parentElement.querySelector('.rtam-daystrip[data-daytabs]'))
      || (typeof document !== 'undefined' && document.querySelector('.rtam-daystrip[data-daytabs]'));
    if (!strip) return;
    const measure = () => {
      const card = strip.querySelector('[data-open="true"]');
      const s = strip.getBoundingClientRect(), c = card && card.getBoundingClientRect();
      const l = !!c && c.left - s.left < 12, r = !!c && s.right - c.right < 12;
      setFlush((f) => (f.l === l && f.r === r ? f : { l, r }));
    };
    measure();
    const t = setTimeout(measure, 450);
    strip.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); strip.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); };
  }, [map.key, renderedPx]);
  /* "Day 7 · Sep 8" → "Day 7 Route · Sep 8". */
  const bits = String(map.label || '').split('·').map((s) => s.trim()).filter(Boolean);
  const title = bits.length > 1 ? bits[0] + ' Route · ' + bits.slice(1).join(' · ') : (bits[0] || 'Route');
  return (
    /* Full width and unboxed, framed like Every Road So Far (RouteMap.jsx):
       the map sits on the panel colour, edge to edge. */
    <section style={{ display: 'grid', gap: 14 }} aria-label={title}>
      <div ref={boxRef} className="rtam-daymap-frame" style={{ position: 'relative', zIndex: 1, marginTop: -2, background: PANEL, border: '2px solid ' + (plotted ? CYAN_D : HAIR), borderRadius: (flush.l ? 0 : 10) + 'px ' + (flush.r ? 0 : 10) + 'px 10px 10px', overflow: 'visible' }} onClick={() => setOpenStop(null)}>
        {/* aspect-ratio keeps the box at the viewBox's shape, so the equal-scale
            projection is not stretched by the column width. */}
        <svg viewBox={VB} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: W + ' / ' + vbH, borderRadius: 8 }}>
          <defs><pattern id="rtam-grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0v48" fill="none" stroke={GRID} strokeWidth="1" /></pattern></defs>
          <rect x={0} y={vbY} width={W} height={vbH} fill="url(#rtam-grid)" />
          <polyline points={line} fill="none" stroke={CYAN_LINE} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {stops.map((s, i) => (
            <g key={'m' + i}>
              {s.kind === 'end' && <circle cx={s.x * W} cy={s.y * H} r={10 * markScale} fill="none" stroke="rgba(246,240,227,.5)" strokeWidth={1.5 * Math.sqrt(markScale)} />}
              {(s.sessions || []).length > 0 && s.kind === 'charge' && <circle cx={s.x * W} cy={s.y * H} r={9 * markScale} fill="none" stroke="rgba(0,180,217,.34)" strokeWidth={1.5 * Math.sqrt(markScale)} />}
              <circle cx={s.x * W} cy={s.y * H} r={(s.kind === 'charge' ? 4 : 6) * markScale} fill={s.kind === 'charge' ? PANEL : CYAN_LINE} stroke={CYAN_LINE} strokeWidth={2 * Math.sqrt(markScale)} />
            </g>
          ))}
          {/* Stroke-then-fill puts a ground-coloured halo behind the type so a
              label crossing the route stays readable. */}
          {labels.map((l, i) => (
            <text key={'l' + i} x={l.tx} y={l.ty} textAnchor={l.anchor} fill={INK_2} stroke={PANEL} strokeWidth="4" strokeLinejoin="round" style={{ paintOrder: 'stroke', fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '1.4px' }}>{l.text}</text>
          ))}
        </svg>
        {charged.length > 0 && (
          <svg viewBox={VB} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            {charged.map((s) => {
              const id = s.x + ',' + s.y;
              return (
                <circle key={'h' + id} cx={s.x * W} cy={s.y * H} r={hitR} fill="transparent" style={{ cursor: 'pointer' }}
                  onMouseEnter={CAN_HOVER ? () => setOpenStop(id) : undefined}
                  onMouseLeave={CAN_HOVER ? () => setOpenStop((v) => (v === id ? null : v)) : undefined}
                  onClick={(e) => { e.stopPropagation(); setOpenStop((v) => (v === id ? null : id)); }} />
              );
            })}
          </svg>
        )}
        {active && <StopPopup stop={active} yFrac={(active.y * H - vbY) / vbH} />}
        {!plotted && <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, position: 'absolute', left: 12, bottom: 10, fontSize: 13, letterSpacing: '-.01em', color: INK_4 }}>Awaiting the first closed day</span>}
      </div>
      <div style={{ fontFamily: HEAD_FONT, fontWeight: 600, display: 'flex', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap', fontSize: 14, letterSpacing: '-.01em', color: T3 }}>
        <div style={{ flex: '1 1 auto', display: 'grid', gap: 8, justifyItems: 'start' }}>
          {barPct > 0 && (
            <div style={{ width: barPct + '%', minWidth: 40, display: 'flex', alignItems: 'center' }}>
              <span style={{ width: 1, height: 9, background: RULE }}></span>
              <span style={{ flex: 1, height: 1, background: RULE }}></span>
              <span style={{ width: 1, height: 9, background: RULE }}></span>
            </div>
          )}
          {barPct > 0 && <span style={{ whiteSpace: 'nowrap' }}>{barKm.toLocaleString()} km</span>}
          {charged.length > 0 && <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 13, letterSpacing: '-.01em', color: T3, whiteSpace: 'nowrap' }}>Hover / tap pins for charge info</span>}
        </div>
        {/* Right-hand stack: distance, time plugged in, stops — one under the other
            so the two figures share an edge and read as a pair. */}
        <div style={{ flex: '0 0 auto', display: 'grid', gap: 5, justifyItems: 'end', textAlign: 'right' }}>
          <span style={{ color: T1, whiteSpace: 'nowrap' }}>{map.km.toLocaleString()} km</span>
          {map.chargeMinutes > 0 && <span style={{ color: TC, whiteSpace: 'nowrap' }}>{plugged(map.chargeMinutes)} charging</span>}
          <span style={{ whiteSpace: 'nowrap' }}>{(map.chargeStops ?? stops.filter(s => s.kind === 'charge').length).toLocaleString()} stops</span>
        </div>
      </div>
    </section>
  );
}

/* The day tabs above the daily map. */
function DayStrip({ rows, activeKey, onSelect }) {
  /* The day tabs sit directly on the daily map. The selected tab is a solid
     cyan tab: its bottom is open onto the map's cyan outline and curves out
     into it like a browser tab (the "neck" below the tab, with page-coloured
     fillets either side). At either end of the strip the tab runs straight
     down into the map's side instead (DayMap squares that corner). Picking a
     day scrolls just far enough to keep its tab in view. */
  const stripRef = React.useRef(null);
  const [edge, setEdge] = React.useState({ l: false, r: false });
  React.useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const measure = () => {
      const card = strip.querySelector('[data-open="true"]');
      if (!card) return;
      const s = strip.getBoundingClientRect(), c = card.getBoundingClientRect();
      const l = c.left - s.left < 12, r = s.right - c.right < 12;
      setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
    };
    measure();
    strip.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    const t = setTimeout(measure, 450);
    return () => { clearTimeout(t); strip.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); };
  }, [activeKey]);
  React.useEffect(() => {
    const strip = stripRef.current;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    const card = strip.querySelector('[data-open="true"]');
    if (!card) return;
    const sr = strip.getBoundingClientRect(), rr = card.getBoundingClientRect(), pad = 12;
    let d = 0;
    if (rr.left < sr.left + pad) d = rr.left - sr.left - pad; // the browser stops at the start, so the first tab ends flush
    else if (rr.right > sr.right - pad) d = rr.right - sr.right + pad;
    if (d) strip.scrollBy({ left: d, behavior: 'smooth' });
  }, [activeKey]);
  const open = rows.find((r) => r.key && r.key === activeKey) || null;
  const FILL = DAY_HL, PAGE = NAVY, R = 10;
  /* A row may carry a tag (the Shopify Break notice block sets "Holiday break" on
     the days of a break): its number takes the tag colour, its outline turns cyan
     and the tag gets a line of its own. The line is only drawn while some row has
     a tag, so the dashboard's tabs are unchanged. */
  const tagged = rows.some((r) => r.tag);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10, minWidth: 0 }}>
      {/* One line, fixed height, so changing day never shifts the page; a
          name too long for the screen ends in an ellipsis (full text on hover). */}
      {(() => {
        const line = open ? (open.plotted ? routeLabel(open.from, open.to, open.province) : SOON) : 'Pick a day to see its route';
        return (
          <div title={line + (open && open.note ? ' · ' + open.note : '')} style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 'clamp(14px, 4.1vw, 16px)', lineHeight: '24px', height: 24, letterSpacing: '-.01em', color: INK, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {line}{open && open.note && <span style={{ color: INK_3 }}>{' · ' + open.note}</span>}
          </div>
        );
      })()}
      <div ref={stripRef} className="rtam-daystrip" data-daytabs="" style={{ display: 'flex', alignItems: 'flex-end', gap: 10, overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', overscrollBehaviorX: 'contain' }}>
        {rows.map((r, i) => {
          const can = !!(r.plotted && onSelect);
          const on = !!(r.key && r.key === activeKey);
          const dayNo = String(r.day || '').replace(/^\s*day\s*/i, '');
          const dim = on ? 'rgba(28,36,44,.72)' : INK_3;
          const tagColor = r.tagColor || BRONZE_D;
          return (
            <button key={r.key || i} type="button" disabled={!can} data-open={on ? 'true' : 'false'} onClick={can ? () => onSelect(r.key) : undefined}
              title={can ? 'Show this day on the map' : 'No route yet for this day'}
              style={{ position: 'relative', flex: '0 0 112px', display: 'grid', gap: 3, alignContent: 'start', textAlign: 'left', cursor: can ? 'pointer' : 'default', opacity: can || on || r.tag ? 1 : 0.55, fontFamily: 'inherit', padding: '10px 12px 9px', marginBottom: R, color: on ? NAVY : INK,
                ...(on
                  ? { background: FILL, border: '2px solid ' + FILL, borderBottom: 0, borderRadius: R + 'px ' + R + 'px 0 0' }
                  : { background: 'transparent', border: '1px solid ' + (r.tag ? CYAN_D : HAIR), borderRadius: 8 }) }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
                <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 13, letterSpacing: '-.01em', color: dim }}>Day</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 28, lineHeight: 1, letterSpacing: '-.03em', fontVariantNumeric: 'tabular-nums', color: on ? NAVY : (r.tag ? tagColor : CYAN_D) }}>{dayNo}</span>
              </span>
              <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', color: on ? NAVY : INK_2 }}>{r.date}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 15, fontVariantNumeric: 'tabular-nums', color: on ? NAVY : INK }}>{r.km} <span style={{ fontFamily: HEAD_FONT, fontSize: 12, color: on ? dim : BRONZE_D }}>km</span></span>
              {/* Always drawn, so every tab is the same height; a day without charging shows a dash. */}
              <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 13, letterSpacing: '-.01em', color: on ? NAVY : (r.chargeMinutes > 0 ? CYAN_D : INK_3) }}>{r.chargeMinutes > 0 ? plugged(r.chargeMinutes) : r.chargeMinutes === 0 ? 'No charging' : '—'}</span>
              {/* Says what the time is: without it, it reads as driving time. Its own
                  line because the tab is too narrow for "10h 02m charging". Always drawn
                  (blank when there's no time) so every tab stays the same height. */}
              <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 11, lineHeight: 1, marginTop: -2, letterSpacing: '-.01em', color: on ? NAVY : CYAN_D }}>{r.chargeMinutes > 0 ? 'charging' : '\u00a0'}</span>
              {tagged && <span style={{ fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 11, lineHeight: 1.2, letterSpacing: '-.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: on ? NAVY : tagColor }}>{r.tag || '\u00a0'}</span>}
              {on && (
                /* The neck: fills the space down to the map's outline and flares
                   out into it. Fillets are page-coloured quarter circles. */
                <span aria-hidden="true" style={{ position: 'absolute', top: '100%', height: R, left: edge.l ? -2 : -2 - R, right: edge.r ? -2 : -2 - R, background: FILL, pointerEvents: 'none' }}>
                  {!edge.l && <span style={{ position: 'absolute', left: 0, top: 0, width: R, height: R, background: PAGE, borderBottomRightRadius: R }}></span>}
                  {!edge.r && <span style={{ position: 'absolute', right: 0, top: 0, width: R, height: R, background: PAGE, borderBottomLeftRadius: R }}></span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* The condensed day list that sits beside the map and drives it. Two lines per
   row on desktop so the whole window fits the map's height.

   On mobile the same rows become a horizontal strip of narrow day buttons —
   day number set large because that is the only thing you scan by — and the
   selected one widens to half the viewport to show the route. Everything that
   changes shape lives in the rtam-dl-* classes so the media query owns it. */
/* Selected-day block colour. Cyan = the page's "selected" colour (it also marks
   the chosen bar in Distance Per Day); window.RTAM_DAY_HL can override. */
const DAY_HL = (typeof window !== 'undefined' && window.RTAM_DAY_HL) || CYAN_D;
function DayList({ rows, activeKey, onSelect, onLatest, following }) {
  /* On mobile the rows are a horizontal strip of equal-width day cards. Picking
     a day never changes any card's width (that resize, then a scroll, read as
     a double jerk); the strip only scrolls if the picked card is partly out of
     view, and only as far as needed. Its route shows in one line under the
     strip, full width, so long names wrap instead of being cut off. */
  const stripRef = React.useRef(null);
  React.useEffect(() => {
    const strip = stripRef.current;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    const row = strip.querySelector('.rtam-daylist-row.is-open');
    if (!row) return;
    const sr = strip.getBoundingClientRect(), rr = row.getBoundingClientRect(), pad = 16;
    let d = 0;
    if (rr.left < sr.left + pad) d = rr.left - sr.left - pad;
    else if (rr.right > sr.right - pad) d = rr.right - sr.right + pad;
    if (d) strip.scrollBy({ left: d, behavior: 'smooth' });
  }, [activeKey]);
  const openRow = rows.find((r) => r.key && r.key === activeKey) || null;
  return (
    <div className="rtam-daylist" style={{ position: 'absolute', inset: 0, background: 'rgba(246,240,227,.06)', border: '1px solid ' + HAIR, display: 'grid', gridTemplateRows: 'auto minmax(0,1fr)' }}>
      <div style={{ padding: 0, overflow: 'hidden', borderRadius: RR + ' ' + RR + ' 0 0' }}>
        {/* The note and the button share one fixed-height slot, so switching
            between them doesn't nudge the header (and the log) up and down. */}
        <BandHead pad={0} inset={18} right={<span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36 }}>{following
          ? <span style={bandNote}>Select a day</span>
          : <BandButton onClick={onLatest}>Latest</BandButton>}</span>}>Daily Log</BandHead>
      </div>
      <div ref={stripRef} className="rtam-daylist-rows" style={{ overflowY: 'auto' }}>
        {rows.map((r, i) => {
          const clickable = !!(r.plotted && onSelect);
          const active = !!(r.key && r.key === activeKey);
          const dayNo = String(r.day || '').replace(/^\s*day\s*/i, '');
          return (
            <div key={r.key || i} className={'rtam-daylist-row' + (active ? ' is-open' : '') + (clickable ? '' : ' is-inert')}
              onClick={clickable ? () => onSelect(r.key) : undefined}
              title={clickable ? 'Show this day on the map' : 'No route yet for this day'}
              style={{ display: 'grid', gridTemplateColumns: '52px minmax(0,1fr) auto', gap: '5px 14px', padding: '14px 18px', borderBottom: '1px solid ' + HAIR_2, cursor: clickable ? 'pointer' : 'default', background: 'transparent' }}>
              {/* The selected day: a solid block behind DAY and its number, from
                  the row's left edge to just short of the details. */}
              <div className="rtam-dl-head" style={{ gridRow: 'span ' + (r.note ? 3 : 2), display: 'grid', gap: 1, alignContent: 'start', ...(active ? { background: DAY_HL, margin: '-14px -7px -14px -18px', padding: '14px 7px 14px 18px' } : {}) }}>
                <span className="rtam-dl-daypre" style={{ fontFamily: HEAD_FONT, fontSize: 12, fontWeight: 600, letterSpacing: '-.01em', color: active ? 'rgba(28,36,44,.72)' : INK_4 }}>Day</span>
                <span className="rtam-dl-day" style={{ fontSize: 26, fontWeight: 600, lineHeight: 1, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums', color: active ? NAVY : CYAN_D }}>{dayNo}</span>
              </div>
              <div className="rtam-dl-date" style={{ fontFamily: HEAD_FONT, fontSize: 13, fontWeight: 600, letterSpacing: '-.01em', color: INK_3 }}>{r.date}</div>
              <div className="rtam-dl-km" style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums', textAlign: 'right', color: INK }}>{r.km} <span style={{ color: BRONZE_D, fontSize: 9, letterSpacing: '.16em' }}>KM</span>
                {r.chargeMinutes > 0 && <div className="rtam-dl-charge" style={{ marginTop: 3, fontSize: 12, fontWeight: 600, letterSpacing: '0', color: CYAN_D }}>{plugged(r.chargeMinutes)} <span style={{ color: BRONZE_D, fontSize: 9, letterSpacing: '.16em' }}>CHARGING</span></div>}
              </div>
              {r.plotted
                ? <div className="rtam-dl-loc" style={{ fontFamily: HEAD_FONT, fontWeight: 600, gridColumn: '2 / -1', fontSize: 14, lineHeight: 1.5, letterSpacing: '-.01em', color: active ? INK : INK_2 }}>{routeLabel(r.from, r.to, r.province)}</div>
                : <div className="rtam-dl-soon" style={{ fontFamily: HEAD_FONT, fontWeight: 600, gridColumn: '2 / -1', fontSize: 13, lineHeight: 1.5, letterSpacing: '-.01em', color: INK_4 }}>{SOON}</div>}
              {r.note && <div className="rtam-dl-note" style={{ gridColumn: '2 / -1', fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 13, lineHeight: 1.5, letterSpacing: '-.01em', color: INK_3 }}>{r.note}</div>}
            </div>
          );
        })}
      </div>
      {/* Phone only (hidden on desktop by the base rule below): the picked
          day's route, full width under the strip. */}
      <div className="rtam-dl-detail" style={{ display: 'none' }}>
        {openRow ? (openRow.plotted ? routeLabel(openRow.from, openRow.to, openRow.province) : SOON) : 'Select a day'}
      </div>
    </div>
  );
}


/* Dropdowns, built to behave like the driveprotected.com theme's accordions
   (its AccordionDetails): a hairline between rows, a + that turns to × when
   open, the height easing open over 250 ms and the content fading up 10 px.
   Colours and type are RTAM's. A row's content mounts on first open, so the
   closed page stays light and charts measure their real width. Any number of
   rows can be open at once, as in the theme's FAQ. */
(function dropdownStyles() {
  if (typeof document === 'undefined' || document.getElementById('rtam-dd-style')) return;
  const st = document.createElement('style');
  st.id = 'rtam-dd-style';
  st.textContent = [
    '.rtam-dds{border-block:1px solid ' + HAIR + '}',
    '.rtam-dd+.rtam-dd{border-block-start:1px solid ' + HAIR + '}',
    '.rtam-dd>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:16px;padding-block:26px;outline:none}',
    '.rtam-dd>summary::-webkit-details-marker{display:none}',
    '.rtam-dd-title{font-family:' + HEAD_FONT + ';font-weight:600;font-size:clamp(18px,1.9vw,22px);line-height:1.2;letter-spacing:-.03em;color:' + INK + ';transition:color .2s}',
    '.rtam-dd-meta{font-family:' + HEAD_FONT + ';font-weight:600;font-size:14px;letter-spacing:-.01em;color:' + INK_3 + ';text-align:right}',
    '.rtam-dd-icon{flex:0 0 auto;width:14px;height:14px;color:' + INK + ';transition:transform .3s ease}',
    '.rtam-dd[data-open="true"] .rtam-dd-icon{transform:rotate(45deg)}',
    '.rtam-dd>summary:hover .rtam-dd-title,.rtam-dd>summary:focus-visible .rtam-dd-title{color:' + CYAN + '}',
    '.rtam-dd>summary:focus-visible{box-shadow:0 0 0 2px ' + CYAN + ';border-radius:4px}',
    '.rtam-dd-body{padding-block-end:32px;display:grid;gap:20px}',
    '@media (max-width:560px){.rtam-dd>summary{padding-block:20px}.rtam-dd-meta{display:none}}',
    '.rtam-pill{transition:background-color .2s,color .2s,border-color .2s}.rtam-pill[aria-pressed="false"]:hover,a.rtam-pill:hover{border-color:var(--pill-hover,' + INK + ')!important}.rtam-pill:focus-visible{outline:2px solid ' + CYAN + ';outline-offset:2px}',
  ].join('');
  document.head.appendChild(st);
})();

function Dropdowns({ children }) {
  return <div className="rtam-dds">{children}</div>;
}

function Dropdown({ title, meta, children }) {
  const ref = React.useRef(null);
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const first = React.useRef(true);

  React.useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = ref.current;
    const summary = el.querySelector('summary');
    const body = el.querySelector('.rtam-dd-body');
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.getAnimations().forEach((a) => a.cancel());
    if (body) body.getAnimations().forEach((a) => a.cancel());
    if (open) {
      el.open = true;
      if (calm || !el.animate) return;
      el.style.overflow = 'hidden';
      const grow = el.animate({ height: [summary.offsetHeight + 'px', el.scrollHeight + 'px'] }, { duration: 250, easing: 'ease' });
      if (body) body.animate({ opacity: [0, 1], transform: ['translateY(10px)', 'translateY(0)'] }, { duration: 150, delay: 150, easing: 'ease', fill: 'backwards' });
      grow.onfinish = () => { el.style.overflow = ''; };
    } else {
      if (calm || !el.animate) { el.open = false; return; }
      el.style.overflow = 'hidden';
      if (body) body.animate({ opacity: [1, 0] }, { duration: 150, fill: 'forwards' });
      const shrink = el.animate({ height: [el.offsetHeight + 'px', summary.offsetHeight + 'px'] }, { duration: 250, easing: 'ease' });
      shrink.onfinish = () => {
        el.open = false;
        el.style.overflow = '';
        if (body) body.getAnimations().forEach((a) => a.cancel());
      };
    }
  }, [open]);

  const toggle = (e) => {
    e.preventDefault();
    if (!open) setMounted(true);
    setOpen(!open);
  };

  return (
    <details ref={ref} className="rtam-dd" data-open={open ? 'true' : 'false'}>
      <summary onClick={toggle} aria-expanded={open ? 'true' : 'false'}>
        <span className="rtam-dd-title">{title}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
          {meta && <span className="rtam-dd-meta">{meta}</span>}
          <svg className="rtam-dd-icon" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 0v14M0 7h14" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
        </span>
      </summary>
      <div className="rtam-dd-body">{mounted ? children : null}</div>
    </details>
  );
}

Object.assign(window, { DayStrip, Counter, Counters, CountUp, Metric, SplitMetric, DistanceBars, LogRow, DayList, DayMap, BandHead, BandButton, bandNote: bandNote, Dropdowns, Dropdown });
