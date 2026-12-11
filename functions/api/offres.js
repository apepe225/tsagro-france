// Offres de stage / alternance / emploi : agrège Adzuna, France Travail et La bonne alternance.
// Les offres sont rangées dans le KV et rafraîchies au plus une fois par jour, quand quelqu'un ouvre la page
// (aucun appel aux services à chaque visite). Chaque source est facultative : sans clé, elle est ignorée.
// Variables (Cloudflare, à créer par le propriétaire) : ADZUNA_APP_ID, ADZUNA_APP_KEY, FT_CLIENT_ID, FT_CLIENT_SECRET, LBA_TOKEN

const DAY = 24 * 3600 * 1000;
const MAX = 600;
const QUERIES = ['agronome', 'agronomie', 'agroalimentaire', 'technicien agricole', 'qualité agroalimentaire', 'production végétale', 'semences', 'supply chain agroalimentaire'];
// codes ROME proches du parcours TSA (La bonne alternance : 20 maximum)
const ROMES = 'A1301,A1302,A1303,A1411,A1412,A1413,A1414,A1416,A1101,H1502,H1506,H2102,N1301';
const REL = /agr[oi]|aliment|végétal|vegetal|élevage|elevage|semence|cultur|vit[ic]|horti|maraîch|phyto|viande|laiti|boulang|brasser|céréal|cereal|fruit|légume|vigne|vin\b|oléagin|sucre|plant|sol\b|agri/i;

// intitulés sans rapport avec le parcours TSA (mécanique, manutention, RH, etc.)
const EXCL = /mécanicien|mecanicien|\bSAV\b|maintenance|pneumatique|chauffeur|conducteur|ouvrier|ouvrière|agent (polyvalent|de propreté)|propreté|soigneur|tuyauteur|comptable|ressources humaines|talent acquisition|\bRH\b|vendeur|vendeuse|démonstrateur|formateur|aide[- ]technicien|préparateur|manutention|cariste|banc|bancaire|finance|abattoir|boucher|caissier/i;

const norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const r3 = x => Math.round(x * 1000) / 1000;
const pt = (lon, lat) => (isFinite(lon) && isFinite(lat) && lon && lat) ? [r3(lon), r3(lat)] : undefined;
const clean = x => String(x || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const DOMS = [
  ['Productions végétales', /végétal|vegetal|cultur|semence|céréal|cereal|maraîch|horti|vigne|viticol|fruit|légume|phyto|grandes cultures|agronom/i],
  ['Productions animales', /élevage|elevage|animal|bovin|porcin|volaille|laiti|avicol/i],
  ['Agroalimentaire', /agroalimentaire|agro-alimentaire|aliment|industrie alimentaire|production alimentaire|boulang|viande|brasser/i],
  ['Qualité et sécurité', /qualité|qualite|sécurité alimentaire|hygiène|haccp|réglementaire|r&d/i],
  ['Supply chain et achats', /supply|logisti|achat|approvision|planification/i],
  ['Conseil et commerce', /conseil|commercial|technico|vente|business/i],
];
const domOf = s => { for (const [n, re] of DOMS) if (re.test(s)) return n; return ''; };

function contrat(titre, type, nature) {
  const t = norm(titre + ' ' + (type || '') + ' ' + (nature || ''));
  if (/apprentissage|professionnalisation|alternance|alternant/.test(t)) return 'Alternance';
  if (/\bstage\b|stagiaire|\bstagiaires\b/.test(t)) return 'Stage';
  const ty = String(type || '').toUpperCase();
  if (ty === 'CDI' || /permanent|cdi/.test(t)) return 'CDI';
  if (ty === 'CDD' || /contract\b|cdd/.test(t)) return 'CDD';
  if (ty === 'MIS' || /interim|temporaire/.test(t)) return 'Intérim';
  return type || 'Emploi';
}

async function jget(url, init) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function adzuna(env) {
  if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) return { skip: 'clé absente' };
  const out = [];
  for (const q of QUERIES) {
    const u = 'https://api.adzuna.com/v1/api/jobs/fr/search/1?app_id=' + encodeURIComponent(env.ADZUNA_APP_ID) + '&app_key=' + encodeURIComponent(env.ADZUNA_APP_KEY)
      + '&results_per_page=50&sort_by=date&content-type=application/json&what=' + encodeURIComponent(q);
    const d = await jget(u);
    for (const r of d.results || []) {
      const t = clean(r.title), cat = r.category && r.category.label || '';
      out.push({ id: 'az' + r.id, t, e: clean(r.company && r.company.display_name), v: clean(r.location && r.location.display_name),
        c: contrat(t + ' ' + clean(r.description).slice(0, 200), r.contract_type === 'permanent' ? 'CDI' : r.contract_type === 'contract' ? 'CDD' : '', ''),
        d: domOf(t + ' ' + cat + ' ' + clean(r.description)), dt: String(r.created || '').slice(0, 10), u: r.redirect_url, src: 'Adzuna', g: pt(+r.longitude, +r.latitude), ar: ((r.location && r.location.area) || []).slice(1).map(clean), _s: t + ' ' + cat + ' ' + (r.company && r.company.display_name || '') });
    }
  }
  return { items: out };
}

async function franceTravail(env) {
  if (!env.FT_CLIENT_ID || !env.FT_CLIENT_SECRET) return { skip: 'clé absente' };
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: env.FT_CLIENT_ID, client_secret: env.FT_CLIENT_SECRET, scope: 'api_offresdemploiv2 o2dsoffre' });
  const tk = await jget('https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const out = [];
  for (const q of QUERIES) {
    const r = await fetch('https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?range=0-99&sort=1&motsCles=' + encodeURIComponent(q), { headers: { Authorization: 'Bearer ' + tk.access_token, Accept: 'application/json' } });
    if (r.status === 204) continue;
    if (!r.ok && r.status !== 206) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    for (const o of d.resultats || []) {
      const t = clean(o.intitule);
      out.push({ id: 'ft' + o.id, t, e: clean(o.entreprise && o.entreprise.nom) || 'Entreprise non précisée', v: clean((o.lieuTravail && o.lieuTravail.libelle || '').replace(/^\d+\s*-\s*/, '')),
        c: contrat(t, o.typeContrat, o.natureContrat), d: domOf(t + ' ' + clean(o.secteurActiviteLibelle) + ' ' + clean(o.description)), dt: String(o.dateCreation || '').slice(0, 10),
        u: (o.origineOffre && o.origineOffre.urlOrigine) || ('https://candidat.francetravail.fr/offres/recherche/detail/' + o.id), src: 'France Travail', _s: t + ' ' + clean(o.secteurActiviteLibelle) });
    }
  }
  return { items: out };
}

async function bonneAlternance(env) {
  if (!env.LBA_TOKEN) return { skip: 'clé absente' };
  const d = await jget('https://api.apprentissage.beta.gouv.fr/api/job/v1/search?romes=' + ROMES + '&caller=tsagro-france', { headers: { Authorization: 'Bearer ' + env.LBA_TOKEN, Accept: 'application/json' } });
  const out = [];
  for (const j of d.jobs || []) {
    const id = j.identifier && (j.identifier.id || j.identifier.partner_job_id); const of = j.offer || {}, w = j.workplace || {};
    const t = clean(of.title); if (!t) continue;
    const ad = w.location && (w.location.address || w.location.label) || '';
    const gp = w.location && w.location.geopoint; const co = gp && (Array.isArray(gp) ? gp : gp.coordinates);
    const ville = clean(String(ad).replace(/^.*\b\d{5}\s*/, ''));
    out.push({ id: 'lba' + id, t, e: clean(w.name) || 'Entreprise non précisée', v: ville, c: 'Alternance', d: domOf(t + ' ' + clean(of.description)),
      dt: String(of.publication && of.publication.creation || '').slice(0, 10), u: (j.apply && j.apply.url) || ('https://labonnealternance.apprentissage.beta.gouv.fr/recherche-apprentissage?romes=' + ROMES), src: 'La bonne alternance', g: co ? pt(+co[0], +co[1]) : undefined, _s: t });
  }
  return { items: out };
}

async function refresh(env) {
  const meta = {}, all = [];
  for (const [nom, fn] of [['Adzuna', adzuna], ['France Travail', franceTravail], ['La bonne alternance', bonneAlternance]]) {
    try { const r = await fn(env); if (r.skip) meta[nom] = r.skip; else { meta[nom] = r.items.length + ' offres'; all.push(...r.items); } }
    catch (e) { meta[nom] = 'erreur : ' + e.message; }
  }
  const seen = {}, out = [];
  for (const o of all) {
    if (!o.t || !o.u) continue;
    if (!REL.test(o._s || o.t) || EXCL.test(o.t)) continue;
    if (/^stage$/i.test(o.e)) o.e = 'Entreprise non précisée';
    if (!o.e) o.e = 'Entreprise non précisée';
    const k = norm(o.t + '|' + o.e + '|' + o.v);
    if (seen[k]) continue; seen[k] = 1; delete o._s; out.push(o);
  }
  out.sort((a, b) => String(b.dt).localeCompare(String(a.dt)));
  const items = out.slice(0, MAX);
  // si toutes les sources échouent, on garde l'ancienne liste
  if (!items.length && !Object.values(meta).some(m => /offres/.test(m))) { await env.TEMOIGNAGES.put('offres:meta', JSON.stringify({ ts: Date.now(), meta })); return null; }
  await env.TEMOIGNAGES.put('offres:data', JSON.stringify(items));
  await env.TEMOIGNAGES.put('offres:meta', JSON.stringify({ ts: Date.now(), meta }));
  return items;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const force = new URL(request.url).searchParams.get('refresh') === '1';
  let items = await env.TEMOIGNAGES.get('offres:data', 'json');
  let m = await env.TEMOIGNAGES.get('offres:meta', 'json');
  const age = m ? Date.now() - m.ts : Infinity;
  const vide = !items || !items.length;
  // forcer = 1 minute ; liste vide ou sources en échec = on réessaie au bout de 10 minutes ; sinon une fois par jour
  const ttl = force ? 60 * 1000 : vide ? 10 * 60 * 1000 : DAY;
  if (age > ttl && !(await env.TEMOIGNAGES.get('offres:lock'))) {
    await env.TEMOIGNAGES.put('offres:lock', '1', { expirationTtl: 120 });
    const job = refresh(env).catch(() => null);
    if (!items) { const r = await job; if (r) items = r; m = await env.TEMOIGNAGES.get('offres:meta', 'json'); } else if (waitUntil) waitUntil(job);
  }
  return new Response(JSON.stringify({ items: items || [], sources: (m && m.meta) || {}, maj: m ? m.ts : null }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }
  });
}
