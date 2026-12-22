// Extrait (lecture seule) de chaque flux d'offres repéré, pour écrire les lecteurs.
import fs from 'node:fs';
const rap = JSON.parse(fs.readFileSync('scan/rapport.json', 'utf8'));
const out = {};
for (const r of rap.filter(x => x.etat === 'automatisable' && x.ats !== 'smartrecruiters')) {
  const h = r.id;
  const url = r.ats === 'teamtailor' ? 'https://' + (h.includes('.') ? h : h + '.teamtailor.com') + '/jobs.rss'
    : r.ats === 'talentsoft' ? 'https://' + h + '/handlers/offerRss.ashx?LCID=1036'
    : 'https://' + h + '.recruitee.com/api/offers/';
  if (out[url]) continue;
  try {
    const t = await (await fetch(url, { signal: AbortSignal.timeout(15000) })).text();
    let bout;
    if (r.ats === 'recruitee') { const o = JSON.parse(t).offers[0]; delete o.description; delete o.requirements; delete o.translations; bout = JSON.stringify(o).slice(0, 1500); }
    else { const i = t.indexOf('<item'); bout = t.slice(0, 300) + '\n...\n' + t.slice(i, i + 900) + '\n...\n' + t.slice(i, t.indexOf('</item>', i) + 7).slice(-900); }
    out[url] = { ats: r.ats, taille: t.length, items: (t.match(/<item[\s>]/g) || []).length, bout };
  } catch (e) { out[url] = { ats: r.ats, err: String(e) }; }
}
fs.writeFileSync('scan/echantillons.json', JSON.stringify(out, null, 1));
