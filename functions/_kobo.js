// Utilitaires partagés (Kobo -> site TSAGRO France)
export const KOBO = 'https://kf.kobotoolbox.org';
export const UID = 'aV5GaxPQ5TERYwUMBD3656';

const CITY = {
  agroparistech: 'Palaiseau', bordeaux_sciences_agro: 'Gradignan', ecole_d_ingenieurs_de_purpan: 'Toulouse',
  engees: 'Strasbourg', ensaia: 'Nancy', esa_angers: 'Angers', esiab: 'Brest', esiroi: 'Saint-Pierre (La Réunion)',
  esix_normandie: 'Caen', ihedrea: 'Paris', junia_isa: 'Lille', inp_ensat: 'Toulouse', isara_lyon: 'Lyon', istom: 'Angers',
  institut_agro_dijon: 'Dijon', institut_agro_montpellier: 'Montpellier', institut_agro_rennes_angers: 'Rennes',
  oniris: 'Nantes', unilasalle: 'Beauvais', vetagro_sup: 'Marcy-l’Étoile',
  aix_marseille_universite: 'Marseille',
  universite_d_angers: 'Angers',
  universite_d_artois: 'Lens',
  avignon_universite: 'Avignon',
  universite_de_bordeaux: 'Bordeaux',
  universite_bourgogne_europe: 'Dijon',
  universite_de_caen_normandie: 'Caen',
  universite_claude_bernard_lyon_1: 'Lyon',
  universite_clermont_auvergne: 'Clermont-Ferrand',
  universite_de_corse: 'Corte',
  universite_grenoble_alpes: 'Grenoble',
  universite_de_haute_alsace: 'Colmar',
  universite_de_lille: 'Lille',
  universite_de_lorraine: 'Nancy',
  universite_de_montpellier: 'Montpellier',
  nantes_universite: 'Nantes',
  universite_d_orleans: 'Orléans',
  universite_paris_est_creteil: 'Créteil',
  universite_paris_saclay: 'Palaiseau',
  universite_de_picardie_jules_verne: 'Amiens',
  universite_de_reims_champagne_ardenne: 'Reims',
  universite_de_rennes: 'Rennes',
  universite_de_rouen_normandie: 'Rouen',
  universite_sorbonne_paris_nord: 'Bobigny',
  universite_de_toulouse: 'Toulouse',
  universite_de_tours: 'Tours'
};

export async function koboJson(env, path) {
  const r = await fetch(KOBO + path, { headers: { Authorization: 'Token ' + env.KOBO_TOKEN, Accept: 'application/json' } });
  if (!r.ok) throw new Error('kobo ' + r.status);
  return r.json();
}

// libellés des choix (cache 1 h dans KV)
async function labels(env) {
  const hit = await env.TEMOIGNAGES.get('meta2', 'json');
  if (hit && Date.now() - hit.t < 3600e3) return hit.m;
  const a = await koboJson(env, '/api/v2/assets/' + UID + '/?format=json');
  const c = a.content, lists = {}, qlist = {};
  (c.choices || []).forEach(ch => { (lists[ch.list_name] = lists[ch.list_name] || {})[ch.name] = (ch.label || [ch.name])[0]; });
  (c.survey || []).forEach(s => { if (s.select_from_list_name) qlist[s.name] = s.select_from_list_name; });
  const m = { lists, qlist };
  await env.TEMOIGNAGES.put('meta2', JSON.stringify({ t: Date.now(), m }));
  return m;
}

// Corrections de nom (saisie ambiguë) : repérées par des mots présents dans la saisie
const NOM_FIX = [
  { all: ['kouassi', 'colombe'], nom: 'Sombo Sopie Ange Maria Colombe KOUASSI' },
  { all: ['dongo', 'auxil'], nom: 'Koffi Jean Auxil DONGO' },
];
function nomAffiche(raw) {
  const flat = String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const f of NOM_FIX) if (f.all.every(w => flat.includes(w))) return f.nom;
  const t = String(raw || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (!t.length) return '';
  const caps = w => w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase();
  const cap = w => w.split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-');
  if (t.some(caps)) return t.map(w => caps(w) ? w : cap(w)).join(' ');
  return t.map((w, i) => i === t.length - 1 && t.length > 1 ? w.toUpperCase() : cap(w)).join(' ');
}

function cleanLinkedIn(u) {
  let x = String(u || '').trim().split('?')[0].split('#')[0];
  if (x && !/^https?:\/\//i.test(x)) x = 'https://' + x;
  return x;
}

// Transforme une réponse Kobo en fiche publique (ou null si non publiable)
export async function toRecord(env, s0) {
  // Kobo préfixe les champs par leur groupe (ex. g_id/nom) : on retire le préfixe
  const s = {};
  for (const k of Object.keys(s0)) { const b = k.indexOf('/') >= 0 ? k.split('/').pop() : k; if (!(b in s) || k === b) s[b] = s0[k]; }
  const M = await labels(env);
  const L = (q, v) => (v == null || v === '') ? '' : ((M.lists[M.qlist[q]] || {})[v] || v);
  const nom = nomAffiche(s.nom);
  if (!nom || /^(test|prénom\(s\)( et)? nom)$/i.test(String(s.nom || '').trim())) return null;
  if (s.consentement === 'o3') return null; // ne souhaite pas être publié(e)
  const slug = s.ecole;
  const ecole = slug === 'autre' ? (s.ecole_autre || '').trim() : L('ecole', slug);
  const v = slug === 'autre' ? (s.ville_etude || '').trim() : (CITY[slug] || '');
  let par = '';
  if (slug === 'autre') par = (s.formation || '').trim();
  else {
    const q = 'formation_' + slug, val = s[q];
    const lab = L(q, val);
    const autre = (s[q + '_autre'] || '').trim();
    par = /^Autre formation/i.test(lab) ? (autre || '') : lab;
    if (!par) par = (s.formation || '').trim(); // universités : formation saisie librement
  }
  const att = (s._attachments || []).filter(a => !a.is_deleted && /photo/.test(a.question_xpath || '') )[0];
  const photoOk = s.consentement === 'o1' && att;
  const co = String(s.coordonnees || ''), has = x => (' ' + co + ' ').includes(' ' + x + ' '), tout = has('o5');
  // coordonnées (choix multiple) : o1 e-mail, o2 tél, o3 LinkedIn ; anciennes valeurs : o4 aucune, o5 tout
  const li = (has('o3') || tout) ? cleanLinkedIn(s.linkedin) : '';
  const tel = (has('o2') || tout) ? String(s.telephone || '').trim() : '';
  const mail = (has('o1') || tout) ? String(s.email || '').trim() : '';
  const c = [li, tel, mail].filter(Boolean).join('\n');
  const amb = s.repondre === 'o1';
  // bloc facultatif « après les études » (seulement si la personne a accepté d'y répondre)
  const opt = s.apres_ok === 'o1';
  const sit = opt ? L('situation', s.situation) : '';
  const dq = s.situation === 'sit1' ? 'emploi_domaines' : (s.situation === 'sit2' ? 'etudes_domaines' : '');
  const domAutre = String(s[dq + '_autre'] || s.domaine_autre || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const doms = (opt && dq && s[dq]) ? String(s[dq]).split(/\s+/).map(x => {
    const lab = L(dq, x).replace(/\s*\(.*\)\s*$/, '');
    return /^autres?\b/i.test(lab) ? (domAutre || 'Autres') : lab;
  }).filter(Boolean) : [];
  return {
    spec: s.spec_tsa ? L('spec_tsa', s.spec_tsa) : '',
    sit, doms,
    poste: (opt && s.situation === 'sit1') ? (s.emploi_poste || '').trim() : '',
    etype: (opt && s.situation === 'sit2') ? L('etudes_type', s.etudes_type) : '',
    id: s._id, ts: s._submission_time || '', amb,
    n: nom, r: L('promo', s.promo), s: ecole, v, res: (s.ville_res || '').trim(),
    q: (s.phrase || '').trim(), par, dif: (s.difficulte || '').trim(), con: (s.saurais || '').trim(),
    photo: photoOk ? '/api/photo/' + s._id : '',
    g: (function(x){ x = String(x == null ? '' : x).trim().toLowerCase(); const l = String(L('genre', x) || '').toLowerCase(); return /^(f|femme|fille|feminin|féminin)$/.test(x) || /^(femme|f[ée]minin)/.test(l) ? 'f' : (/^(h|homme|garcon|garçon|masculin|m)$/.test(x) || /^(homme|masculin)/.test(l) ? 'h' : ''); })(s.genre != null ? s.genre : (s.sexe != null ? s.sexe : s.gender)),
    c: amb ? c : '',
    _e: (function(m){ m=String(m||'').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)&&m.length<=120?m:''; })(s.email_modif||s.email),
    _h: (s.code_secret && String(s.code_secret).trim().length >= 4) ? await hashCode(env, s._id, s.code_secret) : '',
    _att: photoOk ? (att.download_large_url || att.download_url || '') : ''
  };
}

// --- codes de modification ---
async function hex(str){ const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''); }
export async function hashCode(env,id,code){ return hex((env.EDIT_SECRET||'tsagro')+'|'+id+'|'+String(code||'').trim().toLowerCase()); }
// code de secours (pour les fiches sans code choisi) : dérivé de l'identifiant, communiqué par l'administrateur
export async function derivedCode(env,id){ if(!env.EDIT_SECRET) return ''; return (await hex('D|'+env.EDIT_SECRET+'|'+id)).slice(0,6); }
export async function codeOk(env,rec,id,code){
  const c=String(code||'').trim().toLowerCase(); if(c.length<4) return false;
  if(rec&&rec._h&&rec._h===await hashCode(env,id,c)) return true;
  const d=await derivedCode(env,id); return !!d&&c===d;
}

// --- code à usage unique envoyé par e-mail (valable 10 min, 5 essais) ---
export async function mailCodeOk(env,id,code){
  const c=String(code||'').trim(); if(!/^\d{6}$/.test(c)) return false;
  const k='c:'+id, r=await env.TEMOIGNAGES.get(k,'json'); if(!r) return false;
  if(r.n>=5){ await env.TEMOIGNAGES.delete(k); return false; }
  if(r.h===await hashCode(env,id,'mail'+c)) return true;
  r.n=(r.n||0)+1; await env.TEMOIGNAGES.put(k,JSON.stringify(r),{expirationTtl:Math.max(60,Math.round((r.exp-Date.now())/1000))});
  return false;
}
export async function sendMailCode(env,id,to){
  if(!env.BREVO_KEY||!env.MAIL_FROM) return 'config';
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
  const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_KEY,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({
    sender:{name:'TSAGRO France',email:env.MAIL_FROM},to:[{email:to}],subject:'Ton code pour modifier ta fiche : '+code,
    htmlContent:'<p>Bonjour,</p><p>Voici ton code pour modifier ta fiche sur TSAGRO France :</p><p style="font-size:28px;letter-spacing:6px"><b>'+code+'</b></p><p>Il est valable 10 minutes. Si tu n\'as rien demandé, ignore ce message.</p>'})});
  if(!r.ok) return 'envoi';
  await env.TEMOIGNAGES.put('c:'+id,JSON.stringify({h:await hashCode(env,id,'mail'+code),n:0,exp:Date.now()+600e3}),{expirationTtl:600});
  return '';
}
