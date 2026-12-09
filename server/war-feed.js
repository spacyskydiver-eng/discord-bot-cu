// The war, for people who aren't online: the War Report (/war) and the Daily Front (/daily-front). Read from the game's
// public feed (docs/WAR_FEED.md) when WAR_FEED_URL is set; until then, sample data built from the real public map, so
// the pages can be seen and tested. Never node values, coordinates or scouting intel, live or sample.
const campaignMap = require('./campaign-map');

// read when needed, not at load: the address may be filled from site settings at start (server/game-conn.js)
const liveBase = () => process.env.WAR_FEED_URL ? process.env.WAR_FEED_URL.replace(/\/$/, '') : null;
const cache = {}, inflight = {}, failed = {};
// One fetch per path at a time (everyone waiting shares it), a minute's cache, and a failure remembered for 15 seconds
// so a slow or down game isn't called again for every visitor (S82).
async function live(path) {
  const hit = cache[path];
  if (hit && Date.now() - hit.at < 60 * 1000) return hit.body;
  const bad = failed[path];
  if (bad && Date.now() - bad.at < 15 * 1000) throw bad.error;
  if (inflight[path]) return inflight[path];
  inflight[path] = (async () => {
    try {
      const r = await fetch(liveBase() + path, { headers: { 'X-Greatwar-Secret': process.env.WAR_FEED_SECRET || '' }, signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error('war feed ' + r.status);
      const body = await r.json();
      if (body && typeof body.now === 'number') require('./hold').noteGameClock(body.now); // the game's clock, for things it dates
      cache[path] = { at: Date.now(), body };
      delete failed[path];
      return body;
    } catch (e) { failed[path] = { at: Date.now(), error: e }; throw e; }
    finally { delete inflight[path]; }
  })();
  return inflight[path];
}

// ---------------------------------------------------------------- sample data
// A believable day 4 built from the real map: a few captures along real borders between nations put at war here.
// Seeded, so it reads the same every time.
const DAY = 86400 * 1000, H = 3600 * 1000;
async function sample() {
  const m = JSON.parse(await campaignMap.loadPublic());
  const owner = Object.fromEntries(m.territories.map(t => [t.id, t.owner]));
  const name = Object.fromEntries(m.territories.map(t => [t.id, t.name]));
  // the sample's clock: any date will do (the sample paper shows only its day numbers; the real dates are still to be announced)
  const start = Date.UTC(2026, 11, 17), now = start + 3 * DAY + 15 * H, win = d => start + (d - 1) * DAY + 19 * H;
  const wars = [['de', 'fr'], ['de', 'ru'], ['ah', 'ru'], ['gb', 'ot']];
  const links = [...(m.connections || []), ...(m.borders || [])];
  const events = [], battles = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [win3, day] of [[win(3), 3], [win(5), 5]]) {
    for (const [a, b] of wars) {
      const front = links.filter(c => (owner[c.a] === a && owner[c.b] === b) || (owner[c.a] === b && owner[c.b] === a));
      if (!front.length) continue;
      const c = front[Math.floor(rnd() * front.length)], att = rnd() < 0.6 ? a : b, node = owner[c.a] === att ? c.b : c.a, def = owner[node];
      if (!def || def === att || /capital/.test(node)) continue;
      const took = rnd() < 0.55 && !(m.capitals || []).some(x => x.territory === node);
      if (took && day < 5) { owner[node] = att; events.push({ at: win3 + (1 + rnd() * 1.8) * H, kind: 'capture', node, from: def, to: att }); }
      battles.push({ window: day, node, attacker: att, defender: def, deaths: 8 + Math.floor(rnd() * 40), result: took && day < 5 ? 'captured' : 'held' });
    }
  }
  events.push({ at: start + 2 * DAY + 10 * H, kind: 'alliance', a: 'de', b: 'ah' }, { at: start + 1 * DAY + 20 * H, kind: 'war_declared', a: 'de', b: 'fr' },
    { at: win(3), kind: 'war_begun', a: 'de', b: 'fr' }, { at: win(3), kind: 'war_begun', a: 'de', b: 'ru' }, { at: win(3), kind: 'war_begun', a: 'ah', b: 'ru' },
    { at: start + 3 * DAY + 14 * H, kind: 'war_declared', a: 'gb', b: 'ot' });
  events.sort((x, y) => y.at - x.at);
  const count = id => m.territories.filter(t => owner[t.id] === id).length;
  const gained = id => events.filter(e => e.kind === 'capture' && e.to === id && e.at > now - DAY).length;
  const lost = id => events.filter(e => e.kind === 'capture' && e.from === id && e.at > now - DAY).length;
  const report = {
    ok: true, sample: true, now, day: 4, nextWindow: win(5), windowOpen: false,
    nations: m.nations.filter(n => n.id !== 'none').map(n => ({ id: n.id, nodes: count(n.id), captured24h: gained(n.id), lost24h: lost(n.id), capitalHeld: true, wiped: false })),
    owners: owner,
    relations: [{ a: 'de', b: 'fr', state: 'war', since: win(3) }, { a: 'de', b: 'ru', state: 'war', since: win(3) }, { a: 'ah', b: 'ru', state: 'war', since: win(3) },
      { a: 'de', b: 'ah', state: 'ally', since: start + 2 * DAY + 10 * H }, { a: 'gb', b: 'fr', state: 'ally', since: start + 1 * DAY }, { a: 'gb', b: 'ot', state: 'war_pending', from: win(5) }],
    events, battles: battles.filter(b => b.window < 5).sort((x, y) => y.deaths - x.deaths).slice(0, 10),
  };
  const nat = id => (m.nations.find(n => n.id === id) || {}).name || id;
  const caps = events.filter(e => e.kind === 'capture');
  const front = { ok: true, sample: true, editions: [
    { day: 4, date: '2026-12-20', headline: caps[0] ? `${nat(caps[0].to)} takes ${name[caps[0].node]}` : 'The guns open',
      articles: [
        ...caps.slice(0, 3).map(e => ({ kind: 'auto', title: `${name[e.node]} falls to ${nat(e.to)}`, body: `After a hard fight in the war window, ${nat(e.to)} took ${name[e.node]} from ${nat(e.from)}. The front moves.` })),
        { kind: 'auto', title: 'Britain marks the Ottoman Empire as an enemy', body: 'The war begins at the next window, at least a day from now. Constantinople has until then to dig in.' },
        { kind: 'press', nation: 'fr', author: 'The Minister of War', title: 'Not one step back', body: 'Every Frenchman to the Marne. Fortify jobs pay double tonight.' },
        { kind: 'dispatch', nation: 'gb', author: 'Tommy_1914', rank: 'Cpl.', title: 'What the wire saw', body: 'From up here the line is a grey thread. Last night it moved forty yards, and it cost what it always costs.' },
      ] },
    { day: 3, date: '2026-12-19', headline: 'The first war window opens',
      articles: [{ kind: 'auto', title: 'Europe at war', body: 'Germany is at war with France and Russia, and Austria-Hungary with Russia. Guns are out for the first time.' },
        { kind: 'auto', title: 'An alliance in the centre', body: 'Germany and Austria-Hungary have marked each other as allies.' }] },
  ] };
  return { report, front };
}

// ---------------------------------------------------------------- the game's ids
// The game names nations by its own ids ('germany', 'austria_hungary', ...; Windows, W08), the site by two letters
// ('de', 'ah'). Live answers are turned into the site's ids here, once, so every page reads one kind. Region ids are the
// map's node ids on both sides and pass through as they are.
const GAME_IDS = {};
for (const n of require('./nations').NATIONS) { GAME_IDS[n.flag] = n.id; GAME_IDS[n.id] = n.id; }
Object.assign(GAME_IDS, { britain: 'gb', british: 'gb', austria: 'ah', ottoman: 'ot', none: 'none' });
const nid = v => (typeof v === 'string' && GAME_IDS[v.toLowerCase()]) || v;
function siteIds(r) {
  if (!r || typeof r !== 'object') return r;
  const out = { ...r };
  if (Array.isArray(r.nations)) out.nations = r.nations.map(n => ({ ...n, id: nid(n.id) }));
  if (r.owners && typeof r.owners === 'object') out.owners = Object.fromEntries(Object.entries(r.owners).map(([k, v]) => [k, nid(v)]));
  if (Array.isArray(r.relations)) out.relations = r.relations.map(x => ({ ...x, a: nid(x.a), b: nid(x.b) }));
  const each = x => { const y = { ...x }; for (const k of ['a', 'b', 'from', 'to', 'attacker', 'defender', 'nation']) if (k in y) y[k] = nid(y[k]); return y; };
  if (Array.isArray(r.events)) out.events = r.events.map(each);
  if (Array.isArray(r.battles)) out.battles = r.battles.map(each);
  // S49: the after-action reports (W11 #4): their nations, top soldiers and battles in the site's ids too.
  if (Array.isArray(r.reports)) out.reports = r.reports.map(x => ({ ...x, nations: (x.nations || []).map(n => ({ ...n, id: nid(n.id) })),
    top: (x.top || []).map(each), battles: (x.battles || []).map(each) }));
  if (Array.isArray(r.editions)) out.editions = r.editions.map(e => ({ ...e, articles: (e.articles || []).map(each) }));
  return out;
}

async function report() { return liveBase() ? siteIds(await live('/api/public/report')) : (await sample()).report; }
// S77: the region borders the game traced from the world ({ version, levels, lines: [{ a, b, pts: { level: [[x, z]] } }] },
// block coordinates; region ids as they are). Null until the feed is live: the war map then uses its placeholder.
async function borders() { return liveBase() ? live('/api/public/borders') : null; }
async function front() { return liveBase() ? siteIds(await live('/api/public/front?days=7')) : (await sample()).front; }
module.exports = { report, front, borders, isLive: () => !!liveBase(), siteIds };
