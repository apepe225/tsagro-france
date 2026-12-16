// Sert le PDF d'une offre ajoutée par la communauté : lecture dans le navigateur, téléchargement possible.
export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^com[0-9a-f]{12}$/.test(id)) return new Response('Introuvable', { status: 404 });
  const buf = await env.TEMOIGNAGES.get('offres:pdf:' + id, 'arrayBuffer');
  if (!buf) return new Response('Ce PDF n\'est plus disponible.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return new Response(buf, { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'inline; filename="offre-' + id + '.pdf"',
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff'
  } });
}
