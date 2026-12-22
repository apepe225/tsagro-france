import { MAIL_RE, currentUser } from '../_session.js';
const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const clean = (x, n) => String(x || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch (e) { return J({ ok: false, err: 'Requête invalide.' }, 400); }
  if (b.site) return J({ ok: true });   // champ piège rempli par les robots
  const msg = clean(b.msg, 1500), mail = clean(b.mail, 120).toLowerCase();
  const soucis = (Array.isArray(b.soucis) ? b.soucis : [b]).slice(0, 10).map(x => ({ rubrique: clean(x && x.rubrique, 60), objet: clean(x && x.objet, 90), type: x && x.type })).filter(x => x.objet);
  const type = soucis.length ? soucis[0].type : b.type;
  if (!soucis.length && msg.length < 10) return J({ ok: false, err: 'Écris au moins une phrase.' }, 400);
  if (mail && !MAIL_RE.test(mail)) return J({ ok: false, err: 'Adresse e-mail invalide.' }, 400);
  const ip = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode((env.SESSION_SECRET || '') + (request.headers.get('CF-Connecting-IP') || ''))))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
  const n = +(await env.TEMOIGNAGES.get('rr:' + ip)) || 0;
  if (n >= 5) return J({ ok: false, err: 'Tu as déjà envoyé plusieurs messages. Réessaie dans une heure.' }, 429);
  await env.TEMOIGNAGES.put('rr:' + ip, String(n + 1), { expirationTtl: 3600 });
  const u = env.SESSION_SECRET ? await currentUser(env, request) : null;
  const id = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  await env.TEMOIGNAGES.put('fb:' + id, JSON.stringify({ id, t: Date.now(), type: ['erreur', 'info', 'idee', 'donnees'].includes(type) ? type : 'idee', soucis: soucis.map(x => ({ rubrique: x.rubrique, objet: x.objet })), msg, mail: mail || (u ? u.email : ''), page: clean(b.page, 80), fait: false }));
  return J({ ok: true });
}
