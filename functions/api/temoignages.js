// Liste publique (sans données privées) lue par le site
export async function onRequestGet({ env }) {
  const out = [];
  let cursor;
  do {
    const l = await env.TEMOIGNAGES.list({ prefix: 's:', cursor });
    for (const k of l.keys) {
      const r = await env.TEMOIGNAGES.get(k.name, 'json');
      if (r) {
        const o = await env.TEMOIGNAGES.get('o:' + r.id, 'json');
        if (o) for (const f of ['q', 'dif', 'con']) if (typeof o[f] === 'string') r[f] = o[f];
        if (o && o.ph) r.photo = '/api/photo/' + r.id + '?v=' + o.ph;
        delete r._att; delete r._h; delete r._e; out.push(r);
      }
    }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  out.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  // modifications des fiches écrites à la main (identifiants st-…)
  const ov = {};
  let c2;
  do {
    const l = await env.TEMOIGNAGES.list({ prefix: 'o:st-', cursor: c2 });
    for (const k of l.keys) { const o = await env.TEMOIGNAGES.get(k.name, 'json'); if (o) ov[k.name.slice(2)] = { q: o.q, dif: o.dif, con: o.con }; }
    c2 = l.list_complete ? null : l.cursor;
  } while (c2);
  return new Response(JSON.stringify({ items: out, ov }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }
  });
}
