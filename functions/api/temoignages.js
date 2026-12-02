// Liste publique (sans données privées) lue par le site
export async function onRequestGet({ env }) {
  const out = [];
  let cursor;
  do {
    const l = await env.TEMOIGNAGES.list({ prefix: 's:', cursor });
    for (const k of l.keys) {
      const r = await env.TEMOIGNAGES.get(k.name, 'json');
      if (r) { delete r._att; out.push(r); }
    }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  out.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  return new Response(JSON.stringify({ items: out }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' }
  });
}
