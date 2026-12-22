import { currentUser, isAdmin } from '../_session.js';
const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

async function keys(env, prefix) {
  const out = []; let cursor;
  do { const l = await env.TEMOIGNAGES.list({ prefix, cursor }); out.push(...l.keys); cursor = l.list_complete ? null : l.cursor; } while (cursor);
  return out;
}
async function guard(env, request) {
  const u = env.SESSION_SECRET ? await currentUser(env, request) : null;
  if (!u) return { res: J({ ok: false, err: 'non connecté' }, 401) };
  if (!isAdmin(env, u)) return { res: J({ ok: false, err: 'accès réservé' }, 403) };
  return { u };
}

export async function onRequestGet({ request, env }) {
  const g = await guard(env, request); if (g.res) return g.res;
  const fb = (await keys(env, 'fb:')).slice(-200).reverse();
  const retours = (await Promise.all(fb.map(k => env.TEMOIGNAGES.get(k.name, 'json')))).filter(Boolean);
  const connexions = (await keys(env, 'vu:')).map(k => ({ mail: k.name.slice(3), nom: (k.metadata || {}).n || '', t: (k.metadata || {}).t || 0 })).sort((a, b) => b.t - a.t);
  const journal = (await env.TEMOIGNAGES.get('adlog', 'json')) || [];
  return J({ ok: true, moi: g.u.email, retours, total: connexions.length, connexions: connexions.slice(0, 100), journal });
}

export async function onRequestPost({ request, env }) {
  // le cookie est en SameSite=Lax ; on exige en plus du JSON venant du site lui-même
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return J({ ok: false, err: 'origine refusée' }, 403);
  const g = await guard(env, request); if (g.res) return g.res;
  let b; try { b = await request.json(); } catch (e) { return J({ ok: false, err: 'requête invalide' }, 400); }
  const k = 'fb:' + String(b.id || '').replace(/[^a-z0-9-]/g, '');
  const rec = await env.TEMOIGNAGES.get(k, 'json');
  if (!rec) return J({ ok: false, err: 'retour introuvable' }, 404);
  let action;
  if (b.action === 'statut') { rec.fait = !!b.fait; await env.TEMOIGNAGES.put(k, JSON.stringify(rec)); action = rec.fait ? 'a marqué comme traité' : 'a rouvert'; }
  else if (b.action === 'supprimer') { await env.TEMOIGNAGES.delete(k); action = 'a supprimé'; }
  else return J({ ok: false, err: 'action inconnue' }, 400);
  const log = (await env.TEMOIGNAGES.get('adlog', 'json')) || [];
  log.unshift({ t: Date.now(), qui: g.u.email, action, cible: rec.msg.slice(0, 80) });
  await env.TEMOIGNAGES.put('adlog', JSON.stringify(log.slice(0, 200)));
  return J({ ok: true });
}
