import { KOBO } from '../../_kobo.js';

// Sert la photo d'une réponse publiée (avec accord), prise chez Kobo avec la clé privée du site
export async function onRequestGet({ params, env }) {
  const rec = await env.TEMOIGNAGES.get('s:' + params.id, 'json');
  if (!rec || !rec._att || !rec.photo) return new Response('not found', { status: 404 });
  const url = rec._att.indexOf('http') === 0 ? rec._att : KOBO + rec._att;
  const img = await fetch(url, { headers: { Authorization: 'Token ' + env.KOBO_TOKEN } });
  if (!img.ok) return new Response('not found', { status: 404 });
  return new Response(img.body, {
    headers: { 'Content-Type': img.headers.get('Content-Type') || 'image/jpeg', 'Cache-Control': 'public, max-age=86400' }
  });
}
