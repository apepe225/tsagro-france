import { currentUser } from '../_session.js';

// Photo et couverture du compte : visibles seulement par leur propriétaire (l'affichage public viendra avec les profils publics).
export async function onRequestGet({ request, env }) {
  const u = await currentUser(env, request);
  if (!u) return new Response('', { status: 401 });
  const cover = new URL(request.url).searchParams.get('k') === 'cover';
  const b = await env.TEMOIGNAGES.get((cover ? 'uc:' : 'up:') + u.email, 'arrayBuffer');
  if (!b) return new Response('', { status: 404 });
  return new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' } });
}
