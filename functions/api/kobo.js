import { UID, koboJson, toRecord } from '../_kobo.js';

// Webhook Kobo : à chaque réponse, on relit la réponse chez Kobo (source de vérité) puis on la range.
export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch (e) { return new Response('bad json', { status: 400 }); }
  const id = parseInt(body && body._id, 10);
  if (!id) return new Response('no id', { status: 400 });
  let s;
  try { s = await koboJson(env, '/api/v2/assets/' + UID + '/data/' + id + '/?format=json'); }
  catch (e) { await env.TEMOIGNAGES.delete('s:' + id); await env.TEMOIGNAGES.delete('o:' + id); return new Response('introuvable : retirée', { status: 404 }); }
  const rec = await toRecord(env, s);
  if (!rec) { await env.TEMOIGNAGES.delete('s:' + id); return new Response('ignoré', { status: 200 }); }
  await env.TEMOIGNAGES.put('s:' + id, JSON.stringify(rec));
  return new Response('ok', { status: 200 });
}
