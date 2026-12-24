import { codeOk, mailCodeOk, sendMailCode } from '../_kobo.js';
import { importerFiche } from '../_importer.js';
import { currentUser, sign } from '../_session.js';

const FIELDS = { q: 400, par: 600, dif: 1200, con: 1200 };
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
  if (b.action === 'send') {
    let mail = rec && rec._e;
    if (stat) { try { mail = String(JSON.parse(env.EDIT_EMAILS || '{}')[raw] || '').trim().toLowerCase(); } catch (e) { mail = ''; } if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) mail = ''; } // fiches écrites dans le site : adresses dans la variable EDIT_EMAILS (JSON {"st-…":"mail"}), jamais dans le code
    if (!mail) return J({ ok: false, err: 'pas d’e-mail' }, 404);
    if (await env.TEMOIGNAGES.get('r:' + id)) return J({ ok: false, err: 'patiente une minute' }, 429);
    await env.TEMOIGNAGES.put('r:' + id, '1', { expirationTtl: 60 });
    const e = await sendMailCode(env, id, mail);
    if (e) return J({ ok: false, err: 'envoi impossible' }, 502);
    const [u, d] = mail.split('@');
    return J({ ok: true, to: u.slice(0, 2) + '***@' + d });
  }
  // connecté avec l'adresse de la fiche : pas besoin de code
  let viaSession = false;
  if (b.session) {
    const u = await currentUser(env, request);
    let m = rec && rec._e;
    if (stat) { try { m = String(JSON.parse(env.EDIT_EMAILS || '{}')[raw] || '').trim().toLowerCase(); } catch (e) { m = ''; } }
    viaSession = !!(u && m && String(m).toLowerCase() === u.email);
  }
  if (!viaSession && ((!stat && !rec) || !((await codeOk(env, rec, id, b.code)) || (await mailCodeOk(env, id, b.code))))) return J({ ok: false, err: 'code incorrect' }, 403);
  if (b.action === 'claim') {
    // revendication : le code prouve que la fiche est la sienne, même sans compte ; on rattache tout de suite si connecté, sinon on remet un jeton valable 30 jours
    if (stat) return J({ ok: false, err: 'fiche non rattachable' }, 400);
    const u = await currentUser(env, request);
    if (u) {
      if (u.tid && String(u.tid) !== String(id)) return J({ ok: false, err: 'Tu as déjà un témoignage lié à ton compte.' }, 409);
      u.tid = id; await importerFiche(env, u); await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); await env.TEMOIGNAGES.put('lk:' + id, '1');
      return J({ ok: true, linked: true });
    }
    return J({ ok: true, token: await sign(env, { c: id, exp: Date.now() + 30 * 864e5 }) });
  }
  const cur = (await env.TEMOIGNAGES.get('o:' + id, 'json')) || {};
  const base = rec || {};
  if (!b.patch) return J({ ok: true, f: { q: cur.q != null ? cur.q : base.q, par: cur.par != null ? cur.par : base.par, dif: cur.dif != null ? cur.dif : base.dif, con: cur.con != null ? cur.con : base.con } });
  const next = { ...cur };
  // photo (fiches du questionnaire seulement) : JPEG réduit par le navigateur, 700 Ko maximum
  if (!stat && typeof b.patch.photo === 'string' && b.patch.photo) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(b.patch.photo);
    let bin = null; try { bin = m && Uint8Array.from(atob(m[1]), c => c.charCodeAt(0)); } catch (e) {}
    if (!bin || bin.length > 700000 || bin[0] !== 0xFF || bin[1] !== 0xD8 || bin[2] !== 0xFF) return J({ ok: false, err: 'photo invalide' }, 400);
    await env.TEMOIGNAGES.put('p:' + id, bin);
    next.ph = Date.now();
  }
  for (const k of Object.keys(FIELDS)) if (typeof b.patch[k] === 'string') next[k] = b.patch[k].trim().slice(0, FIELDS[k]);
  next.ts = new Date().toISOString();
  await env.TEMOIGNAGES.put('o:' + id, JSON.stringify(next));
  await env.TEMOIGNAGES.delete('c:' + id);
  return J({ ok: true });
}
