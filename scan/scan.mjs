// Balayage en lecture seule : pour chaque entreprise, quel outil de recrutement, et peut-on lire ses offres ?
import fs from 'node:fs';
const liens = JSON.parse(fs.readFileSync('liens.json', 'utf8'));
const UA = 'Mozilla/5.0 (compatible; TSAGRO-France/1.0; +https://tsagro-france.com)';
async function get(url, opt = {}) {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000), ...opt, headers: { 'User-Agent': UA, 'Accept-Language': 'fr', ...(opt.headers || {}) } });
    return { status: r.status, url: r.url, text: (await r.text()).slice(0, 1500000) };
  } catch (e) { return { status: 0, url, text: '', err: String(e.cause?.code || e.name) }; }
}
const json = t => { try { return JSON.parse(t); } catch { return null; } };
const items = t => (t.match(/<item[\s>]/g) || []).length;
const ATS = [
  ['workday', /https?:\/\/([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:wday\/cxs\/[^/]+\/)?(?:[a-z]{2}-[A-Z]{2}\/)?([A-Za-z0-9_-]+)/, async m => {
    const r = await get(`https://${m[1]}.${m[2]}.myworkdayjobs.com/wday/cxs/${m[1]}/${m[3]}/jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ limit: 1, offset: 0, searchText: '' }) });
    const j = json(r.text); return j && typeof j.total === 'number' ? { id: m[1] + '/' + m[3], n: j.total } : null; }],
  ['smartrecruiters', /(?:careers|jobs)\.smartrecruiters\.com\/(?:oneclick-ui\/company\/)?([A-Za-z0-9_-]+)/, async m => {
    const j = json((await get(`https://api.smartrecruiters.com/v1/companies/${m[1]}/postings?limit=1`)).text); return j && j.totalFound >= 0 ? { id: m[1], n: j.totalFound } : null; }],
  ['greenhouse', /(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board\?for=)?([A-Za-z0-9_-]+)/, async m => {
    const j = json((await get(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs`)).text); return j?.jobs ? { id: m[1], n: j.jobs.length } : null; }],
  ['lever', /jobs\.(eu\.)?lever\.co\/([A-Za-z0-9_-]+)/, async m => {
    const j = json((await get(`https://api.${m[1] || ''}lever.co/v0/postings/${m[2]}?mode=json`)).text); return Array.isArray(j) ? { id: m[2], n: j.length } : null; }],
  ['recruitee', /https?:\/\/(?!www|api|blog|cdn|app|assets)([a-z0-9-]+)\.recruitee\.com/, async m => {
    const j = json((await get(`https://${m[1]}.recruitee.com/api/offers/`)).text); return j?.offers ? { id: m[1], n: j.offers.length } : null; }],
  ['workable', /apply\.workable\.com\/(?!api)([A-Za-z0-9_-]+)/, async m => {
    const j = json((await get(`https://apply.workable.com/api/v1/widget/accounts/${m[1]}`)).text); return j?.jobs ? { id: m[1], n: j.jobs.length } : null; }],
  ['personio', /https?:\/\/([a-z0-9-]+)\.jobs\.personio\.(de|com)/, async m => {
    const r = await get(`https://${m[1]}.jobs.personio.${m[2]}/xml`); return /workzag-jobs/.test(r.text) ? { id: m[1], n: (r.text.match(/<position>/g) || []).length } : null; }],
  ['talentsoft', /https?:\/\/([a-z0-9-]+\.talent-soft\.com)/, async m => {
    const r = await get(`https://${m[1]}/handlers/offerRss.ashx?LCID=1036`); return /<rss|<channel/.test(r.text) ? { id: m[1], n: items(r.text) } : null; }],
  ['teamtailor', /https?:\/\/([a-z0-9-]+)\.teamtailor\.com/, async m => {
    const r = await get(`https://${m[1]}.teamtailor.com/jobs.rss`); return /<rss/.test(r.text) ? { id: m[1], n: items(r.text) } : null; }],
  ['werecruit', /careers\.werecruit\.io\/(?:fr\/|en\/)?([a-z0-9-]+)/, null],
  ['nous-recrutons', /https?:\/\/([a-z0-9-]+)\.nous-recrutons\.fr/, null],
  ['flatchr', /careers\.flatchr\.io\/(?:fr\/)?company\/([a-z0-9-]+)/, null],
  ['taleez', /taleez\.com\/careers\/([a-z0-9-]+)/, null],
  ['digitalrecruiters', /([a-z0-9-]+)\.digitalrecruiters\.com/, null],
  ['successfactors', /(successfactors\.(?:eu|com)|jobs2web|rmkcdn\.successfactors)/, null],
  ['taleo', /([a-z0-9-]+)\.taleo\.net/, null],
  ['icims', /([a-z0-9-]+)\.icims\.com/, null],
  ['jobaffinity', /jobaffinity\.(?:fr|io)/, null],
  ['softgarden', /([a-z0-9-]+)\.softgarden\.io/, null],
  ['welcometothejungle', /welcometothejungle\.com\/(?:fr\/|en\/)?companies\/([a-z0-9-]+)/, null],
];
const jobLink = /(offre|emploi|job|recrut|carri|career|rejoin|postul|vacanc)/i;
function links(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    if (!jobLink.test(m[1]) && !jobLink.test(m[2].replace(/<[^>]+>/g, ' '))) continue;
    try { const u = new URL(m[1], base); if (/^https?:$/.test(u.protocol) && !/linkedin|facebook|instagram|twitter|youtube|\.(pdf|jpg|png)$/i.test(u.href) && u.href !== base) out.add(u.href); } catch {}
  }
  return [...out];
}
async function detect(pages) {
  let vu = null;
  for (const [name, re, api] of ATS) for (const p of pages) {
    const m = (p.url + '\n' + p.text.replace(/\\\//g, '/')).match(re);
    if (!m) continue;
    if (api) { const a = await api(m); if (a) return { ats: name, id: a.id, offres: a.n, flux: true }; }
    vu ||= { ats: name, id: m[1] || '', flux: false };
    break;
  }
  if (pages.some(p => /teamtailor/i.test(p.text))) for (const p of pages) {
    const r = await get(new URL('/jobs.rss', p.url).href);
    if (/<rss/.test(r.text)) return { ats: 'teamtailor', id: new URL(p.url).host, offres: items(r.text), flux: true };
  }
  return vu;
}
async function one([n, v]) {
  if (!v.car) return { n, etat: 'sans-lien' };
  const first = await get(v.car);
  if (first.status === 0 || first.status >= 400) return { n, url: v.car, etat: 'inaccessible', status: first.status, err: first.err };
  const pages = [first];
  for (const u of links(first.text, first.url).slice(0, 4)) { const p = await get(u); if (p.status && p.status < 400) pages.push(p); }
  const a = await detect(pages);
  const ld = pages.reduce((s, p) => s + (p.text.match(/"@type"\s*:\s*"JobPosting"/g) || []).length, 0);
  const offres = new Set(pages.flatMap(p => links(p.text, p.url)).filter(u => /(offre|job|emploi|poste)s?[\/-][^\/]{8,}/i.test(u))).size;
  const etat = a?.flux ? 'automatisable' : ld ? 'lisible-jsonld' : a ? 'outil-sans-flux' : offres >= 3 ? 'liste-html' : 'vitrine';
  return { n, url: v.car, final: first.url, status: first.status, etat, ...(a || {}), jsonld: ld, liensOffres: offres };
}
const list = Object.entries(liens), res = [];
let i = 0;
await Promise.all(Array.from({ length: 10 }, async () => { while (i < list.length) { const e = list[i++]; try { res.push(await one(e)); } catch (x) { res.push({ n: e[0], etat: 'erreur', err: String(x).slice(0, 100) }); } } }));
res.sort((a, b) => a.n.localeCompare(b.n, 'fr'));
fs.writeFileSync('scan/rapport.json', JSON.stringify(res, null, 1));
const c = {}; for (const r of res) c[r.etat] = (c[r.etat] || 0) + 1; console.log(c);
