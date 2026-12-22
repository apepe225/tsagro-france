// Essai des lecteurs sur les vrais flux (lecture seule), avant mise en ligne.
import fs from 'node:fs';
import { carriere } from '../functions/api/offres.js';
import { CARRIERES } from '../functions/_entreprises.js';
const out = [];
for (const c of CARRIERES) {
  try { const r = await carriere(c); out.push({ n: c.n, recentes: r.length, gardees: r.filter(o => o._nv !== false).map(o => [o.c, o.t, o.v, o.dt, o.u]), ecartees: r.filter(o => o._nv === false).map(o => o.t) }); }
  catch (e) { out.push({ n: c.n, err: String(e.message) }); }
}
fs.writeFileSync('scan/essai.json', JSON.stringify(out, null, 1));
