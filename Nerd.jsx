const { Eyebrow, StatReadout, Chip } = window.RoadToAMillionDesignSystem_6606d4;

/* No boxes: sections sit straight on the page background (Dan, Dec 2026).
   Plate is kept as a name so call sites don't change, but it draws a plain
   grid with no fill, border, radius or padding. */
const Plate = ({ style, className, children }) => <div className={className} style={{ display: 'grid', alignContent: 'start', ...(style || {}), borderRadius: 0 }}>{children}</div>;
const { RR, PANEL } = window.RTAM_INK;
/* Everything in this file is drawn inside The Full Record, which sits on solid
   bone, so its palette is dark-on-light: navy type and rules, a deeper cyan and
   bronze where they carry text, the brand cyan and bronze for marks. */
const B_INK = '#1C242C';
const B_INK_2 = 'rgba(28,36,44,.8)';
const B_INK_3 = 'rgba(28,36,44,.64)';
const B_INK_4 = 'rgba(28,36,44,.48)';
const B_HAIR = 'rgba(28,36,44,.16)';
const B_GRID = 'rgba(28,36,44,.08)';
const B_CYAN_LINE = '#00A3C4';          // dots and lines
const B_CYAN_D = '#A47D51';             // figures on bone: the brand bronze
const B_BRONZE_D = '#1C242C';           // was bronze text; navy on bone keeps the colours simple
const B_BRONZE_MARK = '#A47D51';        // bronze dots and lines
const B_BONE = '#F6F0E3';

/* The nerd section. Everything here is derived from payloads the odometer job
   already fetches, so none of it costs an extra Tessie call — except battery
   health, which is one soft request that fails quietly. */

const B_AXIS = 'rgba(28,36,44,.3)';
const B_AXIS_TEXT = B_INK_3;

/* Round a range outward to sensible tick values so the axis reads in whole
   numbers rather than whatever the extremes happen to be. */
function niceScale(min, max, steps) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return { lo: 0, hi: 1, ticks: [0, 1] };
  const raw = (max - min) / steps;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || mag * 10;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return { lo, hi, ticks };
}

/* Every drive as a dot: outside temperature against consumption.
   Coloured by country (Canada Cyan, US Bronze) — a colour per province ran out
   of distinct colours long before the trip will run out of provinces. A place
   in the legend previews on hover and locks on click (tap on phones): its dots
   come forward, everything else dims. Hovering (or tapping) a dot shows its
   day, town and figures. The Bone line is the typical (median) Wh/km in each
   2°C band. */
const CTRY = { CA: { color: B_CYAN_LINE, label: 'Canada' }, US: { color: B_BRONZE_MARK, label: 'United States' } };
const HEAD = '"Montserrat", "Arial", sans-serif';
/* Readable text and controls, after the driveprotected.com theme: notes in
   sentence case at 14px (its --text-sm), filters as round pill buttons, and a
   select like its form inputs. Figures stay in mono. */
const NOTE = { fontFamily: HEAD, fontWeight: 600, fontSize: 14, lineHeight: 1.5, letterSpacing: '-.01em', color: B_INK_2 };
const NOTE_DIM = { ...NOTE, fontSize: 13, color: B_INK_3 };
function Pill({ active, onClick, children, color }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active ? 'true' : 'false'} className="rtam-pill"
      style={{ '--pill-hover': color || B_INK, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 18px', borderRadius: 999, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: HEAD, fontWeight: 600, fontSize: 15, lineHeight: 1.2, letterSpacing: '-.01em', border: '2px solid ' + (active ? B_INK : 'rgba(28,36,44,.22)'), background: active ? B_INK : 'transparent', color: active ? B_BONE : B_INK }}>
      {color && <span style={{ width: 10, height: 10, borderRadius: 999, background: color, display: 'inline-block' }}></span>}
      {children}
    </button>
  );
}
const SELECT_BG = 'transparent url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%278%27%3E%3Cpath d=%27M1 1l5 5 5-5%27 fill=%27none%27 stroke=%27%231C242C%27 stroke-width=%271.6%27/%3E%3C/svg%3E") no-repeat right 16px center';
const SELECT = { appearance: 'none', WebkitAppearance: 'none', width: '100%', minHeight: 48, padding: '12px 44px 12px 16px', borderRadius: 8, border: '1px solid rgba(28,36,44,.3)', background: SELECT_BG, color: B_INK, fontFamily: HEAD, fontWeight: 600, fontSize: 16, lineHeight: 1.3, letterSpacing: '-.01em', cursor: 'pointer' };
function EfficiencyScatter({ data, head, headRight }) {
  const Band = window.BandHead;
  const pts = (data && data.points) || [];
  const trend = (data && data.trend) || [];
  /* The chart draws at its real pixel width so type and dots keep their size;
     on a phone it goes nearly square instead of shrinking to a strip. */
  const [bw, setBw] = React.useState(720);
  const narrow = bw < 560;
  const W = Math.max(280, Math.round(bw)), H = narrow ? Math.round(W * 0.9) : Math.round(W * 0.47), L = narrow ? 44 : 58, R = 14, T = 16, B = 42;
  const [country, setCountry] = React.useState(null); // null = both
  const [lockPlace, setLockPlace] = React.useState(null);
  const [tip, setTip] = React.useState(null); // index into pts
  const boxRef = React.useRef(null);
  const canHover = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: hover)').matches;
  /* A dot is "on" when it belongs to the chosen place, or failing that the
     chosen country; with neither chosen every dot is on. */
  const isOn = (p) => lockPlace ? p.prov === lockPlace : country ? p.ctry === country : true;
  const active = !!(lockPlace || country);
  React.useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBw(el.clientWidth || 720));
    ro.observe(el); setBw(el.clientWidth || 720);
    return () => ro.disconnect();
  }, [pts.length > 0]);
  if (!pts.length) {
    return (
      <Plate tone="raised" pad={24} style={{ gap: 16, borderRadius: RR }}>
        {head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0} right={headRight} rule={false}>{head}</Band>}
        <div style={{ fontFamily: HEAD, fontWeight: 600, padding: 40, textAlign: 'center', fontSize: 14, letterSpacing: '-.01em', color: B_INK_4 }}>Awaiting drives with temperature data</div>
      </Plate>
    );
  }
  const xs = niceScale(Math.min(...pts.map(p => p.t)), Math.max(...pts.map(p => p.t)), 6);
  const ys = niceScale(Math.min(...pts.map(p => p.wh)), Math.max(...pts.map(p => p.wh)), 5);
  const px = (t) => L + ((t - xs.lo) / (xs.hi - xs.lo)) * (W - L - R);
  const py = (w) => H - B - ((w - ys.lo) / (ys.hi - ys.lo)) * (H - T - B);
  const colorOf = (p) => (CTRY[p.ctry] || CTRY.CA).color;
  /* Nearest dot to the pointer, within ~14 screen px; with a place selected,
     only its dots answer. */
  const pick = (e) => {
    const el = boxRef.current; if (!el) return null;
    const r = el.getBoundingClientRect(); const k = W / r.width;
    const x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k;
    let best = null, bd = (14 * k) ** 2;
    pts.forEach((p, i) => {
      if (!isOn(p)) return;
      const d = (px(p.t) - x) ** 2 + (py(p.wh) - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  };
  /* Legend: grouped by country, in order of first appearance. */
  const groups = ['CA', 'US'].map((c) => ({ c, places: [...new Set(pts.filter((p) => p.ctry === c).map((p) => p.prov))] })).filter((g) => g.places.length);
  const order = pts.map((p, i) => i).sort((a, b) => (active ? isOn(pts[a]) - isOn(pts[b]) : 0));
  const placeGroups = groups.filter((g) => !country || g.c === country);
  const tp = tip !== null ? pts[tip] : null;
  return (
    <Plate tone="raised" pad={24} style={{ gap: 16, borderRadius: RR }}>
      {head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0} right={headRight} rule={false}>{head}</Band>}
      <div ref={boxRef} style={{ position: 'relative' }}
        onMouseMove={canHover ? (e) => setTip(pick(e)) : undefined}
        onMouseLeave={canHover ? () => setTip(null) : undefined}
        onClick={!canHover ? (e) => setTip(pick(e)) : undefined}>
        <svg viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: W + ' / ' + H, borderRadius: RR }}>
          {ys.ticks.map((v, i) => (
            <g key={'y' + i}>
              <line x1={L} y1={py(v)} x2={W - R} y2={py(v)} stroke={B_GRID} strokeWidth="1" />
              <text x={L - 10} y={py(v) + 4} textAnchor="end" fill={B_AXIS_TEXT} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1px' }}>{v}</text>
            </g>
          ))}
          {xs.ticks.map((v, i) => (
            <text key={'x' + i} x={px(v)} y={H - B + 20} textAnchor="middle" fill={B_AXIS_TEXT} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1px' }}>{v}°</text>
          ))}
          <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={B_AXIS} strokeWidth="1" />
          <line x1={L} y1={T} x2={L} y2={H - B} stroke={B_AXIS} strokeWidth="1" />
          {/* Freezing is the line that matters in this dataset. */}
          {xs.lo < 0 && xs.hi > 0 && <line x1={px(0)} y1={T} x2={px(0)} y2={H - B} stroke="rgba(28,36,44,.25)" strokeDasharray="3 4" strokeWidth="1" />}
          {order.map((i) => {
            const p = pts[i], on = active && isOn(p);
            return <circle key={i} cx={px(p.t)} cy={py(p.wh)} r={on ? 3.8 : 3} fill={colorOf(p)} fillOpacity={active ? (on ? 0.95 : 0.1) : 0.7} />;
          })}
          {trend.length > 1 && <polyline points={trend.map((q) => px(q.t).toFixed(1) + ',' + py(q.wh).toFixed(1)).join(' ')} fill="none" stroke={B_INK} strokeOpacity={active ? 0.45 : 0.9} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
          {tp && <circle cx={px(tp.t)} cy={py(tp.wh)} r={7} fill="none" stroke={B_INK} strokeWidth="1.5" />}
        </svg>
        {tp && (() => {
          const x = (px(tp.t) / W) * 100, y = (py(tp.wh) / H) * 100;
          const left = x < 25 ? '0' : x > 75 ? '-100%' : '-50%';
          const below = y < 40;
          return (
            <div style={{ position: 'absolute', left: x + '%', top: y + '%', transform: 'translate(' + left + ',' + (below ? '14px' : 'calc(-100% - 14px)') + ')', pointerEvents: 'none', zIndex: 3, minWidth: narrow ? 0 : 200, maxWidth: narrow ? 230 : 280, padding: '12px 14px', display: 'grid', gap: 6, background: '#FFFFFF', border: '1px solid rgba(28,36,44,.14)', borderRadius: RR, boxShadow: '0 10px 28px rgba(28,36,44,.18)' }}>
              {tp.day && <span style={{ ...NOTE_DIM, color: B_BRONZE_D }}>Day {tp.day} · {tp.date}</span>}
              <span style={{ fontFamily: HEAD, fontWeight: 600, letterSpacing: '-.03em', fontSize: 16, lineHeight: 1.25, color: B_INK }}>{tp.town ? tp.town + ', ' : ''}{tp.prov}</span>
              <span style={{ ...NOTE, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{Math.round(tp.t)}°C · <span style={{ color: colorOf(tp) }}>{tp.wh} Wh/km</span> · {tp.km} km</span>
            </div>
          );
        })()}
      </div>
      {/* Filters, as on the theme's collection tabs: country pills, then one
          select for a single province or state, filtered to that country. */}
      <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Pill active={!country} onClick={() => { setCountry(null); setLockPlace(null); setTip(null); }}>All {pts.length} drives</Pill>
          {groups.map((g) => (
            <Pill key={g.c} color={CTRY[g.c].color} active={country === g.c} onClick={() => { setCountry(country === g.c ? null : g.c); setLockPlace(null); setTip(null); }}>
              {CTRY[g.c].label} · {pts.filter((p) => p.ctry === g.c).length}
            </Pill>
          ))}
        </div>
        <label style={{ display: 'grid', gap: 8, maxWidth: narrow ? 'none' : 420 }}>
          <span style={NOTE}>Highlight a province or state</span>
          <select value={lockPlace || ''} onChange={(e) => { setLockPlace(e.target.value || null); setTip(null); }} style={{ ...SELECT, borderColor: lockPlace ? (CTRY[(pts.find((p) => p.prov === lockPlace) || {}).ctry] || CTRY.CA).color : SELECT.border.split(' ').pop() }}>
            <option value="">{country ? 'All of ' + CTRY[country].label : 'All places'}</option>
            {placeGroups.map((g) => (
              <optgroup key={g.c} label={CTRY[g.c].label}>
                {g.places.slice().sort().map((pl) => <option key={pl} value={pl}>{pl} ({pts.filter((p) => p.prov === pl).length} drives)</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <div style={{ display: 'flex', columnGap: 22, rowGap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {trend.length > 1 && <span style={{ ...NOTE, display: 'inline-flex', alignItems: 'center', gap: 10 }}><span style={{ width: 24, height: 3, background: B_INK, display: 'inline-block', borderRadius: 2 }}></span>Typical Wh/km at that temperature</span>}
          <span style={NOTE_DIM}>{canHover ? 'Hover a dot for that drive' : 'Tap a dot for that drive'} · drives of {(data && data.minKm) || 20} km or more</span>
        </div>
      </div>
    </Plate>
  );
}

/* Charge times. One dot per session along a log time axis, in three lanes:
   Supercharger, other quick charges, and overnight. The solid Bone mark is the
   typical (median) session, the dashed one the average; shortest and longest
   are named underneath. Hover (tap on phones) a dot for its day, town and
   figures. */
const LANE_COLOR = { sc: B_CYAN_LINE, other: B_BRONZE_MARK, night: 'rgba(28,36,44,.7)' };
function fmtMin(m) {
  if (m === null || m === undefined) return '—';
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60;
  return h + 'h' + (r ? ' ' + r + 'm' : '');
}
function ChargeTimes({ data, head, headRight }) {
  const Band = window.BandHead;
  const lanes = ((data && data.lanes) || []).filter((l) => l.n > 0);
  const boxRef = React.useRef(null);
  const [bw, setBw] = React.useState(720);
  const [tip, setTip] = React.useState(null); // [lane index, point index]
  const canHover = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: hover)').matches;
  React.useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBw(el.clientWidth || 720));
    ro.observe(el); setBw(el.clientWidth || 720);
    return () => ro.disconnect();
  }, [lanes.length > 0]);
  if (!lanes.length) {
    return (
      <Plate tone="raised" pad={24} style={{ gap: 16, borderRadius: RR }}>
        {head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0} right={headRight} rule={false}>{head}</Band>}
        <div style={{ fontFamily: HEAD, fontWeight: 600, padding: 40, textAlign: 'center', fontSize: 14, letterSpacing: '-.01em', color: B_INK_4 }}>Awaiting charge sessions</div>
      </Plate>
    );
  }
  const narrow = bw < 560;
  const W = Math.max(280, Math.round(bw)), L = 14, R = 18, LANE = narrow ? 64 : 58, GAP = 40, T = 28, B = 34;
  const H = T + lanes.length * LANE + (lanes.length - 1) * GAP + B;
  const all = lanes.flatMap((l) => l.points.map((p) => p.min));
  const lo = 1, hi = Math.max(60, ...all);
  const TICKS = [1, 5, 15, 30, 60, 120, 240, 480, 960, 1440, 2160].filter((t) => t <= hi * 1.05);
  const lmax = Math.log(TICKS[TICKS.length - 1] < hi ? hi : TICKS[TICKS.length - 1]);
  const px = (m) => L + (Math.log(Math.max(lo, m)) / lmax) * (W - L - R);
  const laneTop = (i) => T + i * (LANE + GAP);
  /* Fixed vertical jitter per session, so dots don't sit on one line and
     don't jump around between renders. */
  const jit = (p, j) => { const h = Math.sin((p.day || 0) * 12.9898 + p.min * 78.233 + j * 3.1) * 43758.5453; return h - Math.floor(h); };
  const py = (i, p, j) => laneTop(i) + 8 + jit(p, j) * (LANE - 16);
  const tickLabel = (t) => (t < 60 ? t + 'm' : t / 60 + 'h');
  const pick = (e) => {
    const el = boxRef.current; if (!el) return null;
    const r = el.getBoundingClientRect(); const k = W / r.width;
    const x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k;
    let best = null, bd = (14 * k) ** 2;
    lanes.forEach((l, i) => l.points.forEach((p, j) => {
      const d = (px(p.min) - x) ** 2 + (py(i, p, j) - y) ** 2;
      if (d < bd) { bd = d; best = [i, j]; }
    }));
    return best;
  };
  const tp = tip ? lanes[tip[0]].points[tip[1]] : null;
  const place = (p) => (p ? [p.town, p.prov].filter(Boolean).join(', ') : '');
  return (
    <Plate tone="raised" pad={24} style={{ gap: 16, borderRadius: RR }}>
      {head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0} right={headRight} rule={false}>{head}</Band>}
      <div ref={boxRef} style={{ position: 'relative' }}
        onMouseMove={canHover ? (e) => setTip(pick(e)) : undefined}
        onMouseLeave={canHover ? () => setTip(null) : undefined}
        onClick={!canHover ? (e) => setTip(pick(e)) : undefined}>
        <svg viewBox={'0 0 ' + W + ' ' + H} style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: W + ' / ' + H }}>
          {TICKS.map((t) => (
            <g key={t}>
              <line x1={px(t)} y1={T - 6} x2={px(t)} y2={H - B} stroke={B_GRID} strokeWidth="1" />
              <text x={px(t)} y={H - B + 20} textAnchor="middle" fill={B_INK_2} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{tickLabel(t)}</text>
            </g>
          ))}
          {lanes.map((l, i) => {
            const top = laneTop(i), c = LANE_COLOR[l.key] || B_INK;
            return (
              <g key={l.key}>
                <text x={L} y={top - 9} fill={c} style={{ fontFamily: HEAD, fontWeight: 600, letterSpacing: '-.02em', fontSize: 15 }}>{l.label}</text>
                <line x1={L} y1={top + LANE} x2={W - R} y2={top + LANE} stroke={B_AXIS} strokeWidth="1" />
                {l.points.map((p, j) => (
                  <circle key={j} cx={px(p.min)} cy={py(i, p, j)} r={3.4} fill={c} fillOpacity={tp ? (tp === p ? 1 : 0.35) : 0.75} />
                ))}
                {l.mean !== null && <line x1={px(l.mean)} y1={top - 2} x2={px(l.mean)} y2={top + LANE} stroke={B_INK} strokeOpacity=".7" strokeWidth="1.5" strokeDasharray="3 3" />}
                {l.median !== null && <line x1={px(l.median)} y1={top - 2} x2={px(l.median)} y2={top + LANE} stroke={B_INK} strokeWidth="2.5" />}
              </g>
            );
          })}
          {tp && <circle cx={px(tp.min)} cy={py(tip[0], tp, tip[1])} r={7} fill="none" stroke={B_INK} strokeWidth="1.5" />}
        </svg>
        {tp && (() => {
          const x = (px(tp.min) / W) * 100, y = (py(tip[0], tp, tip[1]) / H) * 100;
          const left = x < 25 ? '0' : x > 75 ? '-100%' : '-50%';
          const below = y < 45;
          return (
            <div style={{ position: 'absolute', left: x + '%', top: y + '%', transform: 'translate(' + left + ',' + (below ? '14px' : 'calc(-100% - 14px)') + ')', pointerEvents: 'none', zIndex: 3, minWidth: narrow ? 0 : 200, maxWidth: narrow ? 240 : 290, padding: '12px 14px', display: 'grid', gap: 6, background: '#FFFFFF', border: '1px solid rgba(28,36,44,.14)', borderRadius: RR, boxShadow: '0 10px 28px rgba(28,36,44,.18)' }}>
              {tp.day && <span style={{ ...NOTE_DIM, color: B_BRONZE_D }}>Day {tp.day} · {tp.date}</span>}
              {place(tp) && <span style={{ fontFamily: HEAD, fontWeight: 600, letterSpacing: '-.03em', fontSize: 16, lineHeight: 1.25, color: B_INK }}>{place(tp)}</span>}
              <span style={{ ...NOTE, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                <span style={{ color: LANE_COLOR[lanes[tip[0]].key] }}>{fmtMin(tp.min)}</span>
                {tp.kwh !== null ? ' · +' + tp.kwh + ' kWh' : ''}
                {tp.soc0 !== null && tp.soc1 !== null ? ' · ' + tp.soc0 + '→' + tp.soc1 + '%' : ''}
              </span>
            </div>
          );
        })()}
      </div>
      {/* One card per lane: the typical session as the big figure, the rest
          as readable sentences rather than small caps. */}
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'repeat(' + lanes.length + ', minmax(0,1fr))', gap: narrow ? 14 : 18 }}>
        {lanes.map((l) => (
          <div key={l.key} style={{ display: 'grid', gap: 10, alignContent: 'start', paddingTop: 16, borderTop: '3px solid ' + (LANE_COLOR[l.key] || B_INK) }}>
            <span style={{ fontFamily: HEAD, fontWeight: 600, letterSpacing: '-.02em', fontSize: 17, color: B_INK }}>{l.label}</span>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 28, lineHeight: 1, letterSpacing: '-.03em', color: LANE_COLOR[l.key] || B_INK, fontVariantNumeric: 'tabular-nums' }}>{fmtMin(l.median)}</span>
              <span style={NOTE_DIM}>typical session</span>
            </span>
            {/* The figure in the lane's colour, the place in a lighter tone, so
                the time reads first. */}
            <span style={NOTE}><span style={{ color: LANE_COLOR[l.key] || B_INK }}>Average {fmtMin(l.mean)}</span> <span style={{ color: B_INK_4 }}>across {l.n} session{l.n === 1 ? '' : 's'}</span></span>
            <span style={NOTE}><span style={{ color: LANE_COLOR[l.key] || B_INK }}>Shortest {fmtMin(l.shortest && l.shortest.min)}</span>{place(l.shortest) && <span style={{ display: 'block', color: B_INK_4 }}>{place(l.shortest)}</span>}</span>
            <span style={NOTE}><span style={{ color: LANE_COLOR[l.key] || B_INK }}>Longest {fmtMin(l.longest && l.longest.min)}</span>{place(l.longest) && <span style={{ display: 'block', color: B_INK_4 }}>{place(l.longest)}</span>}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', columnGap: 22, rowGap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ ...NOTE, display: 'inline-flex', alignItems: 'center', gap: 10 }}><span style={{ width: 3, height: 16, background: B_INK, display: 'inline-block' }}></span>Typical</span>
        <span style={{ ...NOTE, display: 'inline-flex', alignItems: 'center', gap: 10 }}><span style={{ width: 0, height: 16, borderLeft: '2px dashed rgba(28,36,44,.6)', display: 'inline-block' }}></span>Average</span>
        <span style={NOTE_DIM}>{canHover ? 'Hover a dot for that session' : 'Tap a dot for that session'} · time on a log scale · overnight means {fmtMin((data && data.nightMin) || 240)} or more off the Tesla network</span>
      </div>
    </Plate>
  );
}

/* Peak power against state of charge, pooled across sessions. A single session
   summary is one reading, so this only becomes a curve over weeks — the sample
   count per bucket is shown rather than implied. */
function ChargeCurve({ data, head }) {
  const Band = window.BandHead;
  const pts = (data && data.points) || [];
  const W = 520, H = 230, L = 46, R = 12, T = 18, B = 40;
  if (pts.length < 2) {
    return (
      <Plate tone="raised" pad={24} style={{ gap: 16, borderRadius: RR }}>
        {head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0} rule={false}>{head}</Band>}
        <div style={{ fontFamily: HEAD, fontWeight: 600, padding: 34, textAlign: 'center', fontSize: 14, letterSpacing: '-.01em', color: B_INK_4 }}>Curve fills in as sessions accumulate — {pts.length} of the 2 points needed</div>
      </Plate>
    );
  }
  const maxKw = Math.max(...pts.map(p => p.kw));
  const ys = niceScale(0, maxKw, 4);
  const px = (soc) => L + (soc / 100) * (W - L - R);
  const py = (kw) => H - B - ((kw - ys.lo) / (ys.hi - ys.lo)) * (H - T - B);
  const line = pts.map(p => px(p.soc).toFixed(1) + ',' + py(p.kw).toFixed(1)).join(' ');
  return (
    <Plate tone="raised" pad={24} style={{ gap: 16, borderRadius: RR }}>
      {head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0} rule={false}>{head}</Band>}
      <div style={{ overflow: 'hidden' }}>
      <svg viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: W + ' / ' + H }}>
        {ys.ticks.map((v, i) => (
          <g key={i}>
            <line x1={L} y1={py(v)} x2={W - R} y2={py(v)} stroke={B_GRID} strokeWidth="1" />
            <text x={L - 10} y={py(v) + 4} textAnchor="end" fill={B_AXIS_TEXT} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1px' }}>{v}</text>
          </g>
        ))}
        {[0, 25, 50, 75, 100].map((v) => (
          <text key={v} x={px(v)} y={H - B + 20} textAnchor="middle" fill={B_AXIS_TEXT} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1px' }}>{v}%</text>
        ))}
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={B_AXIS} strokeWidth="1" />
        <polyline points={line} fill="none" stroke={B_CYAN_LINE} strokeWidth="2.5" />
        {pts.map((p, i) => (
          <circle key={i} cx={px(p.soc)} cy={py(p.kw)} r={4.5} fill={B_CYAN_LINE}>
            <title>{p.soc}% · {p.kw} kW · {p.n} session{p.n === 1 ? '' : 's'}</title>
          </circle>
        ))}
      </svg>
      </div>
    </Plate>
  );
}

function NerdStat({ label, value, unit, sub }) {
  /* Drawn as a theme number counter (Counter in Panels.jsx). */
  return <window.Counter tone="light" value={String(value)} unit={unit} label={label} sub={sub} />;
}

/* Firmware is the one thing Tessie reports only as "now" — the job records a
   line each time it changes, so this list starts empty and grows. */
function FirmwareLog({ versions, head }) {
  const Band = window.BandHead;
  const list = (versions || []).slice().reverse();
  if (!list.length) {
    return <Plate tone="raised" pad={22} style={{ gap: 16, borderRadius: RR }}>{head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0}>{head}</Band>}<span style={{ fontFamily: HEAD, fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', color: B_INK_4 }}>Recording from today — no changes seen yet</span></Plate>;
  }
  return (
    <Plate tone="raised" pad={22} style={{ gap: 0, alignContent: 'start', borderRadius: RR }}>
      {head && <div style={{ marginBottom: 8 }}><Band color={B_BRONZE_D} weight={700} pad={0} inset={0}>{head}</Band></div>}
      {list.map((v, i) => (
        <div key={v.version + i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, padding: '14px 0', borderBottom: '1px solid ' + B_HAIR }}>
          <span style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums', color: i === 0 ? B_INK : B_INK_2 }}>{v.version}</span>
          <span style={{ fontFamily: HEAD, fontWeight: 600, fontSize: 13, letterSpacing: '-.01em', color: B_INK_3 }}>{i === 0 ? 'Current · from ' : 'From '}{v.since}</span>
        </div>
      ))}
    </Plate>
  );
}

/* Cost tables. Money is right-aligned in mono so the columns line up; a
   session with no recorded cost shows a dash, never $0. */
const money = (n, cents = true) => n === null || n === undefined ? '—'
  : '$' + Number(n).toLocaleString('en-CA', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const monthName = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-CA', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const dayName = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
};

function CostTable({ head, headRight, cols, rows, empty }) {
  const Band = window.BandHead;
  const cell = (c, i) => ({ padding: '13px 0', paddingLeft: i ? 18 : 0, textAlign: c.num ? 'right' : 'left', whiteSpace: c.wrap ? 'normal' : 'nowrap' });
  return (
    <Plate tone="raised" pad={22} style={{ gap: 12, alignContent: 'start', borderRadius: RR, minWidth: 0 }}>
      {head && <Band color={B_BRONZE_D} weight={700} pad={0} inset={0} size={16} right={headRight}>{head}</Band>}
      {rows.length ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15, color: B_INK }}>
            <thead><tr>{cols.map((c, i) => (
              <th key={c.label} style={{ ...cell(c, i), paddingTop: 0, fontFamily: HEAD, fontWeight: 600, fontSize: 13, letterSpacing: '-.01em', color: B_INK_3, borderBottom: '1px solid ' + B_HAIR }}>{c.label}</th>
            ))}</tr></thead>
            <tbody>{rows.map((r, ri) => (
              <tr key={ri}>{cols.map((c, i) => (
                <td key={c.label} style={{ ...cell(c, i), borderBottom: ri === rows.length - 1 ? 'none' : '1px solid ' + B_HAIR, fontFamily: c.num ? 'var(--font-mono)' : HEAD, fontWeight: c.num ? 400 : 600, letterSpacing: c.num ? 0 : '-.01em', fontVariantNumeric: 'tabular-nums', color: c.dim ? B_INK_2 : B_INK }}>{c.get(r)}</td>
              ))}</tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <span style={{ fontFamily: HEAD, fontWeight: 600, fontSize: 14, lineHeight: 1.6, letterSpacing: '-.01em', color: B_INK_4 }}>{empty}</span>
      )}
    </Plate>
  );
}

function ChargingByMonth({ data, head, headRight }) {
  const rows = (data.byMonth || []).slice().reverse();
  return <CostTable head={head} headRight={headRight} rows={rows} empty="No charges logged yet" cols={[
    { label: 'Month', get: (r) => monthName(r.month) },
    { label: 'Sessions', num: true, get: (r) => r.sessions.toLocaleString() },
    { label: 'kWh added', num: true, get: (r) => r.kwh.toLocaleString() },
    { label: 'Spent', num: true, get: (r) => money(r.cost) },
  ]} />;
}

function RecentCharges({ data, head, headRight }) {
  return <CostTable head={head} headRight={headRight} rows={data.recent || []} empty="No charges logged yet" cols={[
    { label: 'Date', get: (r) => dayName(r.date) },
    { label: 'Where', wrap: true, dim: true, get: (r) => [r.town, r.prov].filter(Boolean).join(', ') || '—' },
    { label: 'Network', dim: true, get: (r) => r.network },
    { label: 'kWh', num: true, get: (r) => r.kwh === null ? '—' : r.kwh.toLocaleString() },
    { label: 'Cost', num: true, get: (r) => r.cost === null ? '—' : (r.currency === 'USD' ? 'US' : '') + money(r.cost) },
  ]} />;
}

/* Costs entered by hand in costs.json: maintenance, repairs, tires and the like. */
function OtherCosts({ entries, head, headRight }) {
  const rows = (entries || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return <CostTable head={head} headRight={headRight} rows={rows} empty="Nothing logged yet. Maintenance, repairs and tires appear here as they happen." cols={[
    { label: 'Date', get: (r) => r.date ? dayName(r.date) : '—' },
    { label: 'Category', dim: true, get: (r) => r.category || 'Other' },
    { label: 'What', wrap: true, get: (r) => r.item + (r.note ? ' · ' + r.note : '') },
    { label: 'Odometer', num: true, dim: true, get: (r) => r.km ? r.km.toLocaleString() + ' km' : '—' },
    { label: 'Cost', num: true, get: (r) => money(r.amount) },
  ]} />;
}

Object.assign(window, { EfficiencyScatter, ChargeTimes, ChargeCurve, NerdStat, FirmwareLog, ChargingByMonth, RecentCharges, OtherCosts, rtamMoney: money });
