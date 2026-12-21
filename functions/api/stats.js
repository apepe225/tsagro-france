// Statistiques anonymes : parts des difficultés et des financements cités par les anciens en France.
// Aucune donnée individuelle n'est renvoyée, et rien n'est affiché sous 5 réponses.
const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
const MIN = 5, TTL = 3600e3;

export async function onRequestGet({ env }) {
  try {
    const c = await env.TEMOIGNAGES.get('stat', 'json');
    if (c && Date.now() - c.t < TTL) return J(c.d);
    const dif = {}, fin = {};
    let nd = 0, nf = 0, cursor, vus = 0;
    do {
      const l = await env.TEMOIGNAGES.list({ prefix: 'u:', cursor, limit: 500 });
      cursor = l.list_complete ? undefined : l.cursor;
      for (let i = 0; i < l.keys.length; i += 25) {
        const lot = await Promise.all(l.keys.slice(i, i + 25).map(k => env.TEMOIGNAGES.get(k.name, 'json')));
        for (const u of lot) {
          vus++;
          if (!u || u.fr !== 'o' || !u.arr) continue;
          const d = Array.isArray(u.arr.xd) ? u.arr.xd : [], f = Array.isArray(u.arr.xf) ? u.arr.xf : [];
          if (d.length) { nd++; for (const x of new Set(d)) dif[x] = (dif[x] || 0) + 1; }
          if (f.length) { nf++; for (const x of new Set(f)) fin[x] = (fin[x] || 0) + 1; }
        }
      }
    } while (cursor && vus < 1500);
    const pct = (o, n) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(100 * v / n)]));
    const d = { ok: true, dif: nd >= MIN ? { n: nd, p: pct(dif, nd) } : { n: nd, p: null }, fin: nf >= MIN ? { n: nf, p: pct(fin, nf) } : { n: nf, p: null } };
    await env.TEMOIGNAGES.put('stat', JSON.stringify({ t: Date.now(), d }));
    return J(d);
  } catch (e) { return J({ ok: false }, 200); }
}
