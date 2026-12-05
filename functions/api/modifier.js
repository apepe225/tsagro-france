import { codeOk } from '../_kobo.js';

const FIELDS = { q: 400, dif: 1200, con: 1200 };
// valeurs de départ des fiches statiques : fournies par le site au moment de la vérification
const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// POST { id, code, patch? } : sans patch, vérifie le code et renvoie les textes actuels ; avec patch, enregistre.
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch (e) { return J({ ok: false, err: 'requête invalide' }, 400); }
  const raw = String((b && b.id) == null ? '' : b.id);
  const stat = /^st-[a-z0-9-]{2,60}$/.test(raw);           // fiche écrite à la main dans le site
  const id = stat ? raw : parseInt(raw, 10);
  if (!id) return J({ ok: false, err: 'fiche inconnue' }, 400);
  const rec = stat ? null : await env.TEMOIGNAGES.get('s:' + id, 'json');
  // délai fixe pour freiner les essais en série
  await new Promise(r => setTimeout(r, 400));
  if ((!stat && !rec) || !(await codeOk(env, rec, id, b.code))) return J({ ok: false, err: 'code incorrect' }, 403);
  const cur = (await env.TEMOIGNAGES.get('o:' + id, 'json')) || {};
  const base = rec || {};
  if (!b.patch) return J({ ok: true, f: { q: cur.q != null ? cur.q : base.q, dif: cur.dif != null ? cur.dif : base.dif, con: cur.con != null ? cur.con : base.con } });
  const next = { ...cur };
  for (const k of Object.keys(FIELDS)) if (typeof b.patch[k] === 'string') next[k] = b.patch[k].trim().slice(0, FIELDS[k]);
  next.ts = new Date().toISOString();
  await env.TEMOIGNAGES.put('o:' + id, JSON.stringify(next));
  return J({ ok: true });
}
