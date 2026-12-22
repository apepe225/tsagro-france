// Annuaire : profils des personnes qui ont coché « Apparaître dans l'annuaire » (nom, titre, ville, école, domaines, compétences).
// L'adresse e-mail n'est jamais renvoyée ; les messages passent par /api/compte (action « contacter »).
const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');

// coordonnées lues dans une fiche du questionnaire (une par ligne : LinkedIn, téléphone, e-mail)
const LI = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[^\s]{2,200}$/i;
const parseC = c => {
  const o = { mail: '', wa: '', li: '' };
  for (const l of String(c || '').split('\n').map(x => x.trim()).filter(Boolean)) {
    if (/linkedin\.com/i.test(l)) { const u = /^https?:/i.test(l) ? l.replace(/^http:/i, 'https:') : 'https://' + l.replace(/^\/\//, ''); if (LI.test(u)) o.li = u; }
    else if (l.includes('@')) { if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(l) && l.length <= 120) o.mail = l; }
    else if (/^[+0-9 ().-]{6,20}$/.test(l)) o.wa = l;
  }
  return o;
};
const hasC = o => !!(o && (o.mail || o.wa || o.li));
// coordonnées publiques d'un compte : celles qu'il a cochées, sinon celles de son témoignage s'il a accepté d'aider
async function ctOf(env, u) {
  const v = u.vis || {};
  if (v.coords && u.co) { const o = { mail: u.co.mail || '', wa: u.co.wa || '', li: u.co.li || '' }; if (hasC(o)) return o; }
  if (u.tid) { const r = await env.TEMOIGNAGES.get('s:' + u.tid, 'json'); if (r && r.amb && r.c) { const o = parseC(r.c); if (hasC(o)) return o; } }
  return null;
}
const kinds = o => o ? [o.mail && 'mail', o.wa && 'wa', o.li && 'li'].filter(Boolean) : [];
// fiches du questionnaire : personnes prêtes à aider qui ont donné des coordonnées et n'ont pas (encore) de compte lié
async function koboFiches(env, tids) {
  const out = []; let cursor; const keys = [];
  do { const l = await env.TEMOIGNAGES.list({ prefix: 's:', cursor }); keys.push(...l.keys.map(k => k.name)); cursor = l.list_complete ? null : l.cursor; } while (cursor && keys.length < 600);
  for (let i = 0; i < keys.length; i += 25) {
    const lot = await Promise.all(keys.slice(i, i + 25).map(async k => { const r = await env.TEMOIGNAGES.get(k, 'json'); return [r, r && r.id ? await env.TEMOIGNAGES.get('lk:' + r.id) : null]; }));
    for (const [r, lk] of lot) { if (!r || !r.amb || !r.c || lk || tids.has(String(r.id))) continue; const o = parseC(r.c); if (hasC(o)) out.push({ r, o }); }
  }
  return out;
}

// Ville : celle du profil, sinon celle de l'expérience ou de la formation en cours en France.
const villeDe = (ar, par) => {
  if (ar && (ar.vi || ar.pa)) return ar.vi || '';
  const c = (par || []).find(p => p.v && /^aujourd/i.test(p.b || '') && (!p.p || /france/i.test(p.p)));
  return c ? c.v : '';
};

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url), ix = ((await env.TEMOIGNAGES.get('ctx', 'json')) || []).slice(-400);
  const ph = url.searchParams.get('photo');
  if (ph) {
    if (/^t\d+$/.test(ph)) return Response.redirect(new URL('/api/photo/' + ph.slice(1), request.url).toString(), 302);
    for (const e of ix) if ((await hex(e)).slice(0, 20) === ph) {
      const u = await env.TEMOIGNAGES.get('u:' + e, 'json');
      if (!u || u.fr === 'n' || !(u.vis || {}).contact || !(u.vis || {}).photo) break;
      const b = await env.TEMOIGNAGES.get('up:' + e, 'arrayBuffer');
      if (b) return new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } });
    }
    return new Response('', { status: 404 });
  }
  const pid = url.searchParams.get('id');
  if (pid) {
    if (/^t\d+$/.test(pid)) {
      const id = pid.slice(1), r = await env.TEMOIGNAGES.get('s:' + id, 'json'), o = r && r.amb && r.c ? parseC(r.c) : null;
      if (!r || !hasC(o) || await env.TEMOIGNAGES.get('lk:' + id)) return J({ ok: false }, 404);
      const ov = (await env.TEMOIGNAGES.get('o:' + id, 'json')) || {};
      return J({ ok: true, p: { id: pid, g: r.g || '', nom: r.n, titre: r.poste || r.par || '', resume: '', motto: '', ville: r.res || r.v || '', rg: '', ecole: r.s || '', ph: r.photo ? 1 : 0,
        tags: { sk: [], dm: r.doms || [], lg: [] }, par: [], tm: { q: String(ov.q != null ? ov.q : r.q || ''), par: String(ov.par != null ? ov.par : r.par || ''), dif: String(ov.dif != null ? ov.dif : r.dif || ''), con: String(ov.con != null ? ov.con : r.con || '') }, conseil: '', arr: null, tid: id, ct: o } });
    }
    for (const e of ix) if ((await hex(e)).slice(0, 20) === pid) {
      const u = await env.TEMOIGNAGES.get('u:' + e, 'json');
      if (!u || u.fr === 'n' || !(u.vis || {}).contact || !u.nom) break;
      const v = u.vis || {}, t = u.tags || {}, par = u.par || [], f = par.find(p => p.k === 'f' && p.o), x = par.find(p => p.k === 'x' && (p.t || p.o)), ar = u.arr || {};
      let tm = null;
      if (u.tid) { const r = await env.TEMOIGNAGES.get('s:' + u.tid, 'json'); if (r) { const o = (await env.TEMOIGNAGES.get('o:' + u.tid, 'json')) || {}; tm = { q: String(o.q != null ? o.q : r.q || ''), par: String(o.par != null ? o.par : r.par || ''), dif: String(o.dif != null ? o.dif : r.dif || ''), con: String(o.con != null ? o.con : r.con || '') }; } }
      return J({ ok: true, p: {
        id: pid, nom: u.nom, titre: u.titre || (x ? [x.t, x.o].filter(Boolean).join(' · ') : ''), resume: u.resume || '', motto: u.motto || '',
        ville: villeDe(ar, par), rg: ar.rg || '', pa: ar.pa || '', ecole: f ? f.o : '', ph: v.photo && u.ph ? u.ph : 0,
        tags: { sk: t.sk || [], dm: t.dm || [], lg: t.lg || [] },
        par: v.parcours ? par.map(({ k, a, b, t, o, v: vi, p: pa, c }) => ({ k, a, b, t, o, v: vi, p: pa, c })) : [],
        g: u.g || '', tm, tid: tm ? u.tid : 0, ct: await ctOf(env, u),
        conseil: v.conseil ? (u.conseil || '') : '',
        arr: v.arrivee ? { an: ar.an || '', vi: ar.vi || '', cf: ar.cf || '', lg: ar.lg || '', ad: ar.ad || '', xp: ar.xp || [], xd: ar.xd || [], xf: ar.xf || [], xa: ar.xa || [] } : null
      } });
    }
    return J({ ok: false }, 404);
  }
  const out = [], tids = new Set();
  for (let i = 0; i < ix.length; i += 25) {
    const lot = await Promise.all(ix.slice(i, i + 25).map(async e => [e, await env.TEMOIGNAGES.get('u:' + e, 'json')]));
    for (const [e, u] of lot) {
      if (!u || u.fr === 'n' || !(u.vis || {}).contact || !u.nom) continue;
      const par = u.par || [], f = par.find(p => p.k === 'f' && p.o), x = par.find(p => p.k === 'x' && (p.t || p.o)), t = u.tags || {};
      out.push({ id: (await hex(e)).slice(0, 20), nom: u.nom, titre: u.titre || (x ? [x.t, x.o].filter(Boolean).join(' · ') : ''), ville: villeDe(u.arr, par), rg: (u.arr && u.arr.rg) || '', pa: (u.arr && u.arr.pa) || '', ecole: f ? f.o : '', dm: (t.dm || []).slice(0, 6), sk: (t.sk || []).slice(0, 6), ph: (u.vis || {}).photo && u.ph ? u.ph : 0, cl: kinds(await ctOf(env, u)), g: u.g || '', xa: (u.vis || {}).arrivee && u.arr && Array.isArray(u.arr.xa) ? u.arr.xa : [] });
      if (u.tid) tids.add(String(u.tid));
    }
  }
  try { for (const { r, o } of await koboFiches(env, tids)) out.push({ id: 't' + r.id, g: r.g || '', nom: r.n, titre: r.poste || r.par || '', ville: r.res || r.v || '', rg: '', pa: '', ecole: r.s || '', dm: (r.doms || []).slice(0, 6), sk: [], ph: r.photo ? 1 : 0, cl: kinds(o) }); } catch (x) {}
  out.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return J({ ok: true, profils: out });
}
