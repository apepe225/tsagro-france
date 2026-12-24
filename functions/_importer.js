import { KOBO } from './_kobo.js';

// Quand un témoignage est rattaché à un compte, on recopie dans le profil ce qui y figure déjà
// (photo, poste, école, ville…). On ne remplit que les champs vides, une seule fois par fiche,
// et la visibilité du profil n'est pas modifiée. Renvoie true si le compte a changé (à enregistrer).
export async function importerFiche(env, u) {
  if (!u || !u.tid || String(u.imp || '') === String(u.tid)) return false;
  const rec = await env.TEMOIGNAGES.get('s:' + u.tid, 'json');
  if (!rec) return false;
  const txt = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const poste = txt(rec.poste, 120), ecole = txt(rec.s, 120), formation = txt(rec.par, 120), ville = txt(rec.res, 60);
  let complet = true;

  if (!u.ph) {
    try {
      let bin = await env.TEMOIGNAGES.get('p:' + u.tid, 'arrayBuffer');
      if (!bin && rec._att && rec.photo) {
        const url = rec._att.indexOf('http') === 0 ? rec._att : KOBO + rec._att;
        const img = await fetch(url, { headers: { Authorization: 'Token ' + env.KOBO_TOKEN } });
        if (img.ok) bin = await img.arrayBuffer(); else complet = false;
      }
      if (bin && bin.byteLength && bin.byteLength < 8e6) { await env.TEMOIGNAGES.put('up:' + u.email, bin); u.ph = Date.now(); }
    } catch (e) { complet = false; }
  }

  if (!u.nom && rec.n) u.nom = txt(rec.n, 80);
  if (!u.titre && poste) u.titre = poste;
  const par = Array.isArray(u.par) ? u.par.slice() : [];
  const etape = (k, t, o, v) => ({ k, a: '', b: '', t, o, v, p: '', c: '', x: [] });
  if (poste && !par.some(e => e.k === 'x')) par.push(etape('x', poste, '', ''));
  if ((ecole || formation) && !par.some(e => e.k === 'f')) par.push(etape('f', formation, ecole, txt(rec.v, 60)));
  u.par = par.slice(0, 24);
  if (ville && !(u.arr && u.arr.vi)) u.arr = { ...(u.arr || {}), vi: ville };
  if (!u.g && (rec.g === 'f' || rec.g === 'h')) u.g = rec.g;
  const doms = (Array.isArray(rec.doms) ? rec.doms : []).map(d => txt(d, 50)).filter(d => d && d !== 'Autres').slice(0, 12);
  const tags = u.tags || { sk: [], lg: [], dm: [] };
  if (doms.length && !(tags.dm || []).length) u.tags = { ...tags, dm: doms };

  if (complet) u.imp = u.tid;
  return true;
}
