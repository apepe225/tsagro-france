// Entreprises ajoutées automatiquement par les parcours des membres (noms seulement, sans lien avec une personne)
const J = (o) => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
export async function onRequestGet({ env }) {
  try { return J({ e: (await env.TEMOIGNAGES.get('coX', 'json')) || [] }); } catch (x) { return J({ e: [] }); }
}
