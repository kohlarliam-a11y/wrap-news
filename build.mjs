// Daily Wrap (web edition): builds a free daily news page for stretch film.
// No API key, no Claude, no cost. Picks stories by keywords and links to the originals.
// Run with: node build.mjs            (live, fetches the news)
//           node build.mjs --fixtures fixtures   (offline test from saved feed files)

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "docs");
const dataDir = join(out, "data");
const archiveDir = join(out, "archive");
for (const d of [out, dataDir, archiveDir]) mkdirSync(d, { recursive: true });

const config = JSON.parse(readFileSync(join(root, "config.json"), "utf8"));
const fixtureArg = process.argv.indexOf("--fixtures");
const fixtures = fixtureArg > 0 ? join(root, process.argv[fixtureArg + 1]) : null;
const now = new Date();
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

// ---------- Sections and keywords (same as the iPhone app's free picking) ----------

const SECTIONS = [
  ["industry", "Stretch & Shrink Film"],
  ["world", "World & Trade"],
  ["resin", "Resin & Raw Materials"],
  ["regulation", "Regulation & Policy"],
  ["sustainability", "Recycling & Sustainability"],
  ["technology", "Machinery & Extrusion"],
  ["customers", "Brand Owners & Retail"],
  ["supplyChain", "Logistics & Shipping"],
];
const SHORT = { industry: "Film", world: "World", resin: "Resin", regulation: "Rules",
  sustainability: "Recycling", technology: "Machinery", customers: "Customers", supplyChain: "Logistics" };

const KEYWORDS = {
  industry: { "scientex": 5, "thong guan": 5, "bp plastics": 4, "stretch film": 6, "stretch wrap": 6, "pallet wrap": 6, "stretch hood": 5, "shrink hood": 5,
    "shrink film": 4, "load containment": 5, "pallet stability": 4, "load securing": 4,
    "trioplast": 4, "manuli": 4, "sigma stretch": 4, "inteplast": 4, "paragon films": 4,
    "polifilm": 4, "duo plast": 4, "mima": 2, "thrace": 3, "megaplast": 4, "berry": 2,
    "amcor": 2, "packaging film": 3, "flexible packaging": 1 },
  resin: { "polyethylene": 4, "lldpe": 5, "mlldpe": 5, "metallocene": 5, "ldpe": 3, "resin": 3,
    "polymer price": 4, "ethylene": 3, "naphtha": 3, "borealis": 3, "exxonmobil": 2, "dow ": 2,
    "sabic": 3, "lyondellbasell": 3, "ineos": 2, "petkim": 4, "sinopec": 3,
    "petronas chemicals": 4, "borouge": 4, "sipchem": 4, "braskem": 3, "reliance industries": 2, "petrochemical": 2, "crude": 1 },
  regulation: { "plastic packaging tax": 5, "ppwr": 5, "packaging regulation": 4, " epr": 3,
    "extended producer responsibility": 4, "recycled content": 3, "defra": 2, "directive": 1 },
  sustainability: { "film recycling": 5, "pe film": 3, "pcr": 3, "post-consumer": 3, "recycl": 2,
    "circular": 2, "downgaug": 4, "source reduction": 3, "carbon": 1 },
  technology: { "stretch wrapper": 5, "pallet wrapper": 5, "wrapping machine": 5, "lantech": 5,
    "robopac": 5, "pre-stretch": 5, "prestretch": 5, "cast film": 4, "blown film": 4,
    "extrusion": 3, "reifenh": 4, "windmöller": 4, "colines": 4, "film line": 3 },
  customers: { "fmcg": 3, "retailer": 2, "supermarket": 2, "brand owner": 3, "transit packaging": 4,
    "secondary packaging": 3, "tertiary packaging": 4 },
  supplyChain: { "load security": 6, "load securing": 6, "unsecured load": 5, "load shift": 5,
    "cargo damage": 5, "container collapse": 5, "lashing": 4, "pallet": 3, "teu": 3,
    "container shipping": 3, "freight rate": 3, "haulage": 2, "hgv": 2, "port congestion": 3,
    "logistics": 1, "freight": 1, "shipping": 1 },
  world: { "tariff": 4, "anti-dumping": 5, "sanction": 3, "trade deal": 4, "trade agreement": 4,
    "trade war": 4, "red sea": 4, "suez": 4, "hormuz": 4, "panama canal": 3, "embargo": 3,
    "opec": 3, "ceasefire": 2, " war ": 2, "geopolit": 2, "export ban": 3 },
};
const JUNK = ["market report", "market size", "cagr", "forecast 20", "market research",
  "industry analysis", "market share analysis"];

function score(item) {
  const title = " " + item.title.toLowerCase() + " ";
  const text = title + " " + item.snippet.toLowerCase() + " ";
  if (JUNK.some((j) => text.includes(j))) return null;
  let best = ["industry", 0], total = 0;
  for (const [section, words] of Object.entries(KEYWORDS)) {
    let points = 0;
    for (const [w, weight] of Object.entries(words)) {
      if (text.includes(w)) points += title.includes(w) ? weight * 2 : weight;
    }
    total += points;
    if (points > best[1]) best = [section, points];
  }
  return { score: Math.min(10, Math.floor(total / 2)), section: best[0] };
}

// ---------- Coming up: dates fixed in law or policy (checked December 2026) ----------

const COMING_UP = [
  ["2027-03-31", "Simpler Recycling: micro-firms must comply", "Workplaces in England with fewer than 10 staff must separate their core recyclables."],
  ["2027-04-01", "UK packaging EPR year 3 begins", "Fees for red-rated packaging rise to 1.6 times the amber fee, up from 1.2 times."],
  ["2027-04-01", "UK Plastic Packaging Tax: annual rate change", "The tax on plastic packaging with under 30% recycled content is usually uprated each April."],
  ["2028-08-12", "PPWR: harmonised packaging labels", "EU-wide material and sorting labels start to apply."],
  ["2030-01-01", "PPWR: recycled content and design for recycling", "Recycled content minimums for plastic packaging, design-for-recycling rules and a 50% empty-space limit for transport packaging."],
  ["2030-04-01", "Simpler Recycling: plastic film collections", "Plastic film and bags collected for recycling across England. Delayed from 2027."],
];

// ---------- Topics counted for "Talked about this week" ----------

const TOPIC_TERMS = [
  ["force majeure", "Force majeure"], ["shutdown", "Shutdowns"], ["outage", "Outages"], ["strike", "Strikes"],
  ["shortage", "Shortages"], ["price increase", "Price increases"], ["closure", "Closures"],
  ["acquisition", "Acquisitions"], ["merger", "Mergers"], ["insolvency", "Insolvency"],
  ["anti-dumping", "Anti-dumping"], ["tariff", "Tariffs"], ["sanction", "Sanctions"],
  ["red sea", "Red Sea"], ["suez", "Suez"], ["hormuz", "Hormuz"], ["panama canal", "Panama Canal"],
  ["china", "China"], ["india", "India"], ["malaysia", "Malaysia"], ["turkey", "Turkey"], ["vietnam", "Vietnam"],
  ["ukraine", "Ukraine"], ["russia", "Russia"], ["iran", "Iran"], ["opec", "OPEC"],
  ["interest rate", "Interest rates"], ["inflation", "Inflation"], ["recession", "Recession"],
  ["recycled content", "Recycled content"], ["chemical recycling", "Chemical recycling"],
  ["ppwr", "PPWR"], ["epr", "EPR"], ["plastic packaging tax", "Plastic Packaging Tax"],
  ["plastics treaty", "Plastics treaty"], ["polyethylene", "Polyethylene"], ["lldpe", "LLDPE"],
  ["ethylene", "Ethylene"], ["naphtha", "Naphtha"], ["container rates", "Container rates"],
  ["freight rates", "Freight rates"], ["stretch film", "Stretch film"], ["stretch hood", "Stretch hood"],
  ["dow", "Dow"], ["exxonmobil", "ExxonMobil"], ["sabic", "SABIC"], ["borealis", "Borealis"],
  ["borouge", "Borouge"], ["ineos", "INEOS"], ["lyondellbasell", "LyondellBasell"], ["sinopec", "Sinopec"],
  ["petronas", "Petronas"], ["braskem", "Braskem"], ["amcor", "Amcor"], ["berry global", "Berry Global"],
  ["trioplast", "Trioplast"], ["scientex", "Scientex"], ["maersk", "Maersk"], ["hapag", "Hapag-Lloyd"],
];

function countTopics(titles) {
  const counts = {};
  for (const t of new Set(titles)) {
    const lower = " " + t.toLowerCase().replace(/[^a-z0-9\-]+/g, " ") + " ";
    const seen = new Set();
    for (const [key, label] of TOPIC_TERMS) {
      if (lower.includes(" " + key + " ") || lower.includes(" " + key + "s ")) {
        if (!seen.has(label)) { seen.add(label); counts[label] = (counts[label] || 0) + 1; }
      }
    }
  }
  return counts;
}

// ---------- Fetching and parsing feeds ----------

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&nbsp;/g, " ")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const stripTags = (s) => decode(decode(s).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

function tag(block, names) {
  for (const n of names) {
    const m = block.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"));
    if (m) return m[1];
  }
  return "";
}

function parseFeed(xml, fallbackSource) {
  const items = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    let title = stripTags(tag(b, ["title"]));
    let link = decode(tag(b, ["link"])).trim();
    if (!link) {
      const m = b.match(/<link[^>]*href="([^"]+)"/i);
      if (m) link = decode(m[1]);
    }
    if (!title || !link.startsWith("http")) continue;
    // Bing wraps links in a redirect: unwrap it.
    if (link.includes("bing.com/news/apiclick")) {
      try { link = new URL(link).searchParams.get("url") || link; } catch {}
    }
    const sourceTag = stripTags(tag(b, ["source", "News:Source"]));
    const source = sourceTag || fallbackSource;
    if (sourceTag && title.endsWith(" - " + sourceTag)) title = title.slice(0, -(sourceTag.length + 3));
    const dateText = tag(b, ["pubDate", "published", "updated", "dc:date"]).trim();
    const published = dateText ? new Date(decode(dateText)) : null;
    let snippet = stripTags(tag(b, ["description", "summary"]));
    // Google News descriptions are just the headline again: skip those.
    if (link.includes("news.google.com") || snippet.toLowerCase().startsWith(title.toLowerCase().slice(0, 30))) snippet = "";
    if (snippet.length > 220) snippet = snippet.slice(0, 200).replace(/\s+\S*$/, "") + "…";
    items.push({ title, link, source, published: published && !isNaN(published) ? published : null, snippet });
  }
  return items;
}

async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(text)) throw new Error("not a feed");
  return text;
}

const googleURL = (q) => "https://news.google.com/rss/search?" + new URLSearchParams(
  { q: `${q} when:${config.maxAgeDays}d`, hl: "en-GB", gl: "GB", ceid: "GB:en" });
const bingURL = (q) => "https://www.bing.com/news/search?" + new URLSearchParams({ q, format: "RSS" });

async function fetchAll() {
  const health = [];
  const jobs = [
    ...config.feeds.map((f) => async () => {
      try { const items = parseFeed(await get(f.url), f.name); health.push([f.name, `${items.length} items`]); return items; }
      catch (e) { health.push([f.name, `failed: ${e.message}`]); return []; }
    }),
    ...config.searches.map((q) => async () => {
      try { const items = parseFeed(await get(googleURL(q)), "Google News"); health.push([q, `${items.length} items`]); return items; }
      catch (e) {
        try { const items = parseFeed(await get(bingURL(q)), "Bing News"); health.push([q, `${items.length} items (Bing backup)`]); return items; }
        catch (e2) { health.push([q, `failed: ${e.message}`]); return []; }
      }
    }),
  ];
  // A few at a time, to be polite.
  const results = [];
  for (let i = 0; i < jobs.length; i += 6) {
    results.push(...(await Promise.all(jobs.slice(i, i + 6).map((j) => j()))));
  }
  return { items: results.flat(), health };
}

function loadFixtures(dir) {
  const items = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".xml"))) {
    items.push(...parseFeed(readFileSync(join(dir, f), "utf8"), f.replace(/\.xml$/, "")));
  }
  return { items, health: [["fixtures", `${items.length} items`]] };
}

// ---------- Saved state ----------

const readJSON = (p, fallback) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };
const editionsPath = join(dataDir, "editions.json");
const topicsPath = join(dataDir, "topics.json");
const editions = readJSON(editionsPath, []);        // newest first
const topicHistory = readJSON(topicsPath, {});      // day -> { topic: headlines }

const dayID = (d) => d.toISOString().slice(0, 10);
const idFor = (url) => createHash("sha256").update(url).digest("hex").slice(0, 12);
const normTitle = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);

// ---------- Build ----------

const { items, health } = fixtures ? loadFixtures(fixtures) : await fetchAll();
const cutoff = new Date(now.getTime() - config.maxAgeDays * 86400000);
const fresh = items.filter((i) => !i.published || (i.published >= cutoff && i.published <= new Date(now.getTime() + 86400000)));

// Topic counts by the day each headline was published (highest count wins, as feeds overlap).
const byDay = {};
for (const i of fresh) (byDay[dayID(i.published || now)] ??= []).push(i.title);
for (const [day, titles] of Object.entries(byDay)) {
  const counts = countTopics(titles);
  const prev = topicHistory[day] || {};
  for (const [k, v] of Object.entries(counts)) prev[k] = Math.max(prev[k] || 0, v);
  topicHistory[day] = prev;
}
const oldest = dayID(new Date(now.getTime() - 90 * 86400000));
for (const d of Object.keys(topicHistory)) if (d < oldest) delete topicHistory[d];

// Don't repeat stories from the last three editions.
const today = dayID(now);
const recent = new Set(editions.filter((e) => e.id !== today).slice(0, 3).flatMap((e) => e.stories.flatMap((s) => [s.id, normTitle(s.title)])));

const picked = [];
const seen = new Set();
const scored = fresh.map((i) => ({ ...i, ...score(i) })).filter((i) => i.section && i.score >= 4)
  .sort((a, b) => b.score - a.score || (b.published?.getTime() || 0) - (a.published?.getTime() || 0));
for (const s of scored) {
  const id = idFor(s.link), nt = normTitle(s.title);
  if (seen.has(id) || seen.has(nt) || recent.has(id) || recent.has(nt)) continue;
  seen.add(id); seen.add(nt);
  picked.push({ id, title: s.title, url: s.link, source: s.source, published: s.published?.toISOString() || null,
    snippet: s.snippet, section: s.section, score: s.score });
  if (picked.length >= config.maxStories) break;
}

const edition = { id: today, builtAt: now.toISOString(), stories: picked };
const kept = [edition, ...editions.filter((e) => e.id !== today)].slice(0, config.keepEditions);
writeFileSync(editionsPath, JSON.stringify(kept));
writeFileSync(topicsPath, JSON.stringify(topicHistory));
writeFileSync(join(dataDir, "health.json"), JSON.stringify({ builtAt: now.toISOString(), health }, null, 1));

// Rising / most talked about this week.
function talkedAbout() {
  const day = (n) => dayID(new Date(now.getTime() - n * 86400000));
  const week = {}, before = {};
  for (let n = 0; n < 7; n++) for (const [k, v] of Object.entries(topicHistory[day(n)] || {})) week[k] = (week[k] || 0) + v;
  let days = 0;
  for (let n = 7; n < 28; n++) {
    const d = topicHistory[day(n)];
    if (d) { days++; for (const [k, v] of Object.entries(d)) before[k] = (before[k] || 0) + v; }
  }
  const enough = days >= 5, weeks = Math.max(days / 7, 1);
  const list = Object.entries(week).filter(([, c]) => c >= 3).map(([k, c]) => {
    const prior = (before[k] || 0) / weeks;
    return { name: k, count: c, ratio: c / Math.max(prior, 0.5), isNew: enough && !before[k] };
  }).filter((t) => !enough || t.count >= 2 * Math.max((before[t.name] || 0) / weeks, 0.75))
    .sort((a, b) => enough ? b.ratio - a.ratio || b.count - a.count : b.count - a.count).slice(0, 10);
  return { enough, list };
}

// ---------- Page ----------

const CSS = `:root{--bg:#f6f1e7;--ink:#1d1b17;--muted:#6d665a;--rule:#d9d0bf;--card:#fffdf8;--accent:#d98e2b;--green:#00c446}
@media (prefers-color-scheme:dark){:root{--bg:#16140f;--ink:#ece6da;--muted:#a39a8a;--rule:#38332a;--card:#1f1c16}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;overflow-x:hidden}
.wrap{max-width:1080px;margin:0 auto;padding:0 18px 60px}
header{text-align:center;padding:28px 0 14px;border-bottom:3px double var(--rule)}
header .mast{font:italic 700 clamp(38px,9vw,64px)/1 "Playfair Display",Georgia,"Times New Roman",serif;letter-spacing:-.5px;margin:0}
header .mast b{color:var(--green)}
header .mono{display:block;margin:0 auto 10px;height:52px;width:auto}
header .sub{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--muted);margin-top:12px;text-transform:uppercase;letter-spacing:.08em;flex-wrap:wrap}
.bar{position:sticky;top:0;z-index:5;background:var(--bg);padding:10px 0;border-bottom:1px solid var(--rule)}
.chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.chips::-webkit-scrollbar{display:none}
.chip{flex:none;border:1px solid var(--rule);background:var(--card);color:var(--ink);border-radius:999px;padding:6px 13px;font:600 14px/1 inherit;cursor:pointer}
.chip span{color:var(--muted);font-weight:500}.chip.on{background:var(--accent);border-color:var(--accent);color:#fff}.chip.on span{color:#fff}
input[type=search]{width:100%;margin-top:10px;padding:9px 12px;border-radius:10px;border:1px solid var(--rule);background:var(--card);color:var(--ink);font-family:inherit;font-size:16px}
.grid{display:grid;grid-template-columns:1fr;gap:28px;margin-top:18px}
@media(min-width:900px){.grid{grid-template-columns:minmax(0,1fr) 300px}aside{position:sticky;top:120px;align-self:start}}
h2{font-family:inherit;font-size:12px;line-height:1.2;font-weight:700;text-transform:uppercase;letter-spacing:.12em;color:var(--accent);margin:26px 0 6px;padding-bottom:6px;border-bottom:1px solid var(--rule)}
section:first-child h2{margin-top:6px}
.story{padding:14px 0;border-bottom:1px solid var(--rule)}
.story a{color:inherit;text-decoration:none}.story a:hover h3{text-decoration:underline;text-decoration-color:var(--accent)}
.story h3{font:600 20px/1.25 Georgia,"Times New Roman",serif;margin:0 0 6px}
.story.lead h3{font-size:clamp(24px,5vw,32px);font-weight:700}
.story p{margin:0 0 6px;color:var(--muted);font-size:15px}
.meta{font-size:13px;color:var(--muted);font-weight:600}
.box{background:var(--card);border:1px solid var(--rule);border-radius:14px;padding:4px 16px 14px;margin-bottom:16px}
.box h2{margin-top:12px}
.topics,.cal,.past{list-style:none;margin:0;padding:0}
.topics li{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--rule);font-size:15px}
.topics li:last-child{border:0}.topics b{color:var(--accent)}
.cal li{display:flex;gap:12px;padding:9px 0;border-bottom:1px solid var(--rule)}.cal li:last-child{border:0}
.cal .date{flex:none;width:48px;text-align:center;border-radius:9px;background:var(--bg);padding:4px 0;line-height:1.1}
.cal .date b{display:block;font-size:11px;text-transform:uppercase;color:var(--accent)}.cal .date span{display:block;font-size:19px;font-weight:700}.cal .date i{font-size:10px;color:var(--muted);font-style:normal}
.cal strong{font-size:14px}.cal p{margin:2px 0 0;font-size:13px;color:var(--muted)}
.past li{padding:5px 0;font-size:15px}.past a{color:var(--ink)}.past span{color:var(--muted);font-size:13px}
.note{font-size:12px;color:var(--muted);margin:8px 0 0}
.empty{color:var(--muted);padding:30px 0;text-align:center}
footer{margin-top:36px;font-size:12px;color:var(--muted);text-align:center;line-height:1.6}
.hide{display:none!important}
.back{display:inline-block;margin-top:14px;color:var(--accent);font-weight:600;text-decoration:none}
.tabs{display:flex;justify-content:center;gap:6px;margin-top:14px}
.tabs a{padding:7px 18px;border-radius:999px;font-weight:600;font-size:15px;color:var(--ink);text-decoration:none;border:1px solid var(--rule);background:var(--card)}
.tabs a.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
`;
const tabs = (prefix, on) => `<nav class="tabs"><a href="${prefix}index.html"${on === "news" ? ' class="on"' : ""}>News</a><a href="${prefix}markets.html"${on === "markets" ? ' class="on"' : ""}>Markets</a></nav>`;


const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const longDate = (id) => new Date(id + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = (id) => new Date(id + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function page(ed, { isLatest, prefix }) {
  const sections = SECTIONS.map(([key, title]) => [key, title, ed.stories.filter((s) => s.section === key)]).filter(([, , s]) => s.length);
  const chips = [`<button class="chip on" data-f="all">All</button>`,
    ...sections.map(([k, , s]) => `<button class="chip" data-f="${k}">${SHORT[k]} <span>${s.length}</span></button>`)].join("");
  const story = (s, lead) => `
      <article class="story${lead ? " lead" : ""}" data-s="${s.section}" data-t="${esc((s.title + " " + s.source + " " + s.snippet).toLowerCase())}">
        <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"><h3>${esc(s.title)}</h3></a>
        ${s.snippet ? `<p>${esc(s.snippet)}</p>` : ""}
        <div class="meta">${esc(s.source)}${s.published ? ` · <time datetime="${s.published}">${shortDate(s.published.slice(0, 10))}</time>` : ""}</div>
      </article>`;
  const body = sections.length ? sections.map(([key, title, stories], si) => `
    <section data-s="${key}">
      <h2>${esc(title)}</h2>${stories.map((s, i) => story(s, si === 0 && i === 0)).join("")}
    </section>`).join("") : `<p class="empty">No stories matched today. The next edition is built tomorrow morning.</p>`;

  let side = "";
  if (isLatest) {
    const t = talkedAbout();
    const upcoming = COMING_UP.filter(([d]) => d >= today).slice(0, 5);
    side = `
    <aside>
      ${t.list.length ? `<div class="box"><h2>${t.enough ? "Rising this week" : "Talked about this week"}</h2><ul class="topics">${t.list.map((x) =>
        `<li><span>${esc(x.name)}</span><b>${t.enough ? (x.isNew ? "New" : Math.round(x.ratio) + "×") : x.count}</b></li>`).join("")}</ul>
        <p class="note">${t.enough ? "Getting at least twice their usual coverage" : "Headlines mentioning each, across every source checked"}</p></div>` : ""}
      <div class="box"><h2>Coming up</h2><ul class="cal">${upcoming.map(([d, title, detail]) =>
        `<li><div class="date"><b>${new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</b><span>${+d.slice(8)}</span><i>${d.slice(0, 4)}</i></div><div><strong>${esc(title)}</strong><p>${esc(detail)}</p></div></li>`).join("")}</ul></div>
      <div class="box"><h2>Past editions</h2><ul class="past">${kept.slice(1).map((e) =>
        `<li><a href="${prefix}archive/${e.id}.html">${shortDate(e.id)}</a> <span>${e.stories.length} stories</span></li>`).join("") || "<li>None yet</li>"}</ul></div>
    </aside>`;
  }

  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#f6f1e7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#16140f" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Daily Wrap">
<title>Daily Wrap · ${shortDate(ed.id)}</title>
<link rel="icon" href="${prefix}icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${prefix}icon.png">
<style>
${CSS}</style>
</head>
<body>
<div class="wrap">
  <header>
    <img class="mono" src="${prefix}icon.svg" alt="" width="120" height="62">
    <p class="mast">Daily <b>Wrap</b></p>
    <div class="sub"><span>${longDate(ed.id)}</span><span>${ed.stories.length} stories</span><span>${esc(config.tagline)}</span></div>
    ${isLatest ? tabs(prefix, "news") : `<a class="back" href="${prefix}index.html">← Today's edition</a>`}
  </header>
  <div class="bar">
    <div class="chips">${chips}</div>
    <input type="search" placeholder="Search this edition" aria-label="Search this edition">
  </div>
  <div class="grid">
    <main>${body}
    </main>${side}
  </div>
  <footer>Headlines picked automatically each morning from public news feeds. Every story links to the original publisher.<br>Built ${new Date(ed.builtAt).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" })} UK time.</footer>
</div>
<script>
(() => {
  const chips = [...document.querySelectorAll(".chip")], q = document.querySelector("input[type=search]");
  let f = "all";
  const apply = () => {
    const term = q.value.trim().toLowerCase();
    document.querySelectorAll(".story").forEach(a => a.classList.toggle("hide", (f !== "all" && a.dataset.s !== f) || (term && !a.dataset.t.includes(term) && !a.querySelector("h3").textContent.toLowerCase().includes(term))));
    document.querySelectorAll("main section").forEach(s => s.classList.toggle("hide", !s.querySelector(".story:not(.hide)")));
  };
  chips.forEach(c => c.onclick = () => { f = c.dataset.f; chips.forEach(x => x.classList.toggle("on", x === c)); apply(); window.scrollTo({ top: document.querySelector(".bar").offsetTop, behavior: "smooth" }); });
  q.oninput = apply;
})();
</script>
</body>
</html>
`;
}

// ---------- Markets (free prices from Yahoo Finance, about 15 minutes delayed) ----------

const M = config.markets;
const quotesPath = join(dataDir, "quotes.json");
const savedQuotes = readJSON(quotesPath, {});

async function fetchQuote(symbol) {
  let lastErr;
  for (const host of ["query1", "query2"]) {
    try {
      const url = `https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1mo&interval=1d`;
      const res = await fetch(url, { headers: { "User-Agent": UA, "Accept": "application/json" }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = (await res.json())?.chart?.result?.[0];
      const meta = r?.meta;
      if (!meta) throw new Error("no data");
      const stamps = r.timestamp || [];
      const raw = r.indicators?.quote?.[0]?.close || [];
      const closes = [];
      raw.forEach((v, i) => { if (typeof v === "number" && i < stamps.length) closes.push(v); });
      const price = meta.regularMarketPrice ?? closes.at(-1);
      if (!price) throw new Error("no price");
      let previous = meta.previousClose ?? meta.chartPreviousClose;
      if (closes.length >= 2) {
        const lastDay = new Date(stamps[stamps.length - 1] * 1000).toISOString().slice(0, 10);
        const marketDay = new Date((meta.regularMarketTime || 0) * 1000).toISOString().slice(0, 10);
        previous = lastDay === marketDay ? closes.at(-2) : closes.at(-1);
      }
      return { price, previous: previous ?? null, closes, currency: meta.currency || "", fetchedAt: now.toISOString() };
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

async function fetchMarkets() {
  if (fixtures) return savedQuotes;
  const quotes = { ...savedQuotes };
  const list = M.watchlist;
  let failed = 0;
  for (let i = 0; i < list.length; i += 6) {
    await Promise.all(list.slice(i, i + 6).map(async (w) => {
      try { quotes[w.symbol] = await fetchQuote(w.symbol); }
      catch { failed++; }   // keep yesterday's price if today's fetch fails
    }));
  }
  console.log(`Markets: ${list.length - failed} of ${list.length} prices updated.`);
  return quotes;
}

const quotes = await fetchMarkets();
writeFileSync(quotesPath, JSON.stringify(quotes));

const dayPct = (q) => q?.previous ? (q.price - q.previous) / q.previous * 100 : null;
const monthPct = (q) => q?.closes?.length ? (q.price - q.closes[0]) / q.closes[0] * 100 : null;
function money(v, cur) {
  const d = v >= 1000 ? 0 : v >= 10 ? 2 : 4;
  const n = v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  return { USD: "$" + n, EUR: "€" + n, GBP: "£" + n, GBp: n + "p", GBX: n + "p", "": n }[cur] ?? `${n} ${cur}`;
}
const pctText = (p) => p == null ? "–" : Math.abs(p) < 0.05 ? "0.0%" : (p > 0 ? "+" : "") + p.toFixed(1) + "%";
const pctClass = (p) => p == null ? "flat" : p > 0.05 ? "up" : p < -0.05 ? "down" : "flat";

function spark(closes, w = 90, h = 28) {
  if (!closes || closes.length < 2) return "";
  const min = Math.min(...closes), max = Math.max(...closes), span = max - min || 1;
  const pts = closes.map((v, i) => `${(i / (closes.length - 1) * w).toFixed(1)},${(h - 2 - (v - min) / span * (h - 4)).toFixed(1)}`).join(" ");
  const up = closes.at(-1) >= closes[0];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? "var(--up)" : "var(--down)"}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

// Film cost gauge: which way costs are being pushed over the last month (no news price reports here).
function costGauge() {
  const f = [];
  const add = (sym, name, scale, weight, invert = false) => {
    const p = monthPct(quotes[sym]);
    if (p == null) return;
    const s = Math.max(-1, Math.min(1, (invert ? -p : p) / scale));
    f.push({ name, detail: pctText(p) + " in a month", score: s, weight });
  };
  add("BZ=F", "Brent crude", 10, 0.25);
  add("TTF=F", "European gas", 20, 0.2);
  add("HO=F", "Diesel", 10, 0.15);
  const lines = ["MAERSK-B.CO", "HLAG.DE", "1919.HK", "ZIM"].map((s) => monthPct(quotes[s])).filter((p) => p != null);
  if (lines.length) {
    const avg = lines.reduce((a, b) => a + b, 0) / lines.length;
    f.push({ name: "Container lines (rough freight signal)", detail: pctText(avg) + " in a month", score: Math.max(-1, Math.min(1, avg / 15)), weight: 0.15 });
  }
  add("GBPEUR=X", "Pound vs euro", 4, 0.125, true);
  add("GBPMYR=X", "Pound vs ringgit", 4, 0.125, true);
  const tw = f.reduce((a, x) => a + x.weight, 0);
  const score = tw ? f.reduce((a, x) => a + x.score * x.weight, 0) / tw : 0;
  const label = score < -0.45 ? "Easing" : score < -0.15 ? "Easing slightly" : score < 0.15 ? "Steady" : score < 0.45 ? "Rising slightly" : "Rising pressure";
  const colour = score < -0.15 ? "#2f9e44" : score < 0.15 ? "#d4a017" : score < 0.45 ? "#e8590c" : "#e03131";
  return { f, score, label, colour };
}

function marketsPage() {
  const byGroup = M.groups.map((g) => [g, M.watchlist.filter((w) => w.group === g)]).filter(([, l]) => l.length);
  const priced = M.watchlist.filter((w) => quotes[w.symbol]);
  const row = (w) => {
    const q = quotes[w.symbol];
    if (!q) return `<div class="qrow"><div class="qn"><b>${esc(w.name)}</b><small>${esc(w.symbol)}</small></div><div class="qp muted">No price</div></div>`;
    const d = dayPct(q), m = monthPct(q);
    return `<div class="qrow"><div class="qn"><b>${esc(w.name)}</b><small>${esc(w.symbol)}</small></div>${spark(q.closes)}<div class="qp"><span>${money(q.price, q.currency)}</span><em class="chg ${pctClass(d)}" data-d="${pctText(d)}" data-m="${pctText(m)}" data-dc="${pctClass(d)}" data-mc="${pctClass(m)}">${pctText(d)}</em></div></div>`;
  };
  const tiles = M.pinned.map((s) => M.watchlist.find((w) => w.symbol === s)).filter(Boolean).map((w) => {
    const q = quotes[w.symbol];
    if (!q) return "";
    const d = dayPct(q), m = monthPct(q);
    return `<div class="tile"><small>${esc(w.name)}</small><b>${money(q.price, q.currency)}</b><em class="chg ${pctClass(d)}" data-d="${pctText(d)}" data-m="${pctText(m)}" data-dc="${pctClass(d)}" data-mc="${pctClass(m)}">${pctText(d)}</em>${spark(q.closes, 110, 30)}</div>`;
  }).join("");
  const movers = (fn) => {
    const r = priced.map((w) => ({ w, p: fn(quotes[w.symbol]) })).filter((x) => x.p != null);
    const up = r.filter((x) => x.p > 0).sort((a, b) => b.p - a.p).slice(0, 4);
    const down = r.filter((x) => x.p < 0).sort((a, b) => a.p - b.p).slice(0, 4);
    return [...up, ...down].map((x) => `<li><span>${esc(x.w.name)}</span><em class="chg ${pctClass(x.p)}">${pctText(x.p)}</em></li>`).join("");
  };
  const g = costGauge();
  const gaugeHTML = g.f.length >= 3 ? `
    <details class="box gauge">
      <summary><h2>Film cost gauge</h2><div class="glabel" style="color:${g.colour}">${g.label}<small>last month</small></div>
        <div class="gbar"><i style="left:calc(${((g.score + 1) / 2 * 100).toFixed(1)}% - 9px)"></i></div>
        <div class="gends"><span>Easing</span><span>Steady</span><span>Rising</span></div></summary>
      <ul class="factors">${g.f.map((x) => `<li><span class="${x.score > 0.1 ? "down" : x.score < -0.1 ? "up" : "flat"}">${x.score > 0.1 ? "▲" : x.score < -0.1 ? "▼" : "▶"}</span><div><b>${esc(x.name)}</b><small>${esc(x.detail)}</small></div><em>${x.score > 0.1 ? "adds cost" : x.score < -0.1 ? "eases cost" : "neutral"}</em></li>`).join("")}</ul>
      <p class="note">A rough guide to which way the cost of making and moving film is being pushed, from oil, gas, diesel, freight and the pound. Not a price forecast.</p>
    </details>` : "";
  const groups = byGroup.map(([name, list]) => {
    const ps = list.map((w) => dayPct(quotes[w.symbol])).filter((p) => p != null);
    const pm = list.map((w) => monthPct(quotes[w.symbol])).filter((p) => p != null);
    const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const ad = avg(ps), am = avg(pm);
    return `<details class="grp"><summary><span>${esc(name)} <small>${list.length}</small></span><em class="chg ${pctClass(ad)}" data-d="${pctText(ad)}" data-m="${pctText(am)}" data-dc="${pctClass(ad)}" data-mc="${pctClass(am)}">${pctText(ad)}</em></summary>${list.map(row).join("")}</details>`;
  }).join("");
  const latest = Object.values(quotes).map((q) => q.fetchedAt).sort().at(-1);

  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#f6f1e7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#16140f" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Daily Wrap">
<title>Daily Wrap · Markets</title>
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icon.png">
<style>
${CSS}
:root{--up:#2f9e44;--down:#e03131}
.mwrap{max-width:760px;margin:0 auto}
.period{display:flex;margin:16px 0 4px;background:var(--card);border:1px solid var(--rule);border-radius:10px;padding:3px}
.period button{flex:1;border:0;background:none;color:var(--ink);font-family:inherit;font-size:14px;font-weight:600;padding:7px;border-radius:8px;cursor:pointer}
.period button.on{background:var(--ink);color:var(--bg)}
.chg{font-style:normal;font-weight:700;font-size:13px;padding:2px 7px;border-radius:6px;white-space:nowrap}
.chg.up{color:var(--up);background:color-mix(in srgb,var(--up) 14%,transparent)}
.chg.down{color:var(--down);background:color-mix(in srgb,var(--down) 14%,transparent)}
.chg.flat{color:var(--muted)}
.tiles{display:flex;gap:10px;overflow-x:auto;padding:4px 0 8px;scrollbar-width:none}.tiles::-webkit-scrollbar{display:none}
.tile{flex:none;width:140px;background:var(--card);border:1px solid var(--rule);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:3px}
.tile small{color:var(--muted);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tile b{font-size:17px}.tile .chg{align-self:flex-start}
.movers{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
.movers li{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--rule);font-size:14px}
.movers li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media(max-width:520px){.movers{grid-template-columns:1fr}}
.grp{border-bottom:1px solid var(--rule)}
.grp summary{display:flex;justify-content:space-between;align-items:center;padding:13px 2px;cursor:pointer;list-style:none;font-weight:700}
.grp summary::-webkit-details-marker{display:none}
.grp summary span::before{content:"▸ ";color:var(--accent)}.grp[open] summary span::before{content:"▾ "}
.grp summary small{color:var(--muted);font-weight:500}
.qrow{display:flex;align-items:center;gap:10px;padding:9px 2px 9px 16px;border-top:1px solid var(--rule)}
.qn{flex:1;min-width:0}.qn b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.qn small{color:var(--muted);font-size:11px}
.qp{text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:2px;font-size:14px;font-weight:600;min-width:86px}
.muted{color:var(--muted)}
.spark{flex:none}
.gauge summary{list-style:none;cursor:pointer}.gauge summary::-webkit-details-marker{display:none}
.glabel{display:flex;justify-content:space-between;align-items:baseline;font-size:24px;font-weight:800;margin:4px 0 10px}.glabel small{font-size:12px;color:var(--muted);font-weight:500}
.gbar{position:relative;height:8px;border-radius:99px;background:linear-gradient(90deg,#2f9e44,#d4a017,#e8590c,#e03131);margin:6px 0}
.gbar i{position:absolute;top:-5px;width:18px;height:18px;border-radius:50%;background:var(--card);border:2.5px solid var(--ink)}
.gends{display:flex;justify-content:space-between;font-size:11px;color:var(--muted)}
.factors{list-style:none;margin:12px 0 0;padding:0}
.factors li{display:flex;gap:10px;align-items:center;padding:7px 0;border-top:1px solid var(--rule);font-size:14px}
.factors li div{flex:1}.factors small{display:block;color:var(--muted);font-size:12px}.factors em{font-style:normal;font-size:12px;color:var(--muted)}
.factors .up{color:var(--up)}.factors .down{color:var(--down)}.factors .flat{color:var(--muted)}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <img class="mono" src="icon.svg" alt="" width="120" height="62">
    <p class="mast">Daily <b>Wrap</b></p>
    <div class="sub"><span>Markets</span><span>Prices as of ${latest ? new Date(latest).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" }) : "–"}</span></div>
    ${tabs("", "markets")}
  </header>
  <div class="mwrap">
    <div class="period"><button class="on" data-p="d">Today</button><button data-p="m">1 month</button></div>
    ${gaugeHTML}
    <h2>Key indicators</h2>
    <div class="tiles">${tiles}</div>
    <h2>Biggest movers</h2>
    <ul class="movers" id="mv-d">${movers(dayPct)}</ul>
    <ul class="movers hide" id="mv-m">${movers(monthPct)}</ul>
    <h2>Everything</h2>
    ${groups}
  </div>
  <footer>Prices from Yahoo Finance, about 15 minutes delayed when the page was built. Updated each morning. For a quick read of the market, not for trading.</footer>
</div>
<script>
(() => {
  const btns = [...document.querySelectorAll(".period button")];
  btns.forEach(b => b.onclick = () => {
    const p = b.dataset.p;
    btns.forEach(x => x.classList.toggle("on", x === b));
    document.querySelectorAll(".chg[data-d]").forEach(e => {
      e.textContent = e.dataset[p];
      e.className = "chg " + e.dataset[p + "c"];
    });
    document.getElementById("mv-d").classList.toggle("hide", p !== "d");
    document.getElementById("mv-m").classList.toggle("hide", p !== "m");
  });
})();
</script>
</body>
</html>
`;
}

writeFileSync(join(out, "markets.html"), marketsPage());

writeFileSync(join(out, "index.html"), page(edition, { isLatest: true, prefix: "" }));
for (const e of kept.slice(1)) {
  const p = join(archiveDir, `${e.id}.html`);
  if (!existsSync(p)) writeFileSync(p, page(e, { isLatest: false, prefix: "../" }));
}
const keepIDs = new Set(kept.map((e) => e.id + ".html"));
for (const f of readdirSync(archiveDir)) if (!keepIDs.has(f)) unlinkSync(join(archiveDir, f));
writeFileSync(join(out, "robots.txt"), "User-agent: *\nDisallow: /\n");
writeFileSync(join(out, ".nojekyll"), "");

console.log(`Built ${today}: ${picked.length} stories from ${items.length} headlines.`);
for (const [name, status] of health) if (status.startsWith("failed")) console.log(`  ${name}: ${status}`);
