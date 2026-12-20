// Annuaire : profils des personnes qui ont coché « Apparaître dans l'annuaire » (nom, titre, ville, école, domaines, compétences).
// L'adresse e-mail n'est jamais renvoyée ; les messages passent par /api/compte (action « contacter »).
const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url), ix = ((await env.TEMOIGNAGES.get('ctx', 'json')) || []).slice(-400);
  const ph = url.searchParams.get('photo');
  if (ph) {
    for (const e of ix) if ((await hex(e)).slice(0, 20) === ph) {
      const u = await env.TEMOIGNAGES.get('u:' + e, 'json');
      if (!u || !(u.vis || {}).contact || !(u.vis || {}).photo) break;
      const b = await env.TEMOIGNAGES.get('up:' + e, 'arrayBuffer');
      if (b) return new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } });
    }
    return new Response('', { status: 404 });
  }
  const pid = url.searchParams.get('id');
  if (pid) {
    for (const e of ix) if ((await hex(e)).slice(0, 20) === pid) {
      const u = await env.TEMOIGNAGES.get('u:' + e, 'json');
      if (!u || !(u.vis || {}).contact || !u.nom) break;
      const v = u.vis || {}, t = u.tags || {}, par = u.par || [], f = par.find(p => p.k === 'f' && p.o), x = par.find(p => p.k === 'x' && (p.t || p.o)), ar = u.arr || {};
      let tm = null;
      if (u.tid) { const r = await env.TEMOIGNAGES.get('s:' + u.tid, 'json'); if (r) { const o = (await env.TEMOIGNAGES.get('o:' + u.tid, 'json')) || {}; tm = { q: String(o.q != null ? o.q : r.q || ''), par: String(o.par != null ? o.par : r.par || ''), dif: String(o.dif != null ? o.dif : r.dif || ''), con: String(o.con != null ? o.con : r.con || '') }; } }
      return J({ ok: true, p: {
        id: pid, nom: u.nom, titre: u.titre || (x ? [x.t, x.o].filter(Boolean).join(' · ') : ''), resume: u.resume || '', motto: u.motto || '',
        ville: ar.vi || '', rg: ar.rg || '', ecole: f ? f.o : '', ph: v.photo && u.ph ? u.ph : 0,
        tags: { sk: t.sk || [], dm: t.dm || [], lg: t.lg || [] },
        par: v.parcours ? par.map(({ k, a, b, t, o, v: vi, p: pa, c }) => ({ k, a, b, t, o, v: vi, p: pa, c })) : [],
        tm,
        conseil: v.conseil ? (u.conseil || '') : '',
        arr: v.arrivee ? { an: ar.an || '', vi: ar.vi || '', cf: ar.cf || '', lg: ar.lg || '' } : null
      } });
    }
    return J({ ok: false }, 404);
  }
  const out = [];
  for (let i = 0; i < ix.length; i += 25) {
    const lot = await Promise.all(ix.slice(i, i + 25).map(async e => [e, await env.TEMOIGNAGES.get('u:' + e, 'json')]));
    for (const [e, u] of lot) {
      if (!u || !(u.vis || {}).contact || !u.nom) continue;
      const par = u.par || [], f = par.find(p => p.k === 'f' && p.o), x = par.find(p => p.k === 'x' && (p.t || p.o)), t = u.tags || {};
      out.push({ id: (await hex(e)).slice(0, 20), nom: u.nom, titre: u.titre || (x ? [x.t, x.o].filter(Boolean).join(' · ') : ''), ville: (u.arr && u.arr.vi) || '', rg: (u.arr && u.arr.rg) || '', pa: (u.arr && u.arr.pa) || '', ecole: f ? f.o : '', dm: (t.dm || []).slice(0, 6), sk: (t.sk || []).slice(0, 6), ph: (u.vis || {}).photo && u.ph ? u.ph : 0 });
    }
  }
  out.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return J({ ok: true, profils: out });
}
