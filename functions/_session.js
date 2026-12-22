// Sessions et comptes : cookie signé (HMAC), comptes dans KV (clé u:<e-mail>).
const enc = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function key(env) { return crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']); }
export async function sign(env, obj) {
  const p = b64u(enc.encode(JSON.stringify(obj)));
  return p + '.' + b64u(await crypto.subtle.sign('HMAC', await key(env), enc.encode(p)));
}
export async function unsign(env, tok) {
  if (!env.SESSION_SECRET || !tok || tok.indexOf('.') < 0) return null;
  const [p, s] = tok.split('.');
  try {
    if (!(await crypto.subtle.verify('HMAC', await key(env), unb64u(s), enc.encode(p)))) return null;
    const o = JSON.parse(new TextDecoder().decode(unb64u(p)));
    return o && o.exp > Date.now() ? o : null;
  } catch (e) { return null; }
}
export const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const cookieGet = (req, n) => { const m = (req.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith(n + '=')); return m ? m.slice(n.length + 1) : ''; };
export const sessionCookie = (tok, maxAge) => 'tsa_s=' + tok + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + maxAge;
export async function startSession(env, email) { return sessionCookie(await sign(env, { e: email, exp: Date.now() + 30 * 864e5 }), 30 * 864e5 / 1000); }
export async function currentUser(env, req) {
  const o = await unsign(env, cookieGet(req, 'tsa_s'));
  if (!o || !o.e) return null;
  return await env.TEMOIGNAGES.get('u:' + o.e, 'json');
}
export async function getOrCreate(env, email, nom, via) {
  const k = 'u:' + email; let u = await env.TEMOIGNAGES.get(k, 'json');
  if (!u) { u = { email, nom: nom || '', tel: '', cree: new Date().toISOString().slice(0, 10), via: [via] }; }
  else { if (!u.nom && nom) u.nom = nom; if (!(u.via || []).includes(via)) u.via = [...(u.via || []), via]; }
  await env.TEMOIGNAGES.put(k, JSON.stringify(u));
  await touch(env, u);
  return u;
}
// dernière visite d'un compte, pour l'espace administrateur (au plus une écriture toutes les 12 h)
export async function touch(env, u) {
  if (u.vu && Date.now() - u.vu < 12 * 36e5) return;
  u.vu = Date.now();
  try {
    await env.TEMOIGNAGES.put('u:' + u.email, JSON.stringify(u));
    await env.TEMOIGNAGES.put('vu:' + u.email, '1', { metadata: { t: u.vu, n: String(u.nom || '').slice(0, 80) } });
  } catch (e) {}
}
export const isAdmin = (env, u) => !!u && String(env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean).includes(String(u.email).toLowerCase());
