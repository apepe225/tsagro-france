import { MAIL_RE, currentUser, getOrCreate, startSession, sessionCookie } from '../_session.js';

const J = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
const pub = u => ({ email: u.email, nom: u.nom || '', tel: u.tel || '', via: u.via || [], fav: u.fav || [], favp: u.favp || [], par: u.par || [], conseil: u.conseil || '', vis: u.vis || {}, ph: u.ph || 0, cv: u.cv || 0, motto: u.motto || '', tid: u.tid || 0 });

export async function onRequestGet({ request, env }) {
  const cfg = !!env.SESSION_SECRET;
  const u = cfg ? await currentUser(env, request) : null;
  return J({ ok: true, config: cfg, google: cfg && !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET, turnstile: (env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET) ? env.TURNSTILE_SITE_KEY : '', user: u ? pub(u) : null });
}

export async function onRequestPost({ request, env }) {
  if (!env.SESSION_SECRET) return J({ ok: false, err: 'connexion pas encore activée' }, 503);
  let b; try { b = await request.json(); } catch (e) { return J({ ok: false, err: 'requête invalide' }, 400); }
  const a = b && b.action;

  if (a === 'envoyer') {
    const mail = String(b.email || '').trim().toLowerCase();
    if (!MAIL_RE.test(mail) || mail.length > 120) return J({ ok: false, err: 'adresse invalide' }, 400);
    if (!env.BREVO_KEY || !env.MAIL_FROM) return J({ ok: false, err: 'envoi impossible' }, 503);
    // anti-robot (Cloudflare Turnstile) : actif seulement si les deux variables sont définies
    if (env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET) {
      const tok = String(b.cf || '');
      if (!tok) return J({ ok: false, err: 'vérification anti-robot manquante' }, 400);
      let v = null;
      try {
        const r0 = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: tok, remoteip: request.headers.get('CF-Connecting-IP') || '' }) });
        v = await r0.json();
      } catch (e) {}
      if (!v || !v.success) return J({ ok: false, err: 'vérification anti-robot échouée, réessaie' }, 403);
    }
    const rk = 'lr:' + await hex(mail);
    if (await env.TEMOIGNAGES.get(rk)) return J({ ok: false, err: 'patiente une minute' }, 429);
    await env.TEMOIGNAGES.put(rk, '1', { expirationTtl: 60 });
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({
      sender: { name: 'TSAGRO France', email: env.MAIL_FROM }, to: [{ email: mail }], subject: 'Ton code de connexion : ' + code,
      htmlContent: '<p>Bonjour,</p><p>Voici ton code pour te connecter à TSAGRO France :</p><p style="font-size:28px;letter-spacing:6px"><b>' + code + '</b></p><p>Il est valable 10 minutes. Si tu n\'as rien demandé, ignore ce message.</p>' }) });
    if (!r.ok) return J({ ok: false, err: 'envoi impossible' }, 502);
    await env.TEMOIGNAGES.put('lc:' + mail, JSON.stringify({ h: await hex(env.SESSION_SECRET + '|' + mail + '|' + code), n: 0 }), { expirationTtl: 600 });
    return J({ ok: true });
  }

  if (a === 'verifier') {
    const mail = String(b.email || '').trim().toLowerCase(), code = String(b.code || '').trim();
    await new Promise(r => setTimeout(r, 400));
    const rec = MAIL_RE.test(mail) ? await env.TEMOIGNAGES.get('lc:' + mail, 'json') : null;
    if (!rec || !/^\d{6}$/.test(code)) return J({ ok: false, err: 'code incorrect' }, 403);
    if (rec.n >= 5) { await env.TEMOIGNAGES.delete('lc:' + mail); return J({ ok: false, err: 'trop d’essais, redemande un code' }, 403); }
    if (rec.h !== await hex(env.SESSION_SECRET + '|' + mail + '|' + code)) {
      rec.n++; await env.TEMOIGNAGES.put('lc:' + mail, JSON.stringify(rec), { expirationTtl: 600 });
      return J({ ok: false, err: 'code incorrect' }, 403);
    }
    await env.TEMOIGNAGES.delete('lc:' + mail);
    const u = await getOrCreate(env, mail, '', 'email');
    return J({ ok: true, user: pub(u) }, 200, { 'Set-Cookie': await startSession(env, mail) });
  }

  if (a === 'sortir') return J({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });

  const u = await currentUser(env, request);
  if (!u) return J({ ok: false, err: 'non connecté' }, 401);

  if (a === 'fiches') {
    // les témoignages enregistrés avec l'adresse du compte (lecture à la demande, peu de fiches)
    const out = []; let cursor;
    do {
      const l = await env.TEMOIGNAGES.list({ prefix: 's:', cursor });
      for (const k of l.keys) {
        const r = await env.TEMOIGNAGES.get(k.name, 'json');
        if (r && r._e === u.email) out.push({ id: r.id, n: r.n });
      }
      cursor = l.list_complete ? null : l.cursor;
    } while (cursor);
    try { const em = JSON.parse(env.EDIT_EMAILS || '{}'); for (const k of Object.keys(em)) if (String(em[k]).trim().toLowerCase() === u.email) out.push({ id: k, n: '' }); } catch (e) {}
    return J({ ok: true, fiches: out });
  }
  if (a === 'fav') {
    // entreprises favorites : liste de noms rangée sur le compte (300 au plus)
    const n = String(b.n || '').trim().slice(0, 120);
    if (!n) return J({ ok: false, err: 'entreprise inconnue' }, 400);
    let l = Array.isArray(u.fav) ? u.fav.filter(x => typeof x === 'string') : [];
    l = l.filter(x => x !== n);
    if (b.on) { if (l.length >= 300) return J({ ok: false, err: 'trop de favoris' }, 400); l.push(n); }
    u.fav = l;
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, fav: l });
  }
  if (a === 'favp') {
    // pages favorites (affichées à l'accueil) : liste blanche des pages du site
    const PAGES = ['pourquoi', 'projet', 'debouches', 'procedure', 'ecoles', 'offres', 'financement', 'temoignages', 'questions', 'ambassadeurs'];
    const r = String(b.r || '');
    if (!PAGES.includes(r)) return J({ ok: false, err: 'page inconnue' }, 400);
    let l = Array.isArray(u.favp) ? u.favp.filter(x => PAGES.includes(x)) : [];
    l = l.filter(x => x !== r);
    if (b.on) l.push(r);
    u.favp = l;
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, favp: l });
  }
  if (a === 'profil') {
    // parcours en étapes, conseils, et ce qui est public (tout est privé par défaut)
    const cut = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
    u.par = (Array.isArray(b.par) ? b.par : []).slice(0, 12).map(e => ({ k: e && e.k === 'x' ? 'x' : 'f', a: cut(e && e.a, 9), b: cut(e && e.b, 9), t: cut(e && e.t, 120), o: cut(e && e.o, 120) })).filter(e => e.t || e.o);
    u.conseil = String(b.conseil || '').trim().slice(0, 1200);
    u.motto = cut(b.motto, 160);
    const v = b.vis || {};
    u.vis = { photo: v.photo === true, parcours: v.parcours === true, conseil: v.conseil === true, cover: v.cover === true };
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'photo') {
    if (b.supprimer) { await env.TEMOIGNAGES.delete('up:' + u.email); u.ph = 0; await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); return J({ ok: true, user: pub(u) }); }
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(b.photo || ''));
    let bin = null; try { bin = m && Uint8Array.from(atob(m[1]), c => c.charCodeAt(0)); } catch (e) {}
    if (!bin || bin.length > 700000 || bin[0] !== 0xFF || bin[1] !== 0xD8 || bin[2] !== 0xFF) return J({ ok: false, err: 'photo invalide' }, 400);
    await env.TEMOIGNAGES.put('up:' + u.email, bin);
    u.ph = Date.now();
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'cover') {
    if (b.supprimer) { await env.TEMOIGNAGES.delete('uc:' + u.email); u.cv = 0; await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); return J({ ok: true, user: pub(u) }); }
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(b.photo || ''));
    let bin = null; try { bin = m && Uint8Array.from(atob(m[1]), c => c.charCodeAt(0)); } catch (e) {}
    if (!bin || bin.length > 900000 || bin[0] !== 0xFF || bin[1] !== 0xD8 || bin[2] !== 0xFF) return J({ ok: false, err: 'photo invalide' }, 400);
    await env.TEMOIGNAGES.put('uc:' + u.email, bin);
    u.cv = Date.now();
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'temoignage_get') {
    const r = u.tid ? await env.TEMOIGNAGES.get('s:' + u.tid, 'json') : null;
    const o = u.tid ? (await env.TEMOIGNAGES.get('o:' + u.tid, 'json')) || {} : {};
    if (!r) return J({ ok: true, t: null });
    const f = k => (o[k] != null ? o[k] : r[k]) || '';
    return J({ ok: true, t: { n: r.n || '', r: r.r || '', s: r.s || '', v: r.v || '', q: f('q'), par: f('par'), dif: f('dif'), con: f('con'), photo: !!o.ph } });
  }
  if (a === 'temoignage_retirer') {
    if (u.tid) { await env.TEMOIGNAGES.delete('s:' + u.tid); await env.TEMOIGNAGES.delete('o:' + u.tid); await env.TEMOIGNAGES.delete('p:' + u.tid); await env.TEMOIGNAGES.delete('c:' + u.tid); u.tid = 0; await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); }
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'temoignage') {
    // témoignage publié depuis le compte (remplace le questionnaire) ; la personne accepte la publication
    if (b.ok !== true) return J({ ok: false, err: 'il faut accepter la publication' }, 400);
    const cut = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, n);
    const n = cut(b.n, 80), q = cut(b.q, 400), par = cut(b.par, 600), dif = cut(b.dif, 1200), con = cut(b.con, 1200);
    if (!n) return J({ ok: false, err: 'indique ton nom' }, 400);
    if (!q && !par && !dif && !con) return J({ ok: false, err: 'écris au moins une rubrique' }, 400);
    let id = u.tid, old = id ? await env.TEMOIGNAGES.get('s:' + id, 'json') : null;
    if (!old) { id = Date.now(); old = {}; }
    const rec = { ...old, id, ts: old.ts || new Date().toISOString(), n, r: cut(b.r, 40), s: cut(b.s, 120), v: cut(b.v, 60), res: old.res || '', q, par, dif, con, photo: '', c: '', amb: false, spec: '', sit: '', doms: [], poste: '', etype: '', _e: u.email };
    await env.TEMOIGNAGES.put('s:' + id, JSON.stringify(rec));
    await env.TEMOIGNAGES.delete('o:' + id); await env.TEMOIGNAGES.delete('c:' + id);
    if (b.photo === true) {
      const ph = await env.TEMOIGNAGES.get('up:' + u.email, 'arrayBuffer');
      if (ph) { await env.TEMOIGNAGES.put('p:' + id, ph); await env.TEMOIGNAGES.put('o:' + id, JSON.stringify({ ph: Date.now() })); }
    } else await env.TEMOIGNAGES.delete('p:' + id);
    u.tid = id; await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'maj') {
    u.nom = String(b.nom || '').trim().slice(0, 80);
    const t = String(b.tel || '').trim();
    if (t && !/^[+0-9 ().-]{6,20}$/.test(t)) return J({ ok: false, err: 'numéro invalide' }, 400);
    u.tel = t;
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'supprimer') {
    await env.TEMOIGNAGES.delete('u:' + u.email);
    await env.TEMOIGNAGES.delete('up:' + u.email);
    await env.TEMOIGNAGES.delete('uc:' + u.email);
    if (u.tid) { await env.TEMOIGNAGES.delete('s:' + u.tid); await env.TEMOIGNAGES.delete('o:' + u.tid); await env.TEMOIGNAGES.delete('p:' + u.tid); }
    return J({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  }
  return J({ ok: false, err: 'action inconnue' }, 400);
}
