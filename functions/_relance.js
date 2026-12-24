// Relance unique : personnes du questionnaire sans compte, et comptes au profil incomplet.
// Chaque adresse ne reçoit le message qu'une fois (clé rl:<e-mail>).
import { MAIL_RE } from './_session.js';

export const OBJET = 'Ta place t’attend sur TSAGRO France';
export const TEXTE = ['Salut,',
  'TSAGRO France est en ligne, et il grandit grâce aux parcours de chacun. Il ne te manque que quelques minutes pour créer ton compte et compléter ton profil.',
  'Avec ton adresse habituelle : https://tsagro-france.com/profil',
  'Ton expérience peut vraiment aider ceux qui préparent leur départ. Merci, et joyeuses fêtes !',
  'L’équipe TSAGRO France'];
const LOT = 30; // Cloudflare limite le nombre d'appels sortants par requête

async function noms(env, prefix) {
  const out = []; let cursor;
  do { const l = await env.TEMOIGNAGES.list({ prefix, cursor }); out.push(...l.keys.map(k => k.name)); cursor = l.list_complete ? null : l.cursor; } while (cursor);
  return out;
}
async function lire(env, cles) {
  const out = [];
  for (let i = 0; i < cles.length; i += 25) out.push(...await Promise.all(cles.slice(i, i + 25).map(k => env.TEMOIGNAGES.get(k, 'json'))));
  return out.filter(Boolean);
}

export async function destinataires(env) {
  const comptes = await lire(env, await noms(env, 'u:'));
  const avecCompte = new Set(comptes.map(u => String(u.email || '').toLowerCase()));
  const incomplets = new Set(comptes.filter(u => !u.nom || (!(u.par || []).length && !u.tid)).map(u => String(u.email || '').toLowerCase()).filter(m => MAIL_RE.test(m)));
  const liees = new Set((await noms(env, 'lk:')).map(k => k.slice(3)));
  const sansCompte = new Set();
  for (const r of await lire(env, await noms(env, 's:'))) {
    const m = String(r._e || '').trim().toLowerCase();
    if (MAIL_RE.test(m) && !avecCompte.has(m) && !liees.has(String(r.id))) sansCompte.add(m);
  }
  const deja = new Set((await noms(env, 'rl:')).map(k => k.slice(3)));
  const tous = [...sansCompte, ...incomplets];
  return { sansCompte: sansCompte.size, incomplets: incomplets.size, deja: tous.filter(m => deja.has(m)).length, reste: tous.filter(m => !deja.has(m)) };
}

export async function envoyer(env, to) {
  return fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({
    sender: { name: 'TSAGRO France', email: env.MAIL_FROM }, to: [{ email: to }], subject: OBJET,
    textContent: TEXTE.join('\n\n'),
    htmlContent: TEXTE.map(p => '<p>' + p.replace(/(https:\/\/\S+)/, '<a href="$1">$1</a>') + '</p>').join('') }) });
}

export async function envoyerLot(env) {
  const d = await destinataires(env);
  let envoyes = 0, erreur = '';
  for (const m of d.reste.slice(0, LOT)) {
    await env.TEMOIGNAGES.put('rl:' + m, String(Date.now())); // marqué avant l'envoi : pas de doublon
    let r; try { r = await envoyer(env, m); } catch (e) { r = null; }
    if (r && r.ok) { envoyes++; continue; }
    await env.TEMOIGNAGES.delete('rl:' + m);
    erreur = 'Envoi interrompu (service d’e-mail : ' + (r ? r.status : 'injoignable') + ').';
    break;
  }
  return { envoyes, reste: d.reste.length - envoyes, erreur };
}
