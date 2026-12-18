import { koboJson, UID } from '../_kobo.js';

// Les questions du questionnaire Kobo, reprises telles quelles pour « Mon témoignage » (cache 1 h)
const lab = x => Array.isArray(x) ? (x[0] == null ? '' : String(x[0])) : (x == null ? '' : String(x));
export async function onRequestGet({ env }) {
  const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' };
  try {
    const hit = await env.TEMOIGNAGES.get('qdef', 'json');
    if (hit && Date.now() - hit.t < 3600e3) return new Response(JSON.stringify(hit.d), { headers: H });
    const a = await koboJson(env, '/api/v2/assets/' + UID + '/?format=json');
    const c = a.content || {};
    const survey = [];
    for (const r of (c.survey || [])) {
      const t0 = String(r.type || '').trim().split(/\s+/);
      const t = t0[0];
      const list = r.select_from_list_name || t0[1] || '';
      survey.push({ t, n: r.name || r.$autoname || '', l: lab(r.label), h: lab(r.hint), r: r.required === true || /^(true|yes)/i.test(String(r.required || '')), rel: r.relevant || '', list, ap: r.appearance || '' });
    }
    const lists = {};
    for (const ch of (c.choices || [])) (lists[ch.list_name] = lists[ch.list_name] || []).push({ n: ch.name, l: lab(ch.label) || ch.name });
    const d = { survey, lists };
    await env.TEMOIGNAGES.put('qdef', JSON.stringify({ t: Date.now(), d }));
    return new Response(JSON.stringify(d), { headers: H });
  } catch (e) {
    return new Response(JSON.stringify({ err: 'questionnaire indisponible' }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}
