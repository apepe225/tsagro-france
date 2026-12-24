import { toRecord, koboJson, UID } from '../_kobo.js';
import { importerFiche } from '../_importer.js';
import { MAIL_RE, currentUser, getOrCreate, startSession, sessionCookie, unsign, touch, isAdmin } from '../_session.js';

const J = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
const pub = u => ({ email: u.email, nom: u.nom || '', tel: u.tel || '', via: u.via || [], fav: u.fav || [], favp: u.favp || [], par: u.par || [], conseil: u.conseil || '', vis: u.vis || {}, ph: u.ph || 0, cv: u.cv || 0, fx: u.fx || {}, motto: u.motto || '', arr: u.arr || {}, titre: u.titre || '', resume: u.resume || '', tid: u.tid || 0, g: u.g || '', fr: u.fr || '', co: u.co || {}, tags: u.tags || { sk: [], lg: [], dm: [] } });

export async function onRequestGet({ request, env }) {
  const cfg = !!env.SESSION_SECRET;
  const u = cfg ? await currentUser(env, request) : null;
  if (u) await touch(env, u);
  // fiche déjà rattachée mais profil pas encore rempli (dont les revendications faites avant cette reprise)
  if (u && await importerFiche(env, u)) await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
  // ville déjà donnée dans le questionnaire : on la montre dans le profil sans la redemander
  if (u && !(u.arr && u.arr.vi)) { const qa = await env.TEMOIGNAGES.get('qa:' + u.email, 'json'); if (qa && qa.ville_res) u.arr = { ...(u.arr || {}), vi: String(qa.ville_res).trim().slice(0, 60) }; }
  return J({ ok: true, config: cfg, google: cfg && !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET, turnstile: (env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET) ? env.TURNSTILE_SITE_KEY : '', user: u ? pub(u) : null, admin: isAdmin(env, u) });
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

  if (a === 'mail_envoyer') {
    const to = String(b.email || '').trim().toLowerCase();
    if (!MAIL_RE.test(to) || to.length > 120) return J({ ok: false, err: 'Adresse invalide.' }, 400);
    if (to === u.email) return J({ ok: false, err: 'C’est déjà ton adresse actuelle.' }, 400);
    if (!env.BREVO_KEY || !env.MAIL_FROM) return J({ ok: false, err: 'Envoi impossible pour le moment.' }, 503);
    if (await env.TEMOIGNAGES.get('u:' + to)) return J({ ok: false, err: 'Cette adresse a déjà un compte. Déconnecte-toi puis connecte-toi avec elle, ou supprime l’un des deux comptes.' }, 409);
    const rk = 'lr:' + await hex(to);
    if (await env.TEMOIGNAGES.get(rk)) return J({ ok: false, err: 'Patiente une minute avant de redemander un code.' }, 429);
    await env.TEMOIGNAGES.put(rk, '1', { expirationTtl: 60 });
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({
      sender: { name: 'TSAGRO France', email: env.MAIL_FROM }, to: [{ email: to }], subject: 'Ton code pour changer d’adresse : ' + code,
      htmlContent: '<p>Bonjour,</p><p>Voici ton code pour utiliser cette adresse sur TSAGRO France :</p><p style="font-size:28px;letter-spacing:6px"><b>' + code + '</b></p><p>Il est valable 10 minutes. Si tu n\'as rien demandé, ignore ce message.</p>' }) });
    if (!r.ok) return J({ ok: false, err: 'Envoi impossible.' }, 502);
    await env.TEMOIGNAGES.put('mc:' + await hex(u.email), JSON.stringify({ to, h: await hex(env.SESSION_SECRET + '|chg|' + u.email + '|' + to + '|' + code), n: 0 }), { expirationTtl: 600 });
    return J({ ok: true });
  }

  if (a === 'mail_confirmer') {
    const code = String(b.code || '').trim(), k = 'mc:' + await hex(u.email);
    await new Promise(r => setTimeout(r, 400));
    const rec = await env.TEMOIGNAGES.get(k, 'json');
    if (!rec || !/^\d{6}$/.test(code)) return J({ ok: false, err: 'Code incorrect ou expiré.' }, 403);
    if (rec.n >= 5) { await env.TEMOIGNAGES.delete(k); return J({ ok: false, err: 'Trop d’essais, redemande un code.' }, 403); }
    if (rec.h !== await hex(env.SESSION_SECRET + '|chg|' + u.email + '|' + rec.to + '|' + code)) {
      rec.n++; await env.TEMOIGNAGES.put(k, JSON.stringify(rec), { expirationTtl: 600 });
      return J({ ok: false, err: 'Code incorrect.' }, 403);
    }
    const old = u.email, to = rec.to;
    if (await env.TEMOIGNAGES.get('u:' + to)) { await env.TEMOIGNAGES.delete(k); return J({ ok: false, err: 'Cette adresse a déjà un compte.' }, 409); }
    u.email = to;
    await env.TEMOIGNAGES.put('u:' + to, JSON.stringify(u));
    for (const p of ['up:', 'uc:', 'qa:']) {
      const v = await env.TEMOIGNAGES.get(p + old, 'arrayBuffer');
      if (v) { await env.TEMOIGNAGES.put(p + to, v); await env.TEMOIGNAGES.delete(p + old); }
    }
    try {
      const ix = (await env.TEMOIGNAGES.get('ctx', 'json')) || [];
      if (ix.includes(old)) await env.TEMOIGNAGES.put('ctx', JSON.stringify(ix.map(x => x === old ? to : x)));
    } catch (x) {}
    await env.TEMOIGNAGES.delete('u:' + old); await env.TEMOIGNAGES.delete('vu:' + old); await env.TEMOIGNAGES.delete(k);
    return J({ ok: true, user: pub(u) }, 200, { 'Set-Cookie': await startSession(env, to) });
  }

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
  if (a === 'lier') {
    // rattache au compte un ancien témoignage (Kobo) enregistré avec la même adresse e-mail
    const id = parseInt(b.id, 10);
    const rec = id ? await env.TEMOIGNAGES.get('s:' + id, 'json') : null;
    const oc = b.claim ? await unsign(env, String(b.claim)) : null;   // jeton remis après vérification du code de la fiche
    const claimed = !!(oc && String(oc.c) === String(id));
    if (!rec || (!claimed && String(rec._e || '').toLowerCase() !== u.email)) return J({ ok: false, err: 'Cette fiche n’est pas enregistrée avec ton adresse e-mail.' }, 403);
    if (u.tid && String(u.tid) !== String(id)) return J({ ok: false, err: 'Tu as déjà un témoignage lié à ton compte.' }, 409);
    u.tid = id; await importerFiche(env, u); await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); await env.TEMOIGNAGES.put('lk:' + id, '1');
    return J({ ok: true, user: pub(u) });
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
    const PAGES = ['pourquoi', 'projet', 'debouches', 'procedure', 'ecoles', 'offres', 'spontanee', 'financement', 'temoignages', 'questions', 'ambassadeurs', 'annuaire'];
    const r = String(b.r || '');
    if (!PAGES.includes(r)) return J({ ok: false, err: 'page inconnue' }, 400);
    let l = Array.isArray(u.favp) ? u.favp.filter(x => PAGES.includes(x)) : [];
    l = l.filter(x => x !== r);
    if (b.on) l.push(r);
    u.favp = l;
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    return J({ ok: true, favp: l });
  }
  if (a === 'statut_fr') {
    u.fr = b.fr === 'o' ? 'o' : 'n';
    if (u.fr === 'n') u.vis = { ...(u.vis || {}), contact: false, photo: false, coords: false };
    else if ((u.vis || {}).contact === undefined) u.vis = { ...(u.vis || {}), contact: true }; // en France : dans l'annuaire par défaut (décochable dans Visibilité)
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    try {
      const ix = (await env.TEMOIGNAGES.get('ctx', 'json')) || [], sans = ix.filter(x => x !== u.email);
      const nv = u.vis.contact ? [...sans, u.email].slice(-400) : sans;
      if (nv.length !== ix.length || nv.some((x, i) => x !== ix[i])) await env.TEMOIGNAGES.put('ctx', JSON.stringify(nv));
    } catch (x) {}
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'profil') {
    // parcours en étapes, conseils, et ce qui est public (tout est privé par défaut)
    const cut = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
    u.par = (Array.isArray(b.par) ? b.par : []).slice(0, 24).map(e => ({ k: e && e.k === 'x' ? 'x' : 'f', a: cut(e && e.a, 9), b: cut(e && e.b, 12), t: cut(e && e.t, 120), o: cut(e && e.o, 120), v: cut(e && e.v, 60), p: cut(e && e.p, 60), c: cut(e && e.c, 30), x: (Array.isArray(e && e.x) ? e.x : []).filter((y, i, l) => ['alt', 'ces', 'stg', 'ste', 'ech', 'dd', 'ling', 'job', 'asso', 'je'].includes(y) && l.indexOf(y) === i) })).filter(e => e.t || e.o);
    u.conseil = String(b.conseil || '').trim().slice(0, 1200);
    u.motto = cut(b.motto, 160);
    { const r = b.arr && typeof b.arr === 'object' ? b.arr : {}; const CH = { xp: ['alt','ces','ech','stg','dd','doc'], xd: ['log','alt','arg','adm','ens','cli','iso','lan','ass'], xf: ['fam','bou','bec','pre','tra','epa'], xa: ['pro','eco','log','alt','vie','bud'] }; const ch = k => (Array.isArray(r[k]) ? r[k] : []).filter((x, i, a) => CH[k].includes(x) && a.indexOf(x) === i);
    u.arr = { ad: cut(r.ad, 4).replace(/[^0-9]/g, ''), xp: ch('xp'), xd: ch('xd'), xf: ch('xf'), xa: ch('xa'), an: cut(r.an, 4).replace(/[^0-9]/g, ''), pa: /^[A-Z]{2}$/.test(String(r.pa || '')) && r.pa !== 'FR' ? r.pa : '', vi: cut(r.vi, 60), lg: cut(r.lg, 120), cf: cut(r.cf, 120), tp: cut(r.tp, 400), rg: ['Île-de-France','Centre-Val de Loire','Bourgogne-Franche-Comté','Normandie','Hauts-de-France','Grand Est','Pays de la Loire','Bretagne','Nouvelle-Aquitaine','Occitanie','Auvergne-Rhône-Alpes',"Provence-Alpes-Côte d'Azur",'Corse'].includes(r.rg) ? r.rg : '' }; }
    u.titre = cut(b.titre, 120);
    u.resume = String(b.resume || '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, 1000);
    // entreprises nouvelles : ajoutées à la liste commune (noms seulement), pour les suggérer aux suivants
    try {
      const noms = u.par.filter(e => e.k === 'x').map(e => e.o.split(',')[0].trim()).filter(n => n.length >= 2 && n.length <= 80 && !/[@<>\/]|https?:|www\./i.test(n));
      if (noms.length) {
        const liste = (await env.TEMOIGNAGES.get('coX', 'json')) || [];
        const vus = new Set(liste.map(n => n.toLowerCase()));
        let ch = false;
        for (const n of noms) if (!vus.has(n.toLowerCase()) && liste.length < 1500) { liste.push(n); vus.add(n.toLowerCase()); ch = true; }
        if (ch) await env.TEMOIGNAGES.put('coX', JSON.stringify(liste));
      }
    } catch (x) {}
    { const t = b.tags && typeof b.tags === 'object' ? b.tags : {}, lst = (x, n, m) => (Array.isArray(x) ? x : []).map(y => cut(y, m)).filter(Boolean).filter((y, i, l) => l.findIndex(z => z.toLowerCase() === y.toLowerCase()) === i).slice(0, n);
      u.tags = { sk: lst(t.sk, 30, 40), dm: lst(t.dm, 12, 50), lg: (Array.isArray(t.lg) ? t.lg : []).slice(0, 10).map(y => ({ n: cut(y && y.n, 30), l: ['nat', 'cou', 'int', 'deb'].includes(y && y.l) ? y.l : 'int' })).filter(y => y.n) }; }
    { const c = b.co && typeof b.co === 'object' ? b.co : {}, m = cut(c.mail, 120).toLowerCase(), w = cut(c.wa, 20), l0 = cut(c.li, 200), l = l0 ? (/^https?:\/\//i.test(l0) ? l0.replace(/^http:/i, 'https:') : 'https://' + l0.replace(/^\/\//, '')) : '';
      u.co = { mail: MAIL_RE.test(m) ? m : '', wa: /^[+0-9 ().-]{6,20}$/.test(w) ? w : '', li: /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[^\s]{2,170}$/i.test(l) ? l : '' }; }
    u.g = b.g === 'f' || b.g === 'h' ? b.g : (u.g === 'f' || u.g === 'h' ? u.g : '');
    if (!u.g) return J({ ok: false, err: 'Choisis ton genre (obligatoire).' });
    const v = b.vis || {};
    const fr = u.fr !== 'n';
    u.vis = { coords: fr && v.coords === true, contact: fr && v.contact === true, photo: fr && v.photo === true, parcours: v.parcours === true, conseil: v.conseil === true, cover: v.cover === true, arrivee: v.arrivee === true };
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    // index des personnes qui acceptent d'être contactées
    try {
      const ix = (await env.TEMOIGNAGES.get('ctx', 'json')) || [], h = await hex(u.email), sans = ix.filter(x => x !== u.email);
      const nv = u.vis.contact ? [...sans, u.email].slice(-400) : sans;
      if (nv.length !== ix.length || nv.some((x, i) => x !== ix[i])) await env.TEMOIGNAGES.put('ctx', JSON.stringify(nv));
    } catch (x) {}
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'contacts') {
    // personnes en France qui acceptent d'être contactées, classées selon les domaines communs avec les miens
    const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const mes = ((u.tags || {}).dm || []).map(norm).filter(Boolean);
    const ix = ((await env.TEMOIGNAGES.get('ctx', 'json')) || []).filter(e => e !== u.email).slice(-120);
    const out = [];
    for (const e of ix) {
      const c = await env.TEMOIGNAGES.get('u:' + e, 'json');
      if (!c || !(c.vis || {}).contact || !c.nom) continue;
      const fr = (c.arr && c.arr.an) || (c.par || []).some(p => /france/i.test(p.p || '') || (!p.p && p.v));
      if (!fr) continue;
      const dm = ((c.tags || {}).dm || []), txt = norm([c.titre, ...(c.par || []).map(p => p.t + ' ' + p.o)].join(' '));
      const com = dm.filter(d => mes.includes(norm(d)));
      const sc = com.length * 3 + mes.filter(m => m.length > 3 && txt.includes(m)).length;
      if (mes.length && !sc) continue;
      const exp = (c.par || []).find(p => p.k === 'x' && (p.t || p.o));
      out.push({ id: (await hex(e)).slice(0, 20), nom: c.nom, titre: c.titre || (exp ? [exp.t, exp.o].filter(Boolean).join(' · ') : ''), ville: (c.arr && c.arr.vi) || '', dm: dm.slice(0, 4), com, ph: (c.vis || {}).photo && c.ph ? c.ph : 0, sc });
    }
    out.sort((x, y) => y.sc - x.sc);
    return J({ ok: true, contacts: out.slice(0, 12), sans: !mes.length });
  }
  if (a === 'contacter') {
    // message relayé par e-mail : l'adresse de l'expéditeur sert de réponse, celle du destinataire reste cachée
    if (!env.BREVO_KEY || !env.MAIL_FROM) return J({ ok: false, err: 'envoi impossible' }, 503);
    const msg = String(b.msg || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, 1200);
    if (msg.length < 20) return J({ ok: false, err: 'Écris au moins une ou deux phrases.' }, 400);
    if (!u.nom) return J({ ok: false, err: 'Renseigne ton nom dans Mon compte avant d’écrire à quelqu’un.' }, 400);
    const rk = 'rl:' + (await hex(u.email)).slice(0, 16), n = +(await env.TEMOIGNAGES.get(rk)) || 0;
    if (n >= 5) return J({ ok: false, err: 'Tu as atteint la limite de 5 messages par jour. Réessaie demain.' }, 429);
    const ix = (await env.TEMOIGNAGES.get('ctx', 'json')) || []; let dest = null;
    for (const e of ix) if (e !== u.email && (await hex(e)).slice(0, 20) === String(b.id || '')) { dest = await env.TEMOIGNAGES.get('u:' + e, 'json'); break; }
    if (!dest || !(dest.vis || {}).contact) return J({ ok: false, err: 'Cette personne n’accepte plus les messages.' }, 404);
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({
      sender: { name: 'TSAGRO France', email: env.MAIL_FROM }, to: [{ email: dest.email }], replyTo: { email: u.email, name: u.nom }, subject: u.nom + ' te contacte via TSAGRO France',
      textContent: 'Bonjour ' + (dest.nom || '') + ',\n\n' + u.nom + ' (adresse pour répondre : ' + u.email + ') voudrait échanger avec toi depuis TSAGRO France :\n\n' + msg + '\n\n—\nTu reçois ce message parce que tu as accepté d’être contacté·e sur TSAGRO France. Tu peux le désactiver à tout moment dans Mon parcours, case « Personnes à contacter ». Ton adresse n’a pas été communiquée : elle ne sera visible que si tu réponds.' }) });
    if (!r.ok) return J({ ok: false, err: 'Envoi impossible pour le moment.' }, 502);
    await env.TEMOIGNAGES.put(rk, String(n + 1), { expirationTtl: 86400 });
    return J({ ok: true });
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
  if (a === 'favx') {
    // favoris par rubrique : écoles (ec), formations (fo), offres (of) ; 300 au plus chacun
    const t = String(b.t || '');
    if (!['ec', 'fo', 'of'].includes(t)) return J({ ok: false, err: 'rubrique inconnue' }, 400);
    const k = String(b.k || '').trim().slice(0, 160);
    if (!k) return J({ ok: false, err: 'élément manquant' }, 400);
    u.fx = u.fx && typeof u.fx === 'object' ? u.fx : {};
    let l = Array.isArray(u.fx[t]) ? u.fx[t] : [];
    l = l.filter(x => x !== k);
    if (b.on === true) { if (l.length >= 300) return J({ ok: false, err: 'trop de favoris' }, 400); l.push(k); }
    u.fx[t] = l;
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
    if (!r) return J({ ok: true, t: null });
    let qa = await env.TEMOIGNAGES.get('qa:' + u.email, 'json');
    if (!qa) {
      // fiche venue de l'ancien questionnaire (revendiquée ou liée) : on relit les réponses d'origine, puis les corrections faites depuis
      qa = {};
      try {
        const raw = await koboJson(env, '/api/v2/assets/' + UID + '/data/' + u.tid + '/?format=json');
        for (const k of Object.keys(raw || {})) {
          if (k.startsWith('_') || k.startsWith('meta/') || ['code_secret', 'email_modif', 'photo'].includes(k.split('/').pop())) continue;
          const bare = k.indexOf('/') >= 0 ? k.split('/').pop() : k, v = raw[k];
          if (typeof v === 'string' || typeof v === 'number') qa[bare] = String(v);
        }
      } catch (e) { qa = { nom: r.n || '', phrase: r.q || '', difficulte: r.dif || '', saurais: r.con || '' }; }
      const o = (await env.TEMOIGNAGES.get('o:' + u.tid, 'json')) || {};
      if (o.q != null) qa.phrase = o.q; if (o.dif != null) qa.difficulte = o.dif; if (o.con != null) qa.saurais = o.con;
      if (!qa.nom) qa.nom = r.n || '';
    }
    return J({ ok: true, t: { n: r.n || '' }, a: qa });
  }
  if (a === 'temoignage_retirer') {
    if (u.tid) { for (const k of ['s:', 'o:', 'p:', 'c:', 'lk:']) await env.TEMOIGNAGES.delete(k + u.tid); u.tid = 0; await env.TEMOIGNAGES.delete('qa:' + u.email); await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); }
    return J({ ok: true, user: pub(u) });
  }
  if (a === 'temoignage') {
    // mêmes questions que l'ancien questionnaire Kobo : les réponses passent par la même conversion en fiche
    const src = b.a && typeof b.a === 'object' ? b.a : {};
    const s0 = {};
    let n = 0;
    for (const k of Object.keys(src)) {
      if (++n > 80) break;
      if (!/^[A-Za-z0-9_]{1,60}$/.test(k) || ['code_secret', 'email_modif', 'photo'].includes(k)) continue;
      const v = src[k];
      if (typeof v === 'string' || typeof v === 'number') s0[k] = String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').slice(0, 2000);
    }
    if (!s0.nom) s0.nom = u.nom || '';
    const vr = String(s0.ville_res || '').trim().slice(0, 60);
    if (vr) {
      const l = b.lieu && typeof b.lieu === 'object' ? b.lieu : {};
      u.arr = { ...(u.arr || {}), vi: vr, pa: /^[A-Z]{2}$/.test(String(l.pa || '')) && l.pa !== 'FR' ? l.pa : '', rg: String(l.rg || '').slice(0, 40) };
      await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    }
    if (s0.consentement === 'o3') {
      // ne souhaite pas être publié(e) : on retire toute fiche existante
      if (u.tid) { for (const k of ['s:', 'o:', 'p:', 'c:', 'lk:']) await env.TEMOIGNAGES.delete(k + u.tid); u.tid = 0; await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); }
      await env.TEMOIGNAGES.put('qa:' + u.email, JSON.stringify(s0));
      return J({ ok: true, user: pub(u), publie: false });
    }
    const id = u.tid || Date.now();
    s0._id = id; s0._submission_time = new Date().toISOString(); s0._attachments = []; s0.email_modif = u.email;
    const rec = await toRecord(env, s0);
    if (!rec) return J({ ok: false, err: 'Indique ton nom pour publier ton témoignage.' }, 400);
    const old = u.tid ? await env.TEMOIGNAGES.get('s:' + id, 'json') : null;
    if (old && old.ts) rec.ts = old.ts;
    rec._e = u.email; rec._h = ''; rec._att = '';
    if (s0.consentement === 'o1') {
      const ph = await env.TEMOIGNAGES.get('up:' + u.email, 'arrayBuffer');
      if (ph) { await env.TEMOIGNAGES.put('p:' + id, ph); await env.TEMOIGNAGES.put('o:' + id, JSON.stringify({ ph: Date.now() })); rec.photo = '/api/photo/' + id; }
      else rec.photo = (old && old.photo) || '';   // garde la photo de l'ancien questionnaire si aucune photo de profil
    } else { await env.TEMOIGNAGES.delete('p:' + id); await env.TEMOIGNAGES.delete('o:' + id); rec.photo = ''; }
    await env.TEMOIGNAGES.delete('c:' + id);
    await env.TEMOIGNAGES.put('s:' + id, JSON.stringify(rec));
    await env.TEMOIGNAGES.put('qa:' + u.email, JSON.stringify(s0));
    u.tid = id; await importerFiche(env, u); await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u)); await env.TEMOIGNAGES.put('lk:' + id, '1');
    return J({ ok: true, user: pub(u), publie: true });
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
    await env.TEMOIGNAGES.delete('u:' + u.email); await env.TEMOIGNAGES.delete('vu:' + u.email);
    await env.TEMOIGNAGES.delete('up:' + u.email);
    await env.TEMOIGNAGES.delete('uc:' + u.email); await env.TEMOIGNAGES.delete('qa:' + u.email);
    if (u.tid) { await env.TEMOIGNAGES.delete('s:' + u.tid); await env.TEMOIGNAGES.delete('o:' + u.tid); await env.TEMOIGNAGES.delete('p:' + u.tid); }
    return J({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  }
  return J({ ok: false, err: 'action inconnue' }, 400);
}
