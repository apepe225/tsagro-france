// Offres de stage / alternance / emploi : agrège Adzuna, France Travail et La bonne alternance.
// Les offres sont rangées dans le KV et rafraîchies au plus une fois par jour, quand quelqu'un ouvre la page
// (aucun appel aux services à chaque visite). Chaque source est facultative : sans clé, elle est ignorée.
// Variables (Cloudflare, à créer par le propriétaire) : ADZUNA_APP_ID, ADZUNA_APP_KEY, FT_CLIENT_ID, FT_CLIENT_SECRET, LBA_TOKEN

import { ENTREPRISES, CARRIERES } from '../_entreprises.js';

const DAY = 24 * 3600 * 1000;
const MAX = 600;
const QUERIES = ['agronome', 'agronomie', 'agroalimentaire', 'technicien agricole', 'qualité agroalimentaire', 'production végétale', 'semences', 'supply chain agroalimentaire'];
// codes ROME proches du parcours TSA (La bonne alternance : 20 maximum)
const ROMES = 'A1301,A1302,A1303,A1411,A1412,A1413,A1414,A1416,A1101,H1502,H1506,H2102,N1301';
const REL = /agr[oi]|aliment|végétal|vegetal|élevage|elevage|semence|cultur|vit[ic]|horti|maraîch|phyto|viande|laiti|boulang|brasser|céréal|cereal|fruit|légume|vigne|vin\b|oléagin|sucre|plant|sol\b|agri/i;

// intitulés sans rapport avec le parcours TSA (mécanique, manutention, RH, etc.)
const EXCL = /mécanicien|mecanicien|\bSAV\b|maintenance|pneumatique|chauffeur|conducteur|ouvrier|ouvrière|agent (polyvalent|de propreté)|propreté|soigneur|tuyauteur|comptable|ressources humaines|talent acquisition|\bRH\b|vendeur|vendeuse|démonstrateur|formateur|aide[- ]technicien|préparateur|manutention|cariste|banc|bancaire|finance|abattoir|boucher|caissier/i;

const MAXAGE = 21 * DAY; // une offre disparaît 3 semaines après sa publication
const fresh = o => { const t = Date.parse(o.dt); return isFinite(t) && Date.now() - t <= MAXAGE && t - Date.now() < 2 * DAY; };

// niveau visé : bac+4 minimum. Les services ne donnent pas le diplôme de façon fiable : on lit l'intitulé et l'extrait d'annonce.
const HIGH = /bac ?\+ ?[45]\b|\bm[12]\b|master|ing[ée]nieur|doctora|\bthèse\b|\bthese\b/i;
const NEG = /\b(cap|bep|bts|bac pro|dut|but)\b|bac ?\+ ?[23]\b|technicien|technicienne|op[ée]rat(eur|rice)|\bagent\b|employ[ée]|agriculteur|agricultrice|assistant(e)? (technique|administratif|commercial)|technico[- ]commercial|conseiller (vendeur|commercial)|chef de culture|ouvrier|apprenti agricole/i;
const POS = /responsable|chef de (projet|produit|service|secteur|mission|groupe)|charg[ée](e)? (de|d')|consultant|manager|directeur|directrice|acheteur|acheteuse|analyste|data|r&d|recherche|expert|coordinat|approvisionneur|planificat|qualiticien|r[ée]f[ée]rent|conseiller|stagiaire|stage\b/i;
// flux carrières : on a l'annonce entière, on cherche le diplôme demandé
const DIPL = /bac\s*\+\s*[45]\b|\bm2\b|master (2|en |de |ou )|dipl[oô]m[ée]e? d.ing[ée]nieur|[ée]coles? d.ing[ée]nieurs?|formation (d.)?ing[ée]nieur|cursus ing[ée]nieur|\bdoctorat\b/i;
const BAS = /bac\s*\+\s*[23]\b|\b[Bb]ac [Pp]ro\b|\bBTS\b|\bBUT\b|\bDUT\b|\bCAP\b|\bBEP\b/;
function niveauFlux(t, c, txt, niveau) {
  if (niveau) return /bac\s*\+\s*[45]|doctorat|master/i.test(niveau);   // niveau indiqué par l'entreprise
  if (NEG.test(t)) return false;
  if (DIPL.test(t + ' ' + txt)) return true;
  if (BAS.test(txt)) return false;
  return POS.test(t) || c === 'Stage' || c === 'Alternance';
}
function niveauOk(o) {
  if ('_nv' in o) return o._nv;
  if (o._dp) return o._dp >= 7;                 // niveau européen 7 = bac+5 (quand La bonne alternance le donne)
  const t = o.t || '', ext = t + ' ' + (o._d || '');
  if (HIGH.test(ext)) return true;
  if (NEG.test(t)) return false;
  if (POS.test(t)) return true;
  return o.c === 'Stage' || o.c === 'Alternance'; // sans indice : on garde seulement stages et alternances
}

const norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const r3 = x => Math.round(x * 1000) / 1000;
const pt = (lon, lat) => (isFinite(lon) && isFinite(lat) && lon && lat) ? [r3(lon), r3(lat)] : undefined;
const clean = x => String(x || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const DOMS = [
  ['Productions végétales', /végétal|vegetal|cultur|semence|céréal|cereal|maraîch|horti|vigne|viticol|fruit|légume|phyto|grandes cultures|agronom|sol\b|engrais/gi],
  ['Productions animales', /élevage|elevage|animal|bovin|porcin|volaille|laiti|avicol|nutrition animale|aquacul/gi],
  ['Agroalimentaire', /agroalimentaire|agro-alimentaire|aliment|industrie alimentaire|production alimentaire|boulang|viande|brasser|boisson|laiterie|fromag|biscuit|conserv/gi],
  ['Qualité et sécurité', /qualité|qualite|sécurité alimentaire|hygiène|haccp|réglementaire|reglementaire|conformité|audit|certification|\bhse\b|\bqhse\b/gi],
  ['R&D et innovation', /\br&d\b|recherche|innovation|développement produit|nouveaux produits|formulation|laboratoire|ingrédient|procédé|process/gi],
  ['Supply chain et achats', /supply|logisti|achat|approvision|planification|transport|sourcing|procurement|demand planning/gi],
  ['Marketing et communication', /marketing|communication|marque|brand|chef de produit|trade|community|digital|réseaux sociaux|contenu|\bcrm\b|packaging/gi],
  ['Commercial et vente', /commercial|vente|business developer|développement commercial|key account|grands comptes|key-account|account manager|export|category manager|\bkam\b|technico/gi],
  ['Data et digital', /\bdata\b|donnée|analyste|\bbi\b|power bi|\bit\b|informatique|\bsap\b|\berp\b|digital|numérique|intelligence artificielle|\bia\b|\bsi\b/gi],
  ['Production et industrie', /production|usine|industriel|fabrication|maintenance|amélioration continue|lean|méthodes|atelier|\bhse\b|performance industrielle/gi],
  ['Finance, RH et gestion', /financ|comptab|contrôle de gestion|controle de gestion|\brh\b|ressources humaines|paie|juridique|gestion|trésorerie|audit/gi],
  ['Conseil', /conseil|consultant|stratégie|strategy|transformation|conduite du changement/gi],
];
const cnt = (t, re) => (String(t).match(re) || []).length;
// le domaine le plus présent : l'intitulé compte triple, le reste de l'annonce une fois
const domOf = (title, body) => {
  let best = '', top = 0;
  for (const [n, re] of DOMS) { const sc = cnt(title, re) * 3 + cnt(body || '', re); if (sc > top) { top = sc; best = n; } }
  return best;
};
const DOMN = DOMS.map(x => x[0]);

// durée et rémunération lues dans le texte de l'annonce
function duree(txt) {
  const t = String(txt || '').replace(/ /g, ' ');
  let m = /(\d{1,2})\s*(?:à|a|-|–|et)\s*(\d{1,2})\s*mois/i.exec(t); if (m) return m[1] + ' à ' + m[2] + ' mois';
  m = /(\d{1,2})\s*(?:mois|months)\b/i.exec(t); if (m && +m[1] >= 1 && +m[1] <= 36) return m[1] + ' mois';
  m = /(\d)\s*(?:ans?|years?)\b/i.exec(t.replace(/\d+\s*ans? d'exp[^.]*/gi, '')); if (m && /alternan|apprentissage|contrat/i.test(t) && +m[1] <= 3) return m[1] + (+m[1] > 1 ? ' ans' : ' an');
  return '';
}
function salaire(txt) {
  const t = String(txt || '').replace(/ /g, ' ');
  const per = x => /mois|month|mensuel/i.test(x) ? '/mois' : /\ban\b|annuel|year|annum/i.test(x) ? '/an' : /heure|hour/i.test(x) ? '/h' : '';
  let m = /(\d[\d \.]{2,7})\s*(?:€|euros?)?\s*(?:à|-|–|et)\s*(\d[\d \.]{2,7})\s*(?:€|euros?|k€)\s*(?:brut|net)?\s*(?:\/|par|sur)?\s*(mois|an|ans|année|annuel|heure|h)?/i.exec(t);
  if (m) { const a = +m[1].replace(/[ .]/g, ''), b = +m[2].replace(/[ .]/g, ''); if (a >= 300 && b >= a && b <= 300000) return a.toLocaleString('fr-FR') + ' à ' + b.toLocaleString('fr-FR') + ' €' + per(m[3] || t.slice(m.index, m.index + 80)); }
  m = /(\d[\d \.]{2,6})\s*(?:€|euros?)\s*(?:brut|net)?\s*(?:\/|par|sur)?\s*(mois|an|année|annuel|heure|h)?/i.exec(t);
  if (m) { const a = +m[1].replace(/[ .]/g, ''); if (a >= 300 && a <= 300000) return a.toLocaleString('fr-FR') + ' €' + per(m[2] || t.slice(m.index, m.index + 60)); }
  m = /(\d{2,3})\s*k\s*€/i.exec(t); if (m) return m[1] + ' k€/an';
  return '';
}
function sal$(v, cur) {   // schema.org baseSalary
  if (!v) return ''; const val = v.value || v, mn = val.minValue, mx = val.maxValue, one = val.value, u = String(val.unitText || '').toUpperCase();
  const per = u === 'MONTH' ? '/mois' : u === 'YEAR' ? '/an' : u === 'HOUR' ? '/h' : u === 'WEEK' ? '/sem.' : '';
  const f = n => (+n).toLocaleString('fr-FR'), c = !cur || cur === 'EUR' ? ' €' : ' ' + cur;
  if (mn && mx && +mn !== +mx) return f(mn) + ' à ' + f(mx) + c + per;
  const x = one || mn || mx; return x && isFinite(+x) ? f(x) + c + per : '';
}

function contrat(titre, type, nature) {
  const t = norm(titre + ' ' + (type || '') + ' ' + (nature || ''));
  if (/apprentissage|professionnalisation|alternance|alternant/.test(t)) return 'Alternance';
  if (/\bstage\b|stagiaire|\bstagiaires\b/.test(t)) return 'Stage';
  if (/duree indeterminee/.test(t)) return 'CDI';
  if (/duree determinee/.test(t)) return 'CDD';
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
        d: domOf(t + ' ' + cat + ' ' + clean(r.description)), dt: String(r.created || '').slice(0, 10), u: r.redirect_url, src: 'Adzuna', s: r.salary_min ? (+r.salary_min >= 1000 && +r.salary_max > +r.salary_min ? Math.round(r.salary_min).toLocaleString('fr-FR') + ' à ' + Math.round(r.salary_max).toLocaleString('fr-FR') + ' €/an' : '') : '', _d: clean(r.description).slice(0, 400), g: pt(+r.longitude, +r.latitude), ar: ((r.location && r.location.area) || []).slice(1).map(clean), _s: t + ' ' + cat + ' ' + (r.company && r.company.display_name || '') });
    }
  }
  return { items: out };
}

// Offres d'une tranche d'entreprises (rotation quotidienne pour rester sous le quota gratuit d'Adzuna)
const PAR_JOUR = 12;
async function adzunaEntreprises(env, noms) {
  if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) return { skip: 'clé absente' };
  const out = [];
  for (const nom of noms) {
    try {
      const u = 'https://api.adzuna.com/v1/api/jobs/fr/search/1?app_id=' + encodeURIComponent(env.ADZUNA_APP_ID) + '&app_key=' + encodeURIComponent(env.ADZUNA_APP_KEY)
        + '&results_per_page=30&sort_by=date&content-type=application/json&company=' + encodeURIComponent(nom);
      const d = await jget(u);
      for (const r of d.results || []) {
        const emp = clean(r.company && r.company.display_name);
        if (!emp || norm(emp).indexOf(norm(nom)) < 0) continue; // on ne garde que les offres vraiment publiées par cette entreprise
        const t = clean(r.title);
        out.push({ id: 'az' + r.id, t, e: emp, v: clean(r.location && r.location.display_name),
          c: contrat(t + ' ' + clean(r.description).slice(0, 200), r.contract_type === 'permanent' ? 'CDI' : r.contract_type === 'contract' ? 'CDD' : '', ''),
          d: domOf(t + ' ' + clean(r.description)), dt: String(r.created || '').slice(0, 10), u: r.redirect_url, src: 'Adzuna', _co: 1, _d: clean(r.description).slice(0, 400),
          g: pt(+r.longitude, +r.latitude), ar: ((r.location && r.location.area) || []).slice(1).map(clean) });
      }
    } catch (e) { /* une entreprise en échec n'arrête pas les autres */ }
  }
  return { items: out };
}

// ---------- pages carrières des entreprises (API publiques des plateformes de recrutement) ----------
const FR = /france|\bFR\b|paris|lyon|marseille|toulouse|bordeaux|lille|nantes|rennes|strasbourg|montpellier|nice|grenoble|rouen|dijon|angers|reims|nancy|brest|clermont|orléans|tours|amiens|caen|le mans|saint-|île-de-france|rueil|nanterre|boulogne|levallois|courbevoie/i;
function posted(txt) {            // « Posted Today », « Posted 5 Days Ago »…
  const t = String(txt || '').toLowerCase(); if (/today|aujourd/.test(t)) return new Date().toISOString().slice(0, 10); if (/yesterday|hier/.test(t)) return new Date(Date.now() - DAY).toISOString().slice(0, 10);
  const m = /(\d+)\+?\s*(day|jour)/.exec(t); if (m && !/\+/.test(t)) return new Date(Date.now() - m[1] * DAY).toISOString().slice(0, 10); return '';
}
// ---------- flux RSS (Teamtailor, Talentsoft) et JSON (Recruitee) ----------
async function htxt(url) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); } finally { clearTimeout(to); }
}
const champ = (bloc, nom) => { const m = new RegExp('<' + nom + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + nom + '>').exec(bloc); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '') : ''; };
const jour = x => { const t = Date.parse(x); return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''; };
const lisible = x => decode(clean(decode(x)));
function offre(c, id, t, v, dt, u, type, txt, niveau) {
  const ct = contrat(t, type || (/\bCDI\b/.test(txt) ? 'CDI' : /\bCDD\b/.test(txt) ? 'CDD' : ''), '');
  return { id, t, e: c.n, v, c: ct, d: domOf(t, txt), dt, u, src: c.n, du: duree(txt.slice(0, 1500)) || undefined, _d: txt.slice(0, 400), _nv: niveauFlux(t, ct, txt, niveau) };
}
async function teamtailor(c) {
  const out = [];
  for (const it of (await htxt('https://' + c.host + '/jobs.rss')).split('<item>').slice(1)) {
    const dt = jour(champ(it, 'pubDate')); if (!fresh({ dt })) continue;   // on ne traite que les offres récentes
    const lieux = it.split('<tt:location>').slice(1).map(l => ({ v: lisible(champ(l, 'tt:city') || champ(l, 'tt:name')), p: lisible(champ(l, 'tt:country')) }));
    const fr = lieux.find(l => !l.p || /^(france|fr)$/i.test(l.p)); if (lieux.length && !fr) continue;
    const u = lisible(champ(it, 'link'));
    out.push(offre(c, 'tt' + (champ(it, 'guid') || u), lisible(champ(it, 'title')), fr ? fr.v : '', dt, u, '', lisible(champ(it, 'description')), ''));
  }
  return out;
}
async function talentsoft(c) {
  const out = [];
  for (const it of (await htxt('https://' + c.host + '/handlers/offerRss.ashx?LCID=1036')).split('<item>').slice(1)) {
    const dt = jour(champ(it, 'pubDate')); if (!fresh({ dt })) continue;
    const u = lisible(champ(it, 'link')), brut = decode(champ(it, 'description'));
    const cats = [...it.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map(m => lisible(m[1])).filter(Boolean);
    const type = cats.find(x => /cdi|cdd|stage|alternan|apprenti|contrat/i.test(x)) || '';
    const ville = cats.find(x => x !== type && x !== x.toUpperCase()) || '';
    const nv = /Niveau d.[ée]tudes? min[^:]*:\s*(?:<\/b>)?\s*([^<\n]+)/i.exec(brut);
    const t = lisible(champ(it, 'title')).replace(/^[\w-]*\d{2,}[\w-]*\s+-\s+/, '').replace(/^JDL-.*?-\d+\s*-\s*/, '');   // retire la référence « 2026-402 - »
    out.push(offre(c, 'ts' + c.host + (/idOffre=(\d+)/i.exec(u) || [, u])[1], t, /renseigner/i.test(ville) ? '' : ville, dt, u, type, clean(brut), nv ? nv[1] : ''));
  }
  return out;
}
async function recruitee(c) {
  const d = await hj('https://' + c.id + '.recruitee.com/api/offers/'), out = [];
  for (const j of d.offers || []) {
    const dt = String(j.published_at || j.created_at || '').slice(0, 10); if (!fresh({ dt })) continue;
    if (j.country_code && j.country_code !== 'FR') continue;
    const e = String(j.employment_type_code || '');
    const type = /intern/.test(e) ? 'Stage' : /apprentice/.test(e) ? 'Alternance' : /permanent/.test(e) ? 'CDI' : /fixed|temporary|contract/.test(e) ? 'CDD' : '';
    out.push(offre(c, 're' + (j.guid || j.id), clean(j.title), clean(j.city || (j.locations && j.locations[0] && j.locations[0].city)), dt, j.careers_url, type, lisible(String(j.description || '') + ' ' + String(j.requirements || '')), ''));
  }
  return out;
}
export async function carriere(c) {
  if (c.t === 'teamtailor' || c.t === 'talentsoft' || c.t === 'recruitee') {
    const r = await ({ teamtailor, talentsoft, recruitee })[c.t](c);
    return r.map(o => Object.assign(o, { _co: 1 }));
  }
  const out = [];
  if (c.t === 'workday') {
    const d = await hj('https://' + c.host + '/wday/cxs/' + c.tenant + '/' + c.site + '/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: 'France' }) });
    for (const j of d.jobPostings || []) { if (!FR.test(j.locationsText || '')) continue; const t = clean(j.title);
      out.push({ id: 'wd' + c.tenant + (j.bulletFields && j.bulletFields[0] || j.externalPath), t, e: c.n, v: clean(String(j.locationsText || '').replace(/^FR[- ]*/i, '')), c: contrat(t, '', ''), d: domOf(t), dt: posted(j.postedOn), u: 'https://' + c.host + '/' + c.site + j.externalPath, src: c.n }); }
  } else if (c.t === 'smartrecruiters') {
    const d = await hj('https://api.smartrecruiters.com/v1/companies/' + encodeURIComponent(c.id) + '/postings?country=fr&limit=100');
    for (const j of d.content || []) { const t = clean(j.name); const l = j.location || {};
      out.push({ id: 'sr' + j.id, t, e: c.n, v: clean(l.city), c: contrat(t, j.typeOfEmployment && j.typeOfEmployment.label, ''), d: domOf(t), dt: String(j.releasedDate || '').slice(0, 10), u: 'https://jobs.smartrecruiters.com/' + c.id + '/' + j.id, src: c.n, g: l.longitude ? pt(+l.longitude, +l.latitude) : undefined }); }
  } else if (c.t === 'greenhouse') {
    const d = await hj('https://boards-api.greenhouse.io/v1/boards/' + c.id + '/jobs');
    for (const j of d.jobs || []) { if (!FR.test(j.location && j.location.name || '')) continue; const t = clean(j.title);
      out.push({ id: 'gh' + j.id, t, e: c.n, v: clean(j.location.name), c: contrat(t, '', ''), d: domOf(t), dt: String(j.updated_at || '').slice(0, 10), u: j.absolute_url, src: c.n }); }
  } else if (c.t === 'lever') {
    const d = await hj('https://api.lever.co/v0/postings/' + c.id + '?mode=json');
    for (const j of d || []) { const cat = j.categories || {}; if (!FR.test(cat.location || '')) continue; const t = clean(j.text);
      out.push({ id: 'lv' + j.id, t, e: c.n, v: clean(cat.location), c: contrat(t, cat.commitment, ''), d: domOf(t), dt: j.createdAt ? new Date(j.createdAt).toISOString().slice(0, 10) : '', u: j.hostedUrl, src: c.n }); }
  }
  return out.map(o => Object.assign(o, { _co: 1 }));
}
async function carrieres(env, liste) {
  const out = [];
  const rap = await Promise.all(liste.map(async c => { try { const r = await carriere(c); out.push(...r); return c.n + ' ' + r.filter(niveauOk).length + '/' + r.length; } catch (e) { return c.n + ' ' + e.message; } }));
  return { items: out, rap };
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
        u: (o.origineOffre && o.origineOffre.urlOrigine) || ('https://candidat.francetravail.fr/offres/recherche/detail/' + o.id), src: 'France Travail', _d: clean(o.description).slice(0, 400), _s: t + ' ' + clean(o.secteurActiviteLibelle) });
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
      dt: String(of.publication && of.publication.creation || '').slice(0, 10), u: (j.apply && j.apply.url) || ('https://labonnealternance.apprentissage.beta.gouv.fr/recherche-apprentissage?romes=' + ROMES), src: 'La bonne alternance', _d: clean(of.description).slice(0, 400), _dp: +(of.target_diploma && (of.target_diploma.european || of.target_diploma.level)) || 0, g: co ? pt(+co[0], +co[1]) : undefined, _s: t });
  }
  return { items: out };
}

async function refresh(env) {
  const meta = {}, all = [];
  for (const [nom, fn] of [['Adzuna', adzuna], ['France Travail', franceTravail], ['La bonne alternance', bonneAlternance]]) {
    try { const r = await fn(env); if (r.skip) meta[nom] = r.skip; else { meta[nom] = r.items.length + ' offres'; all.push(...r.items); } }
    catch (e) { meta[nom] = 'erreur : ' + e.message; }
  }
  // entreprises : une tranche différente chaque jour
  try {
    const rot = +(await env.TEMOIGNAGES.get('offres:rot')) || 0, noms = [];
    for (let i = 0; i < PAR_JOUR; i++) noms.push(ENTREPRISES[(rot + i) % ENTREPRISES.length]);
    const r = await adzunaEntreprises(env, noms);
    if (r.skip) meta['Entreprises'] = r.skip; else { meta['Entreprises'] = r.items.length + ' offres (' + noms.join(', ') + ')'; all.push(...r.items); await env.TEMOIGNAGES.put('offres:rot', String((rot + PAR_JOUR) % ENTREPRISES.length)); }
  } catch (e) { meta['Entreprises'] = 'erreur : ' + e.message; }
  // pages carrières : 12 par jour, en tournant (limite de 50 appels par exécution chez Cloudflare)
  try {
    if (CARRIERES.length) {
      const rot = +(await env.TEMOIGNAGES.get('offres:rotc')) || 0, liste = [];
      for (let i = 0; i < Math.min(12, CARRIERES.length); i++) liste.push(CARRIERES[(rot + i) % CARRIERES.length]);
      const r = await carrieres(env, liste); all.push(...r.items); meta['Carrières'] = r.rap.join(' · ');
      await env.TEMOIGNAGES.put('offres:rotc', String((rot + 12) % CARRIERES.length));
    }
  } catch (e) { meta['Carrières'] = 'erreur : ' + e.message; }
  // on garde aussi les offres encore valides de la liste précédente (les entreprises tournent, la liste s'accumule)
  const prev = ((await env.TEMOIGNAGES.get('offres:data', 'json')) || []).filter(o => o && o.t && o.u && fresh(o)).map(o => Object.assign({}, o, { _prev: 1, _co: 1 }));
  all.push(...prev);
  const seen = {}, out = [];
  for (const o of all) {
    if (!o.t || !o.u) continue;
    if (!(o._co || REL.test(o._s || o.t)) || EXCL.test(o.t)) continue;
    if (!fresh(o) || !(o._prev || niveauOk(o))) continue;   // les offres déjà gardées ont passé le filtre
    if (/^stage$/i.test(o.e)) o.e = 'Entreprise non précisée';
    if (!o.e) o.e = 'Entreprise non précisée';
    const txt = o.t + ' ' + (o._d || '');
    if (!o.du) { const d = duree(txt); if (d) o.du = d; }
    if (!o.s) { const sa = salaire(txt); if (sa) o.s = sa; }
    if (!o.d) o.d = domOf(o.t, (o._d || '') + ' ' + (o._s || ''));
    if (!o.s) delete o.s;
    const k = norm(o.t + '|' + o.e + '|' + o.v);
    if (seen[k]) continue; seen[k] = 1; delete o._s; delete o._d; delete o._dp; delete o._nv; delete o._co; delete o._prev; out.push(o);
  }
  out.sort((a, b) => String(b.dt).localeCompare(String(a.dt)));
  const items = out.slice(0, MAX);
  // si toutes les sources échouent, on garde l'ancienne liste
  if (!items.length && !Object.values(meta).some(m => /offres/.test(m))) { await env.TEMOIGNAGES.put('offres:meta', JSON.stringify({ ts: Date.now(), meta })); return null; }
  await env.TEMOIGNAGES.put('offres:data', JSON.stringify(items));
  await env.TEMOIGNAGES.put('offres:meta', JSON.stringify({ ts: Date.now(), meta }));
  return items;
}

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' } });
const sha = async x => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map(b => b.toString(16).padStart(2, '0')).join('');
const urlKey = u => { try { const x = new URL(u); x.hash = ''; ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'].forEach(k => x.searchParams.delete(k)); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search).toLowerCase(); } catch (e) { return String(u); } };

export async function onRequestGet({ request, env, waitUntil }) {
  const qs = new URL(request.url).searchParams;
  // réservé à l'administrateur : /api/offres?suppr=<id>&k=<EDIT_SECRET> retire une offre (et l'empêche de revenir)
  if (qs.get('suppr')) {
    if (!env.EDIT_SECRET || qs.get('k') !== env.EDIT_SECRET) return J({ error: 'non' }, 403);
    const id = qs.get('suppr');
    const ban = (await env.TEMOIGNAGES.get('offres:ban', 'json')) || []; if (ban.indexOf(id) < 0) ban.push(id);
    await env.TEMOIGNAGES.put('offres:ban', JSON.stringify(ban.slice(-500)));
    const com = ((await env.TEMOIGNAGES.get('offres:com', 'json')) || []).filter(o => o.id !== id);
    await env.TEMOIGNAGES.put('offres:com', JSON.stringify(com));
    return J({ ok: true, retiree: id });
  }
  const force = qs.get('refresh') === '1';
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
  const ban = (await env.TEMOIGNAGES.get('offres:ban', 'json')) || [];
  const com = (await env.TEMOIGNAGES.get('offres:com', 'json')) || [];
  const tous = (items || []).concat(com).filter(o => fresh(o) && ban.indexOf(o.id) < 0)
    .sort((x, y) => String(y.dt).localeCompare(String(x.dt)));
  return J({ items: tous, sources: (m && m.meta) || {}, maj: m ? m.ts : null });
}

// ---------- ajout par un visiteur : lecture d'un lien, puis ajout ----------
const ENT = { eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', icirc: 'î', iuml: 'ï', ucirc: 'û', ugrave: 'ù', Eacute: 'É', Egrave: 'È', Agrave: 'À', Ccedil: 'Ç', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', hellip: '…', oelig: 'œ', euro: '€' };
const decode = x => String(x || '').replace(/&([A-Za-z]+);/g, (m, n) => ENT[n] || m).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/\s+/g, ' ').trim();
function meta(html, name) {
  const a = new RegExp('<meta[^>]+(?:property|name)=["\']' + name + '["\'][^>]*content=["\']([^"\']*)["\']', 'i').exec(html);
  const b = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + name + '["\']', 'i').exec(html);
  return decode((a && a[1]) || (b && b[1]) || '');
}
function jobPosting(html) {
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi; let m, found = null;
  const walk = n => { if (!n || found) return; if (Array.isArray(n)) return n.forEach(walk); if (typeof n !== 'object') return;
    const ty = [].concat(n['@type'] || []); if (ty.indexOf('JobPosting') > -1) { found = n; return; } Object.keys(n).forEach(k => walk(n[k])); };
  while ((m = re.exec(html)) && !found) { try { walk(JSON.parse(m[1].trim())); } catch (e) {} }
  return found;
}
function urlOk(u) {
  let x; try { x = new URL(u); } catch (e) { return null; }
  if (x.protocol !== 'https:' && x.protocol !== 'http:') return null;
  const h = x.hostname.toLowerCase();
  if (!h.includes('.') || /^(localhost|.*\.local|.*\.internal)$/.test(h) || /^[\d.]+$/.test(h) || h.includes(':')) return null;
  x.hash = ''; return x.toString();
}
// Lecture d'une offre unique via l'API publique de la plateforme de recrutement (plus fiable que la page HTML)
const hj = async (u, init) => { const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(u, Object.assign({ signal: ctl.signal, headers: { Accept: 'application/json' } }, init)); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(to); } };
async function lireATS(url) {
  const x = new URL(url), h = x.hostname.toLowerCase(), seg = x.pathname.split('/').filter(Boolean);
  let m;
  if ((m = /^([\w-]+)\.wd\d+\.myworkdayjobs\.com$/.exec(h))) {                       // Workday
    const tenant = m[1]; if (/^[a-z]{2}([-_][A-Za-z]{2})?$/.test(seg[0] || '')) seg.shift();
    const site = seg.shift(), i = seg.indexOf('job'); if (!site || i < 0) return null;
    const d = await hj('https://' + h + '/wday/cxs/' + tenant + '/' + site + '/job/' + seg.slice(i + 1).join('/')), j = d.jobPostingInfo || {};
    const t = clean(j.title);
    return { u: url, t, e: clean(d.hiringOrganization && d.hiringOrganization.name) || tenant, v: clean(String(j.location || '').replace(/^FR[- ]*/i, '')), c: contrat(t, j.timeType, ''), dt: String(j.startDate || '').slice(0, 10), _x: clean(decode(j.jobDescription)) };
  }
  if ((m = /^(?:job-)?boards\.greenhouse\.io$/.exec(h)) && seg[1] === 'jobs' && seg[2]) {   // Greenhouse
    const d = await hj('https://boards-api.greenhouse.io/v1/boards/' + seg[0] + '/jobs/' + seg[2].replace(/\D.*$/, '')), t = clean(d.title);
    return { u: url, t, e: clean(d.company_name) || seg[0], v: clean(d.location && d.location.name), c: contrat(t, '', ''), dt: String(d.first_published || d.updated_at || '').slice(0, 10), _x: clean(decode(d.content)) };
  }
  if (h === 'jobs.lever.co' && seg[0] && seg[1]) {                                           // Lever
    const d = await hj('https://api.lever.co/v0/postings/' + seg[0] + '/' + seg[1]), t = clean(d.text), cat = d.categories || {};
    return { u: url, t, e: seg[0], v: clean(cat.location), c: contrat(t, cat.commitment, ''), dt: d.createdAt ? new Date(d.createdAt).toISOString().slice(0, 10) : '', _x: clean(d.descriptionPlain) + ' ' + clean(d.additionalPlain) };
  }
  if ((h === 'jobs.smartrecruiters.com' || h === 'www.smartrecruiters.com') && seg[0] && seg[1]) {   // SmartRecruiters
    const d = await hj('https://api.smartrecruiters.com/v1/companies/' + seg[0] + '/postings/' + seg[1].replace(/-.*$/, '')), t = clean(d.name), l = d.location || {};
    return { u: url, t, e: clean(d.company && d.company.name) || seg[0], v: clean(l.city), c: contrat(t, d.typeOfEmployment && d.typeOfEmployment.label, ''), dt: String(d.releasedDate || '').slice(0, 10), _x: Object.values((d.jobAd && d.jobAd.sections) || {}).map(x => clean(x && x.text)).join(' ') };
  }
  return null;
}

// nom d'entreprise de secours : « Poste - Entreprise », « Poste | Entreprise », « chez Entreprise », puis le nom de domaine
function entrepriseDe(titre, host) {
  const t = String(titre || '');
  let m = /\s(?:\||–|—|-|·)\s([^|–—\-·]{2,40})$/.exec(t); if (m && !/emploi|offre|recrut|carri|job|stage|alternance/i.test(m[1])) return m[1].trim();
  m = /\b(?:chez|at)\s+([A-ZÀ-Ý][^|–—\-·,(]{1,40})/.exec(t); if (m) return m[1].trim();
  const lab = String(host || '').toLowerCase().replace(/^www\./, '').split('.');
  let n = lab.length > 2 && /^(co|com|org)$/.test(lab[lab.length - 2]) ? lab[lab.length - 3] : lab[lab.length - 2];
  if (/^(myworkdayjobs|smartrecruiters|greenhouse|lever|welcometothejungle|jobteaser|teamtailor|recruitee|workable|taleo|successfactors|talent|hellowork|apec|indeed|linkedin)$/.test(n || '')) n = lab[0];
  if (!n || /^(careers?|jobs?|recrutement|emploi|carrieres?|rejoignez-nous|talents?)$/.test(n)) n = lab[lab.length - 2];
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
}
const texteDe = html => decode(String(html).replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).slice(0, 12000);

async function lire(url) {
  let ats = null;
  try { ats = await lireATS(url); } catch (e) { /* on retombe sur la lecture de la page */ }
  if (ats && ats.t) { const x = ats._x || ''; delete ats._x; return enrichir(ats, x, ''); }
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000); let html = '';
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TSAGRO-France/1.0; +https://tsagro-france.com)', 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'fr-FR,fr;q=0.9' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (/pdf/i.test(r.headers.get('content-type') || '') || /\.pdf($|\?)/i.test(url)) {
      const buf = new Uint8Array(await r.arrayBuffer()); if (buf.length > 4 * 1024 * 1024) throw new Error('PDF trop lourd');
      let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return { pdf: btoa(bin) };
    }
    html = (await r.text()).slice(0, 700000);
  } finally { clearTimeout(to); }
  const jp = jobPosting(html), out = { u: url, t: '', e: '', v: '', c: '', dt: '', s: '', du: '', d: '' }; let corps = '';
  if (jp) {
    out.t = decode(jp.title);
    const org = jp.hiringOrganization; out.e = decode(typeof org === 'string' ? org : org && (org.name || org.legalName));
    const loc = [].concat(jp.jobLocation || [])[0], ad = loc && loc.address;
    out.v = decode(ad && (ad.addressLocality || ad.addressRegion) || (typeof ad === 'string' ? ad : '') || '');
    out.c = contrat(out.t, [].concat(jp.employmentType || []).join(' '), '');
    out.dt = String(jp.datePosted || '').slice(0, 10);
    out.s = sal$(jp.baseSalary, jp.baseSalary && jp.baseSalary.currency);
    corps = decode(String(jp.description || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, ' '));
  }
  const titrePage = meta(html, 'og:title') || decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1]);
  if (!out.t) out.t = titrePage.slice(0, 140);
  if (!out.e) out.e = meta(html, 'og:site_name') || meta(html, 'application-name') || meta(html, 'author');
  if (!out.e || /^(careers?|jobs?|emploi|recrutement|carri)/i.test(out.e)) out.e = entrepriseDe(titrePage, new URL(url).hostname) || out.e;
  if (!out.v) { const m = /(?:[Ll]ieu|[Vv]ille|[Ll]ocalisation|[Ll]ocation)\s*:?\s*([A-ZÀ-Ý][\p{L}'-]+)/u.exec(texteDe(html).slice(0, 4000)); if (m) out.v = m[1].trim(); }
  if (!corps) corps = meta(html, 'og:description') + ' ' + meta(html, 'description') + ' ' + texteDe(html);
  out.c = contrat(out.t, out.c && !/^(Stage|Alternance|CDI|CDD|Intérim)$/.test(out.c) ? '' : out.c, corps.slice(0, 1500));
  if (['Stage', 'Alternance', 'CDI', 'CDD', 'Intérim'].indexOf(out.c) < 0) out.c = 'Emploi';
  return enrichir(out, corps, titrePage);
}
// Offre lue dans un texte brut (PDF) : titre, entreprise, ville, contrat, durée, salaire, domaine
function lireTexte(texte, u) {
  const lignes = String(texte || '').split(/\n+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const plat = lignes.join(' \n ').slice(0, 30000), out = { u: u || '', t: '', e: '', v: '', c: '', dt: '', s: '', du: '', d: '' };
  const TIT = /stage|stagiaire|alternan|apprenti|ing[ée]nieur|charg[ée]|responsable|assistant|consultant|manager|analyste|chef de|technicien|acheteur|coordinat|d[ée]veloppeur|business|commercial|v\.?i\.?e\b|poste|offre/i;
  const sans = l => !/^(page \d|www\.|http|offre d.emploi$|fiche de poste$|description du poste$|missions?$|profil)/i.test(l);
  out.t = (lignes.slice(0, 15).find(l => l.length >= 8 && l.length <= 140 && TIT.test(l) && sans(l)) || lignes.find(l => l.length >= 8 && l.length <= 140 && sans(l)) || '').replace(/^(offre|poste)\s*:\s*/i, '');
  let m = /(?:entreprise|soci[ée]t[ée]|employeur|groupe|recruteur)\s*:\s*([^\n]{2,60})/i.exec(plat) || /(?:rejoignez|rejoindre|chez|recrute)\s+(?:le groupe |la soci[ée]t[ée] |l[’']entreprise )?([A-ZÀ-Ý][\wÀ-ÿ&'’. -]{1,40}?)(?=[,.!\n]| et | pour | en | afin | dans )/.exec(plat) || /\b([A-ZÀ-Ý][\wÀ-ÿ&'’-]{2,30}) (?:recrute|est à la recherche|recherche)\b/.exec(plat);
  if (m) out.e = m[1].trim().replace(/[.,;:]+$/, '');
  if (!out.e && u) { try { out.e = entrepriseDe('', new URL(u).hostname); } catch (e) {} }
  m = /(?:[Ll]ieu(?: de travail| du poste)?|[Ll]ocalisation|[Vv]ille|[Ss]ite|[Pp]oste bas[ée] [àa]|[Bb]as[ée]e? [àa]|[Ss]itu[ée]e? [àa])\s*:?\s*([A-ZÀ-Ý][\p{L}'-]+(?: (?:sur|en|-) [A-ZÀ-Ý][\p{L}'-]+)?)/u.exec(plat) || /\b\d{5}\s+([A-ZÀ-Ý][\p{L}'-]+)/u.exec(plat);
  if (m) out.v = m[1].trim();
  m = /publi[ée]e? le\s*(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/i.exec(plat); if (m) out.dt = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  out.c = contrat(out.t, /\bcdi\b/i.test(plat) ? 'CDI' : /\bcdd\b/i.test(plat) ? 'CDD' : '', plat.slice(0, 2500));
  if (['Stage', 'Alternance', 'CDI', 'CDD', 'Intérim'].indexOf(out.c) < 0) out.c = 'Emploi';
  return enrichir(out, plat, '');
}
function enrichir(o, corps, titrePage) {
  const txt = o.t + ' ' + corps;
  if (!o.du) o.du = duree(o.t + ' ' + corps.slice(0, 3000));
  if (!o.s) o.s = salaire(corps.slice(0, 6000));
  o.d = domOf(o.t, corps.slice(0, 5000));
  if (o.e) { const re = new RegExp('\\s*(?:-|\\||–|—)\\s*' + o.e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i'); o.t = o.t.replace(re, '').trim(); }
  if (o.e) o.e = o.e.replace(/\s*(?:-|\||–)\s*(?:carri[eè]res?|emplois?|recrutement|jobs?|careers?).*$/i, '').slice(0, 80);
  o.du = o.du || ''; o.s = o.s || ''; return o;
}

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => null); if (!b) return J({ error: 'requête invalide' }, 400);
  // limite par visiteur : 25 opérations par jour
  const ip = request.headers.get('CF-Connecting-IP') || 'x', rk = 'offres:rl:' + (await sha(ip)).slice(0, 20);
  const n = +(await env.TEMOIGNAGES.get(rk)) || 0;
  if (n >= 25) return J({ error: 'Trop de demandes aujourd\'hui. Réessaie demain.' }, 429);
  await env.TEMOIGNAGES.put(rk, String(n + 1), { expirationTtl: 86400 });
  if (b.action === 'analyser') {
    const texte = String(b.texte || '').slice(0, 60000); if (texte.trim().length < 30) return J({ error: 'Ce PDF ne contient pas de texte lisible (scan ou image). Remplis les champs à la main.' }, 400);
    return J({ ok: true, offre: lireTexte(texte, urlOk(String(b.u || '').trim()) || '') });
  }
  const pdfB64 = b.action === 'ajouter' && typeof b.pdf === 'string' ? b.pdf : '';
  const u = urlOk(String(b.u || '').trim());
  if (!u && !pdfB64) return J({ error: 'Ce lien n\'est pas valide.' }, 400);

  if (b.action === 'lire') {
    if (/(^|\.)(linkedin|indeed|glassdoor)\./i.test(new URL(u).hostname)) {
      return J({ ok: true, offre: { u, t: '', e: '', v: '', c: '', dt: '' }, note: 'LinkedIn, Indeed et Glassdoor bloquent la lecture automatique. Colle plutôt le lien de l\'offre sur le site de l\'entreprise, ou remplis les champs à la main.' });
    }
    try { const r = await lire(u); return r.pdf ? J({ ok: true, pdf: r.pdf, offre: { u } }) : J({ ok: true, offre: r }); }
    catch (e) { return J({ ok: true, offre: { u, t: '', e: '', v: '', c: '', dt: '' }, note: 'Le site n\'a pas permis la lecture automatique : remplis les champs à la main.' }); }
  }

  if (b.action === 'ajouter') {
    const o = b.offre || {};
    if (u && u.indexOf('https://') !== 0) return J({ error: 'Seuls les liens https sont acceptés.' }, 400);
    // PDF facultatif : 5 Mo maximum, doit être un vrai PDF
    let pdfBytes = null;
    if (pdfB64) {
      if (pdfB64.length > 7200000) return J({ error: 'Ce PDF est trop lourd (5 Mo maximum).' }, 413);
      try { const bin = atob(pdfB64); pdfBytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) pdfBytes[i] = bin.charCodeAt(i); }
      catch (e) { return J({ error: 'Le PDF est illisible.' }, 400); }
      if (pdfBytes.length > 5 * 1024 * 1024) return J({ error: 'Ce PDF est trop lourd (5 Mo maximum).' }, 413);
      if (String.fromCharCode(pdfBytes[0], pdfBytes[1], pdfBytes[2], pdfBytes[3], pdfBytes[4]) !== '%PDF-') return J({ error: 'Ce fichier n\'est pas un PDF.' }, 400);
    }
    const t = clean(o.t).slice(0, 140), e = clean(o.e).slice(0, 80) || 'Entreprise non précisée', v = clean(o.v).slice(0, 80);
    const c = ['Stage', 'Alternance', 'CDI', 'CDD', 'Emploi'].indexOf(o.c) > -1 ? o.c : 'Emploi';
    if (t.length < 5) return J({ error: 'Indique l\'intitulé du poste.' }, 400);
    if (EXCL.test(t)) return J({ error: 'Cette offre ne semble pas correspondre au parcours (niveau bac+4 minimum, domaine agro).' }, 400);
    let dt = String(o.dt || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || !fresh({ dt })) dt = new Date().toISOString().slice(0, 10);
    const key = u ? urlKey(u) : '', id = 'com' + (await sha(u ? key : 'pdf:' + pdfB64)).slice(0, 12);
    const auto = (await env.TEMOIGNAGES.get('offres:data', 'json')) || [];
    const com = (await env.TEMOIGNAGES.get('offres:com', 'json')) || [];
    if (auto.concat(com).some(x => (key && urlKey(x.u) === key) || x.id === id)) return J({ error: 'Cette offre est déjà dans la liste.' }, 409);
    const du = clean(o.du).slice(0, 30), sa = clean(o.s).slice(0, 40), d = DOMN.indexOf(o.d) > -1 ? o.d : domOf(t);
    const pdfUrl = '/api/offre-pdf?id=' + id;
    const item = { id, t, e, v, c, d, dt, u: u || pdfUrl, src: 'Communauté' }; if (du) item.du = du; if (sa) item.s = sa;
    if (pdfBytes) { await env.TEMOIGNAGES.put('offres:pdf:' + id, pdfBytes.buffer, { expirationTtl: 26 * 86400 }); item.pdf = pdfUrl; }
    await env.TEMOIGNAGES.put('offres:com', JSON.stringify(com.concat(item).filter(fresh).slice(-300)));
    return J({ ok: true, offre: item });
  }
  return J({ error: 'action inconnue' }, 400);
}
