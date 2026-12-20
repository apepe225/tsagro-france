import { sign, unsign, cookieGet, getOrCreate, startSession } from '../_session.js';

// GET /api/google          -> redirige vers Google
// GET /api/google?code=…   -> retour de Google : crée la session puis renvoie sur /#profil
const back = (h, extra) => new Response(null, { status: 302, headers: { Location: '/#profil' + (extra || ''), ...h } });

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.SESSION_SECRET || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return back({}, '?err=google');
  const redirect = url.origin + '/api/google';
  if (!url.searchParams.get('code')) {
    const st = crypto.randomUUID();
    const tok = await sign(env, { st, exp: Date.now() + 10 * 60e3 });
    const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: 'code', scope: 'openid email profile', state: st, prompt: 'select_account' });
    return new Response(null, { status: 302, headers: { Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + q, 'Set-Cookie': 'tsa_g=' + tok + '; Path=/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600' } });
  }
  const o = await unsign(env, cookieGet(request, 'tsa_g'));
  const clear = { 'Set-Cookie': 'tsa_g=; Path=/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0' };
  if (!o || o.st !== url.searchParams.get('state')) return back(clear, '?err=google');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirect, grant_type: 'authorization_code' }) });
  if (!r.ok) return back(clear, '?err=google');
  const t = await r.json();
  let p; try { p = JSON.parse(atob(t.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return back(clear, '?err=google'); }
  // le jeton vient directement de Google par une connexion sécurisée ; on vérifie quand même l'audience et l'e-mail
  if (p.aud !== env.GOOGLE_CLIENT_ID || !/^https:\/\/accounts\.google\.com$|^accounts\.google\.com$/.test(p.iss) || !p.email_verified || !p.email) return back(clear, '?err=google');
  const mail = String(p.email).trim().toLowerCase();
  await getOrCreate(env, mail, String(p.name || '').slice(0, 80), 'google');
  const h = new Headers({ Location: '/?in=1#profil' });
  h.append('Set-Cookie', clear['Set-Cookie']); h.append('Set-Cookie', await startSession(env, mail));
  return new Response(null, { status: 302, headers: h });
}
