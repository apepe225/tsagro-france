import { derivedCode } from '../_kobo.js';

// Réservé à l'administrateur : /api/code?id=123&k=<EDIT_SECRET> renvoie le code de secours d'une fiche.
export async function onRequestGet({ request, env }) {
  const u = new URL(request.url), raw = u.searchParams.get('id') || '';
  const id = /^st-[a-z0-9-]{2,60}$/.test(raw) ? raw : parseInt(raw, 10);
  if (!env.EDIT_SECRET || u.searchParams.get('k') !== env.EDIT_SECRET || !id) return new Response('non', { status: 403 });
  return new Response(JSON.stringify({ id, code: await derivedCode(env, id) }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
