const { Badge, Wordmark, Eyebrow, StatReadout, ProgressRule, Chip } = window.RoadToAMillionDesignSystem_6606d4;
const { DayMap, DayList, EfficiencyScatter, ChargeTimes, ChargeCurve, NerdStat, FirmwareLog, RouteMap, BandHead, BandButton, bandNote, Dropdowns, Dropdown, CountUp, DayStrip, ChargingByMonth, RecentCharges, OtherCosts, rtamMoney } = window;
const { useState, useEffect } = React;
const FALLBACK = window.RTAM_DATA;
const A = '../../assets/';
/* Published bundles swap these for blob URLs; unbundled the relative path stands. */
const asset = (id, file) => (window.__resources && window.__resources[id]) || (A + file);

/* Where the live snapshot comes from. First hit wins: a file sitting next to
   this page when deployed, otherwise the copy the GitHub Action commits. The
   raw URL only resolves while the repo is public. */
const RAW = 'https://raw.githubusercontent.com/dandpadmin/road-to-a-million/main/';
const FEEDS = ['./odometer.json', RAW + 'odometer.json'];
/* Every day's track for the route map, and the outline it is drawn on. The
   basemap never changes, so it is fetched once; the tracks refresh with the feed. */
const ROUTE_FEEDS = ['./routemap.json', RAW + 'routemap.json'];
const BASE_FEEDS = ['./basemap.json', RAW + 'basemap.json'];
/* Costs entered by hand (maintenance, repairs, tires). Edited in the repo, not by the job. */
const COST_FEEDS = ['./costs.json', RAW + 'costs.json'];
/* Trial switch for the Daily Log band: ?bg=b in the page address shows copper
   at the top fading to navy; anything else shows navy fading to copper. */
const BG_B = (() => { try { return new URLSearchParams(window.location.search).get('bg') === 'b'; } catch (e) { return false; } })();

async function firstJson(urls) {
  for (const url of urls) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) return await r.json();
    } catch (e) { /* try the next source */ }
  }
  return null;
}

function App() {
  /* Starts on the static figures in data.js so the page never renders empty,
     then swaps to the real snapshot the moment it arrives. */
  const [D, setD] = useState(FALLBACK);
  const [route, setRoute] = useState(null);
  const [base, setBase] = useState(null);
  const [costs, setCosts] = useState(null);
  useEffect(() => {
    let live = true;
    firstJson(BASE_FEEDS).then((b) => { if (live && b) setBase(b); });
    const tick = () => {
      firstJson(FEEDS).then((d) => { if (live && d) setD(d); });
      firstJson(ROUTE_FEEDS).then((r) => { if (live && r) setRoute(r); });
      firstJson(COST_FEEDS).then((c) => { if (live && c) setCosts(c); });
    };
    tick();
    const id = setInterval(tick, 15 * 60 * 1000);
    return () => { live = false; clearInterval(id); };
  }, []);

  const [range, setRange] = useState('8 days');
  /* Which day the map is showing. null = follow the feed's newest plotted day,
     so the page keeps advancing on its own until the reader picks a row. */
  const [selected, setSelected] = useState(null);
  const maps = D.dayMaps || [];
  const shownMap = (selected && maps.find(m => m.key === selected)) || D.dayMap;
  const shownKey = shownMap ? shownMap.key : null;
  const barDays = range === '8 days' ? (D.days || []).slice(-8) : (D.days || []);
  const N = D.nerd || null;
  /* Charging comes from the job (lifetime, a day behind); other costs from costs.json. */
  const C = D.charging || null;
  const other = (costs && costs.entries) || [];
  const otherTotal = other.reduce((t, e) => t + (Number(e.amount) || 0), 0);
  const allTotal = C ? C.cost + otherTotal : otherTotal;
  const perKmAll = C && C.km > 0 ? allTotal / C.km : 0;
  const pct = (D.odometer / D.goal) * 100;
  const stamp = D.updatedAt ? new Date(D.updatedAt).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Winnipeg' }) : null;
  const remaining = D.goal - D.odometer;
  const daysLeft = D.avgPerDay > 0 ? Math.round(remaining / D.avgPerDay) : null;

  return (
    <div style={{ minHeight: '100vh', overflowX: 'clip' }}>
      <div className="rtam-topbar" style={{ position: 'sticky', top: 0, zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, padding: '0 40px', minHeight: 56, background: 'rgba(28,36,44,.86)', backdropFilter: 'blur(14px)', borderBottom: '1px solid rgba(246,240,227,.14)' }}>
        {/* "every 2H" mirrors the cron in .github/workflows/snapshot.yml; change both together. */}
        <span className="rtam-topbar-status" style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 13, textAlign: 'center', letterSpacing: '-.01em', color: D.liveKm ? '#E8B33A' : '#00B4D9' }}>● {D.liveKm ? 'Km every 2H · map delayed ' + (D.locationEmbargoHours ?? 24) + 'H' : 'Delayed ' + (D.embargoHours ?? 24) + 'H'} · through Day {D.day}{stamp ? ' · updated ' + stamp : ''}</span>
      </div>

      <div className="rtam-page" style={{ maxWidth: 1180, margin: '0 auto', padding: '56px 40px 90px', display: 'grid', gap: 48 }}>

        {/* The hero sits on the photograph rather than beside it. Midnight is laid
           over the top, heaviest where the type is and thinning toward the ground
           so the car reads at the bottom edge. */}
        <div className="rtam-hero-band">
          <img src={asset('heroPhoto', 'hero-road.jpg')} alt="The car parked above a river valley" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 100%' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #1C242C 0%, rgba(28,36,44,.95) 32%, rgba(28,36,44,.74) 54%, rgba(28,36,44,.26) 74%, rgba(28,36,44,.06) 90%, rgba(28,36,44,.03) 100%)' }}></div>
          <div className="rtam-hero-band-in" style={{ position: 'relative', display: 'grid', gap: 48 }}>

        <div style={{ display: 'grid', gap: 26 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 32, flexWrap: 'wrap' }}>
            <div style={{ display: 'grid', gap: 14 }}>
              <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 20, lineHeight: 1.1, letterSpacing: '-.03em', color: '#00B4D9' }}>Day {D.day} · {D.province}</span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 86, lineHeight: .95, letterSpacing: '-.04em', color: '#F6F0E3', fontVariantNumeric: 'tabular-nums' }}>{D.odometer.toLocaleString()}</span>
                <span style={{ fontSize: 22, fontWeight: 500, letterSpacing: '.2em', textTransform: 'uppercase', color: '#A47D51' }}>km</span>
              </div>
              <div style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 16, letterSpacing: '-.01em', color: 'rgba(246,240,227,.55)' }}>{D.route}</div>
            </div>
            <div className="rtam-hero-right" style={{ display: 'grid', gap: 10, justifyItems: 'end', textAlign: 'right' }}>
              <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 16, lineHeight: 1.1, letterSpacing: '-.03em', color: '#A47D51' }}>Remaining</span>
              <div style={{ fontSize: 34, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: '#F6F0E3' }}>{remaining.toLocaleString()} <span style={{ fontSize: 14, letterSpacing: '.18em', color: '#A47D51' }}>KM</span></div>
              <div style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', color: 'rgba(246,240,227,.5)' }}>{daysLeft === null ? 'Pace not established yet' : '≈ ' + daysLeft.toLocaleString() + ' days at current pace'}</div>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            <ProgressRule percent={pct} height={5} />
            <div style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, display: 'flex', justifyContent: 'space-between', fontSize: 14, letterSpacing: '-.01em', color: 'rgba(246,240,227,.5)' }}>
              <span>{pct.toFixed(1)}% complete</span><span style={{ color: '#A47D51' }}>1,000,000 km goal</span>
            </div>
          </div>
        </div>

        {/* Lifetime charge count, as a theme number counter: the figure counts
           up, its title sits under it, and the network split follows. */}
        <div className="rtam-charge" style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
          <span className="rtam-charge-n" style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 'clamp(44px, 5vw, 60px)', lineHeight: 1, letterSpacing: '-.04em', color: '#F6F0E3', fontVariantNumeric: 'tabular-nums' }}><CountUp text={D.chargeLifetime.toLocaleString()} /></span>
          <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 'clamp(19px, 1.7vw, 23px)', lineHeight: 1.15, letterSpacing: '-.03em', color: '#F6F0E3' }}>Charge sessions so far</span>
          <div className="rtam-charge-split" style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 14, letterSpacing: '-.01em', color: 'rgba(246,240,227,.8)' }}>
            <span><span style={{ color: '#00B4D9' }}>{D.chargeLifetimeSupercharger.toLocaleString()}</span> Tesla Supercharger</span>
            <span style={{ color: 'rgba(246,240,227,.4)' }}>·</span>
            <span><span style={{ color: '#A47D51' }}>{D.chargeLifetimeOther.toLocaleString()}</span> other networks</span>
          </div>
        </div>

          </div>
        </div>

        <div className="rtam-counters rtam-under-hero">
          <Metric label="Latest Day" value={D.today.toLocaleString()} unit="km" sub={<React.Fragment>Highest km day so far <span style={{ fontWeight: 700, color: '#F6F0E3' }}>{D.best.toLocaleString()} km</span> — Day {D.bestDay ?? D.day}</React.Fragment>} />
          <Metric label="Daily Average" value={D.avgPerDay.toLocaleString()} unit="km" sub={'Across ' + D.day + ' days'} />
          <SplitMetric label="On the latest day" a={{ value: D.chargeSupercharger, label: 'Supercharger sessions' }} b={{ value: D.chargeOther, label: 'Other network sessions' }} />
        </div>

        {/* Daily route on a full-bleed gradient band, down to Distance Per Day.
            Two versions to compare: ?bg=a navy at the top to copper at the
            bottom (default), ?bg=b copper at the top to navy at the bottom.
            Text on the copper end turns navy. */}
        <div style={{ display: 'grid', gap: 18, marginInline: 'calc(50% - 50vw)', paddingInline: 'calc(50vw - 50%)', paddingBlock: 28, background: BG_B ? 'linear-gradient(180deg, #A47D51 0%, #1C242C 100%)' : 'linear-gradient(180deg, #1C242C 0%, #A47D51 100%)' }}>
          {/* Heading, route line and cards sit tight together; the map keeps its gap. */}
          <div style={{ display: 'grid', gap: 2 }}>
          <window.BandHead pad={0} inset={0} rule={false} color={BG_B ? '#1C242C' : undefined} weight={BG_B ? 700 : 600} right={/* The note and the button share one fixed-height slot, so swapping
              them doesn't shift the page. */
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', minHeight: 40 }}>{selected
            ? <BandButton tone={BG_B ? 'light' : undefined} onClick={() => setSelected(null)}>Back to latest day</BandButton>
            : <span style={{ ...bandNote, color: BG_B ? 'rgba(28,36,44,.75)' : bandNote.color }}>Showing the latest day</span>}</span>}>Daily Log</window.BandHead>
          <DayStrip tone={BG_B ? 'copper' : undefined} rows={D.log || []} activeKey={shownKey} onSelect={setSelected} />
          </div>
          <DayMap map={shownMap} titleTone="cream" tone={BG_B ? undefined : 'light'} />
        </div>

        {/* Colour change, not a box: Distance Per Day on a full-bleed bone band. */}
        <div className="rtam-boneband" style={{ marginInline: 'calc(50% - 50vw)', paddingInline: 'calc(50vw - 50%)', paddingBlock: 22, background: '#F6F0E3' }}>
          <DistanceBars tone="light" days={barDays} activeKey={shownKey} onSelect={setSelected} head="Distance Per Day" headRight={
            <React.Fragment>
              {['8 days', '30 days'].map(r => <BandButton tone="light" key={r} active={range === r} onClick={() => setRange(r)}>{r}</BandButton>)}
              <BandButton tone="light" href="archive.html">Archive</BandButton>
            </React.Fragment>} />
        </div>

        {RouteMap && (
          <RouteMap data={route} base={base} head="Every Road So Far" headRight={<span style={bandNote}>Since Day 1 · a glow means driven more than once</span>} />
        )}

        {/* Everything below the big map sits in dropdowns, closed on arrival,
            so the page stays short and new sections can be added without
            making it longer to scroll. Same look and motion as the theme's
            accordions (Dropdown in Panels.jsx). */}
        {/* Colour change, not a box: The Full Record sits on solid bone from under
            the route map to the foot of the page, with dark type (rtam-bone rules
            in Panels.jsx; Nerd.jsx draws its charts dark-on-bone). */}
        <div className="rtam-recordband rtam-bone" style={{ display: 'grid', gap: 18, marginInline: 'calc(50% - 50vw)', paddingInline: 'calc(50vw - 50%)', paddingTop: 48 }}>
          <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 28, lineHeight: 1.1, letterSpacing: '-.03em', color: '#1C242C', fontWeight: 700 }}>The Full Record</span>
          <Dropdowns>
            {N && (
              <Dropdown title="Lifetime Numbers" meta={(N.energy.whPerKm || 0).toLocaleString() + ' Wh/km · ' + (N.autopilot.pct || 0) + '% Autopilot'}>
                <div className="rtam-counters">
                  <NerdStat label="Lifetime Consumption" value={(N.energy.whPerKm || 0).toLocaleString()} unit="Wh/km" sub={(N.energy.rangeEst ? '≈ ' + N.energy.rangeEst.toLocaleString() + ' km of range at this rate' : (N.energy.kmPerKwh || 0) + ' km per kWh') + ' · median drive ' + (N.efficiency.median || 0) + ' Wh/km'} />
                  <NerdStat label="Energy Used" value={(N.energy.used || 0).toLocaleString()} unit="kWh" sub={'Best drive ' + (N.efficiency.best || 0) + ' Wh/km'} />
                  <NerdStat label="Energy Added" value={(N.energy.added || 0).toLocaleString()} unit="kWh" sub={N.energy.overhead !== null ? N.energy.overhead + '% lost to charging and conditioning' : 'Charging overhead pending'} />
                  <NerdStat label="Autopilot Share" value={(N.autopilot.pct || 0).toLocaleString()} unit="%" sub={(N.autopilot.km || 0).toLocaleString() + ' km of the total'} />
                  {N.battery && <NerdStat label="Battery Health" value={N.battery.healthPct !== null ? N.battery.healthPct.toLocaleString() : '—'} unit="%" sub={N.battery.rangeNow ? Math.round(N.battery.rangeNow).toLocaleString() + ' km at full charge' : 'Weekly reading'} />}
                </div>
              </Dropdown>
            )}

            {N && (
              <Dropdown title="Consumption Against Outside Temperature" meta="One dot per drive">
                <span style={{ ...bandNote, color: 'rgba(28,36,44,.64)' }}>Wh/km against °C · coloured by country</span>
                <EfficiencyScatter data={N.efficiency} />
              </Dropdown>
            )}

            {N && N.chargeTimes && (
              <Dropdown title="Time on the Charger" meta="One dot per session">
                <span style={{ ...bandNote, color: 'rgba(28,36,44,.64)' }}>Supercharger, other networks, overnight</span>
                <ChargeTimes data={N.chargeTimes} />
              </Dropdown>
            )}

            {N && (
              <Dropdown title="Charge Curve" meta="kW by state of charge">
                <ChargeCurve data={N.chargeCurve} />
                <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 14, lineHeight: 1.5, letterSpacing: '-.01em', color: 'rgba(28,36,44,.64)' }}>{N.chargeCurve.note}</span>
              </Dropdown>
            )}

            {N && (
              <Dropdown title="Firmware" meta={(N.firmware && N.firmware.length) ? 'Now on ' + N.firmware[N.firmware.length - 1].version : 'Logged as it changes'}>
                <FirmwareLog versions={N.firmware} />
                <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 14, lineHeight: 1.5, letterSpacing: '-.01em', color: 'rgba(28,36,44,.64)' }}>Logged when the car reports a new version</span>
              </Dropdown>
            )}

            {C && (
              <Dropdown title="What It Costs" meta={rtamMoney(allTotal, false) + ' ' + C.currency + ' · $' + perKmAll.toFixed(3) + ' per km'}>
                <span style={{ ...bandNote, color: 'rgba(28,36,44,.64)' }}>Every dollar, in {C.currency} · charging through {C.through}</span>
                <div className="rtam-counters">
                  <NerdStat label="Total Spent" value={rtamMoney(allTotal, false)} unit={C.currency} sub={'Charging plus ' + other.length + ' other cost' + (other.length === 1 ? '' : 's')} />
                  <NerdStat label="Cost Per KM" value={'$' + perKmAll.toFixed(3)} unit={C.currency} sub={'Across ' + C.km.toLocaleString() + ' km driven'} />
                  <NerdStat label="Charging" value={rtamMoney(C.cost, false)} unit={C.currency} sub={C.priced.toLocaleString() + ' paid sessions · $' + C.perKwh.toFixed(2) + ' per kWh'} />
                  <NerdStat label="Maintenance & Repairs" value={rtamMoney(otherTotal, false)} unit={C.currency} sub={other.length ? other.length + ' item' + (other.length === 1 ? '' : 's') + ' logged' : 'Nothing logged yet'} />
                </div>
                <div className="rtam-nerdgrid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.4fr)', gap: 32, alignItems: 'start' }}>
                  <ChargingByMonth data={C} head="Charging by Month" />
                  <RecentCharges data={C} head="Latest Charges" headRight={<span style={{ ...bandNote, color: 'rgba(28,36,44,.64)' }}>At least a day old</span>} />
                </div>
                <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 14, lineHeight: 1.6, letterSpacing: '-.01em', color: 'rgba(28,36,44,.64)' }}>{C.other.toLocaleString()} of {C.sessions.toLocaleString()} sessions were on other networks or at destinations, where the car reports no price. Paid ones are added by hand under maintenance, repairs and other costs.</span>
              </Dropdown>
            )}

            {C && (
              <Dropdown title="Maintenance, Repairs & Other Costs" meta={other.length ? rtamMoney(otherTotal, false) + ' · ' + other.length + ' logged' : 'Nothing logged yet'}>
                <OtherCosts entries={other} />
              </Dropdown>
            )}

            <Dropdown title="Agreement" meta="How the run ends">
              <p style={{ margin: 0, maxWidth: 720, fontSize: 13, lineHeight: 1.7, color: 'rgba(28,36,44,.78)' }}>The run ends at the earliest of: the odometer reaching 1,000,000 km; the battery failing past reasonable operation; or the vehicle being declared a total loss.</p>
              <span style={{ fontFamily: '"Montserrat", "Arial", sans-serif', fontWeight: 600, fontSize: 14, letterSpacing: '-.01em', color: 'rgba(28,36,44,.64)' }}>Started 2 Sep 2026 · 2026 Model 3</span>
            </Dropdown>
          </Dropdowns>
        </div>

      </div>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById('root')).render(<App />);

/* Embedded in an iframe, the parent page can't know how tall this is. Report
   height on every layout change so the host can size the frame. */
if (window.parent !== window) {
  const post = () => window.parent.postMessage(
    { type: 'rtam:height', height: document.documentElement.scrollHeight }, '*');
  new ResizeObserver(post).observe(document.documentElement);
  window.addEventListener('load', post);
  post();
}
