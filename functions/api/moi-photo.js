import { currentUser } from '../_session.js';

// Photo du compte : visible seulement par son propriétaire (l'affichage public viendra avec les profils publics).
export async function onRequestGet({ request, env }) {
  const u = await currentUser(env, request);
  if (!u) return new Response('', { status: 401 });
  const b = await env.TEMOIGNAGES.get('up:' + u.email, 'arrayBuffer');
  if (!b) return new Response('', { status: 404 });
  return new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' } });
}
