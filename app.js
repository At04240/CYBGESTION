const $ = i => document.getElementById(i);
const V = i => $(i).value.trim();

const DEFAULT_SB_URL = '';
const DEFAULT_SB_KEY = '';

let D = { cfg: null, items: [], ops: [], queue: [], sb: { url: DEFAULT_SB_URL, key: DEFAULT_SB_KEY } };
let role = null, tab = 'Vendre', cart = {}, edit = null, mod = null, itemSearch = '', itemCategory = 'Tous', messageDraft = '', syncing = false;

try {
  const saved = JSON.parse(localStorage.cyber);
  if (saved) D = Object.assign(D, saved);
  if (!Array.isArray(D.queue)) D.queue = [];
  if (!D.sb) D.sb = { url: DEFAULT_SB_URL, key: DEFAULT_SB_KEY };
  if (DEFAULT_SB_URL && !D.sb.url) D.sb.url = DEFAULT_SB_URL;
  if (DEFAULT_SB_KEY && !D.sb.key) D.sb.key = DEFAULT_SB_KEY;
} catch (e) {}

const save = () => {
  try { localStorage.cyber = JSON.stringify(D); }
  catch (e) { alert('ERREUR : mémoire pleine.'); }
};
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const F = n => (Number(n) || 0).toLocaleString('fr-FR') + ' F';
const day = d => new Date(d).toLocaleDateString('fr-CA');
const ops = () => D.ops.filter(o => !o.del);
const items = () => D.items.filter(i => !i.del);
const sold = k => ops().reduce((s, o) => s + (o.lines || []).filter(l => l.id == k).reduce((a, l) => a + l.q, 0), 0);
const due = c => c.total - ops().filter(o => o.cid == c.id).reduce((s, o) => s + o.total, 0);
const reminderDate = c => {
  if (!c?.ech || c.rappel == null || Number(c.rappel) < 0) return null;
  const d = new Date(c.ech + 'T12:00:00');
  d.setDate(d.getDate() - Number(c.rappel));
  return d;
};
const reminderText = c => {
  if (!c?.ech || c.rappel == null || Number(c.rappel) < 0) return 'Aucun rappel';
  const offset = Number(c.rappel);
  if (offset == 0) return 'Rappel le jour de l’échéance';
  return `Rappel ${offset} jour${offset > 1 ? 's' : ''} avant l’échéance`;
};
const old = () => D.ops.find(o => o.id == mod);
const px = k => old()?.lines.find(l => l.id == k)?.prix ?? D.items.find(i => i.id == k).prix;

function updateSyncBadge(onlineOk = null) {
  const el = $('syncStatus');
  if (!el) return;
  const hasSb = Boolean(D.sb?.url && D.sb?.key);
  if (!hasSb) { el.innerHTML = `<span class="sync-dot off"></span>Local seul`; return; }
  if (syncing) { el.innerHTML = `<span class="sync-dot"></span>Synchro...`; return; }
  if (D.queue.length > 0) { el.innerHTML = `<span class="sync-dot off"></span>${D.queue.length} en attente`; return; }
  if (navigator.onLine && onlineOk !== false) { el.innerHTML = `<span class="sync-dot"></span>Synchronisé`; }
  else { el.innerHTML = `<span class="sync-dot off"></span>Hors ligne`; }
}

function enqueue(kind, obj) {
  const recId = obj.id || 'cfg';
  D.queue = D.queue.filter(q => q.id !== recId);
  D.queue.push({ id: recId, kind, payload: obj, updated_at: obj.u || Date.now() });
  save();
  syncCloud();
}

async function syncCloud(silent = true) {
  if (!D.sb?.url || !D.sb?.key || !navigator.onLine || syncing) return updateSyncBadge();
  syncing = true;
  updateSyncBadge();
  const base = D.sb.url.replace(/\/+$/, '') + '/rest/v1/cyber_sync';
  const headers = {
    'apikey': D.sb.key,
    'Authorization': 'Bearer ' + D.sb.key,
    'Content-Type': 'application/json',
    'Prefer': 'resolution=merge-duplicates'
  };
  try {
    if (D.queue.length) {
      const res = await fetch(base, { method: 'POST', headers, body: JSON.stringify(D.queue) });
      if (res.ok) { D.queue = []; save(); }
    }
    const r = await fetch(base + '?select=*', {
      headers: { 'apikey': D.sb.key, 'Authorization': 'Bearer ' + D.sb.key }
    });
    if (r.ok) {
      const rows = await r.json();
      let changed = false;
      for (const row of rows) {
        if (row.kind === 'cfg') {
          if (!D.cfg || row.updated_at > (D.cfg.u || 0)) { D.cfg = row.payload; changed = true; }
        } else if (row.kind === 'item') {
          const idx = D.items.findIndex(x => x.id === row.id);
          if (idx < 0) { D.items.push(row.payload); changed = true; }
          else if (row.updated_at > (D.items[idx].u || 0)) { D.items[idx] = row.payload; changed = true; }
        } else if (row.kind === 'op') {
          const idx = D.ops.findIndex(x => x.id === row.id);
          if (idx < 0) { D.ops.push(row.payload); changed = true; }
          else if (row.updated_at > (D.ops[idx].u || 0)) { D.ops[idx] = row.payload; changed = true; }
        }
      }
      if (changed) { save(); draw(); }
      syncing = false;
      updateSyncBadge(true);
      if (!silent) alert('Synchronisation réussie !');
      return;
    }
  } catch (e) {}
  syncing = false;
  updateSyncBadge(false);
  if (!silent) alert('Impossible de joindre le serveur. Vos données restent enregistrées en local.');
}

window.addEventListener('online', () => syncCloud());
setInterval(() => syncCloud(), 20000);

const icons = {
  Accueil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
  Vendre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
  Stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  Crédits: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  Caisse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  Gérer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
};

const row = (title, sub, actions = '') => `<div class="row"><div class="row-info"><div class="row-title">${title}</div>${sub ? `<div class="row-sub">${sub}</div>` : ''}</div>${actions ? `<div class="row-actions">${actions}</div>` : ''}</div>`;
const btn = (l, f, c = '') => `<button type="button" class="${c}" onclick="${f}">${l}</button>`;
const inp = (i, p, v = '', t = 'text', lbl = '') => `<div class="field">${lbl ? `<label for="${i}">${lbl}</label>` : ''}<input id="${i}" type="${t}" placeholder="${p}" aria-label="${lbl || p}" value="${h(v)}"></div>`;
const sel = (i, a, lbl = '') => `<div class="field">${lbl ? `<label for="${i}">${lbl}</label>` : ''}<select id="${i}">${a.map(x => `<option value="${h(x)}">${h(x)}</option>`).join('')}</select></div>`;

function filterItems() {
  document.querySelectorAll('.sale-item').forEach(el => {
    el.hidden = (itemCategory != 'Tous' && el.dataset.category != itemCategory) || !el.dataset.search.includes(itemSearch);
  });
}

const modes = ['Espèces', 'Orange Money', 'Moov Money', 'Wave'];
const fileCard = `
<div class="card" style="margin-top:16px">
  <h2 style="margin-top:0">Sauvegarde & Transfert manuel</h2>
  <p style="font-size:.84rem;color:var(--text-muted);margin-top:0">Exportez ou fusionnez un fichier JSON si vous travaillez sans connexion internet.</p>
  ${btn('Exporter la sauvegarde (.json)', 'exporter()', 'btn-primary')}
  <div class="field" style="margin-top:12px;margin-bottom:0">
    <label for="impFile">Importer / Fusionner un fichier (.json)</label>
    <input id="impFile" type="file" accept=".json" onchange="importer(this.files[0])">
  </div>
</div>`;

function add(o) {
  const op = { id: id(), date: Date.now(), u: Date.now(), who: role, ...o };
  D.ops.push(op);
  save();
  enqueue('op', op);
}

function setup() {
  const p = V('p'), e = V('e');
  if (p.length < 4 || e.length < 4 || p == e) return alert('Saisissez deux codes différents de 4 chiffres minimum.');
  D.cfg = { id: 'cfg', p, e, u: Date.now() };
  save();
  enqueue('cfg', D.cfg);
  draw();
}

function login() {
  const c = V('c');
  role = (c == D.cfg.p) ? 'Patron' : (c == D.cfg.e) ? 'Employé' : null;
  if (!role) return alert('Code d’accès incorrect');
  tab = (role === 'Patron') ? 'Accueil' : 'Vendre';
  syncCloud();
  draw();
}

function setQty(k, val) {
  const i = D.items.find(x => x.id == k);
  const q = Math.max(0, Math.floor(Number(val) || 0));
  const maxStock = i.stock - sold(k) + (old()?.lines.find(l => l.id == k)?.q || 0);
  if (i.type == 'Produit' && q > maxStock) {
    alert('Stock insuffisant (maximum disponible : ' + maxStock + ')');
    cart[k] = Math.max(0, maxStock);
    if (!cart[k]) delete cart[k];
  } else if (q > 0) {
    cart[k] = q;
  } else {
    delete cart[k];
  }
  draw();
}

function qty(k, d) {
  setQty(k, (cart[k] || 0) + d);
}

function vendre() {
  const lines = Object.entries(cart).map(([k, q]) => {
    const i = D.items.find(x => x.id == k);
    return { id: k, n: i.n, q, prix: px(k) };
  });
  if (!lines.length) return alert('Ajoutez au moins un article au panier.');
  const mode = V('mode');
  const o = { t: 'vente', lines, total: lines.reduce((s, l) => s + l.q * l.prix, 0), mode, ref: V('ref'), message: V('message') };
  if (mode == 'Crédit') {
    Object.assign(o, { client: V('cl'), tel: V('tel'), ech: V('ech'), rappel: V('rappel') === '' ? -1 : Number(V('rappel')) });
    if (!o.client || !o.tel || !o.ech) return alert('Nom, téléphone et date d’échéance obligatoires.');
  }
  if (mod && role == 'Patron') {
    const v = old(), paid = v.total - due(v);
    if (paid > 0 && (mode != 'Crédit' || o.total < paid)) return alert('Des remboursements existent : annulez-les d’abord.');
    Object.assign(v, o, { u: Date.now() });
    mod = null;
    save();
    enqueue('op', v);
  } else {
    add(o);
  }
  cart = {};
  messageDraft = '';
  draw();
  alert('Vente enregistrée : ' + F(o.total));
}

function modifier(k) {
  if (role != 'Patron') return;
  mod = k;
  const v = old();
  cart = Object.fromEntries(v.lines.map(l => [l.id, l.q]));
  messageDraft = v.message || '';
  tab = 'Vendre';
  draw();
  $('mode').value = v.mode;
  $('ref').value = v.ref || '';
  $('cl').value = v.client || '';
  $('tel').value = v.tel || '';
  $('ech').value = v.ech || '';
  if ($('rappel')) $('rappel').value = v.rappel == null ? '-1' : String(v.rappel);
  $('cr').hidden = v.mode != 'Crédit';
}

function codes() {
  if (role != 'Patron') return;
  const p = V('np'), e = V('ne');
  if (p.length < 4 || e.length < 4 || p == e) return alert('Deux codes différents, 4 chiffres minimum.');
  D.cfg = { id: 'cfg', p, e, u: Date.now() };
  save();
  enqueue('cfg', D.cfg);
  draw();
  alert('Codes mis à jour');
}

function saveCloudCfg() {
  if (role != 'Patron') return;
  D.sb = { url: V('sburl'), key: V('sbkey') };
  save();
  syncCloud(false);
  draw();
}

function rembourser(k) {
  if (role != 'Patron') return;
  const c = D.ops.find(o => o.id == k), m = Number(V('m' + k));
  if (!(m > 0 && m <= due(c))) return alert('Montant invalide');
  add({ t: 'remb', cid: k, client: c.client, total: m, mode: V('s' + k) });
  draw();
}

function rappeler(k) {
  if (role != 'Patron') return;
  const c = D.ops.find(o => o.id == k);
  if (!c) return;
  const montant = F(due(c));
  const echeance = new Date(c.ech + 'T12:00:00').toLocaleDateString('fr-FR');
  const message = `Bonjour ${c.client}, rappel : votre crédit de ${montant} doit être soldé avant le ${echeance}. Merci.`;
  const tel = String(c.tel || '').replace(/\D/g, '');
  if (!tel) return alert('Numéro de téléphone manquant.');
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
}

function article() {
  if (role != 'Patron') return;
  const n = V('an'), prix = Number(V('ap')), type = V('at');
  if (!n || !(prix > 0)) return alert('Nom et prix obligatoires.');
  let i = D.items.find(x => x.id == edit);
  if (!i) { i = { id: id() }; D.items.push(i); }
  Object.assign(i, { n, prix, type, cat: V('ac') || 'Autres', unite: V('au'), stock: (Number(V('as')) || 0) + sold(i.id), u: Date.now() });
  edit = null;
  save();
  enqueue('item', i);
  draw();
}

function presetPrint(k) {
  const p = {
    print: ['Impression A4', 'page A4'],
    copy: ['Photocopie A4', 'page A4'],
    id: ['Photo identité — papier glacé (4 photos/feuille)', 'feuille A4 glacée (4 photos)']
  }[k];
  $('at').value = 'Service';
  $('an').value = p[0];
  $('au').value = p[1];
  $('ap').focus();
}

function supprimer(a, k) {
  if (role != 'Patron') return;
  const x = D[a].find(o => o.id == k);
  if (!x.del && !confirm('Confirmer cette action ?')) return;
  x.del = !x.del;
  x.u = Date.now();
  save();
  enqueue(a === 'items' ? 'item' : 'op', x);
  draw();
}

function depense() {
  if (role != 'Patron') return;
  const m = Number(V('dm'));
  if (!V('dn') || !(m > 0)) return alert('Motif et montant obligatoires.');
  add({ t: 'depense', n: V('dn'), total: m, mode: V('ds') });
  draw();
}

function exporter() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(D)], { type: 'application/json' }));
  a.download = 'cyber-' + day(Date.now()) + '-' + (role || '') + '.json';
  a.click();
}

async function importer(f) {
  if (!f) return;
  try {
    const x = JSON.parse(await f.text());
    if (!Array.isArray(x.ops) || !Array.isArray(x.items)) throw 0;
    for (const a of ['items', 'ops']) {
      for (const n of x[a]) {
        const i = D[a].findIndex(o => o.id == n.id);
        if (i < 0) D[a].push(n);
        else if (n.u > D[a][i].u) D[a][i] = n;
      }
    }
    if (x.cfg && (!D.cfg || x.cfg.u > D.cfg.u)) D.cfg = x.cfg;
    save();
    draw();
    alert('Données fusionnées avec succès.');
  } catch (e) { alert('Fichier JSON non valide'); }
}

function renderDashboard() {
  const today = day(Date.now()), month = today.slice(0, 7);
  const allOps = ops();
  const todayOps = allOps.filter(o => day(o.date) == today);
  const monthOps = allOps.filter(o => day(o.date).slice(0, 7) == month);

  const todaySales = todayOps.filter(o => o.t == 'vente').reduce((s, o) => s + o.total, 0);
  const todayCashIn = todayOps.filter(o => o.mode != 'Crédit' && o.t != 'depense').reduce((s, o) => s + o.total, 0);
  const todayExp = todayOps.filter(o => o.t == 'depense').reduce((s, o) => s + o.total, 0);
  const todayNet = todayCashIn - todayExp;
  const todayCount = todayOps.filter(o => o.t == 'vente').length;

  const monthNet = monthOps.filter(o => o.mode != 'Crédit').reduce((s, o) => s + (o.t == 'depense' ? -o.total : o.total), 0);
  const activeCredits = allOps.filter(o => o.mode == 'Crédit' && due(o) > 0);
  const totalDue = activeCredits.reduce((s, c) => s + due(c), 0);
  const lowStock = items().filter(i => i.type == 'Produit' && (i.stock - sold(i.id)) <= 5);

  const modeTotals = modes.map(m => ({
    name: m,
    val: todayOps.filter(o => o.mode == m && o.t != 'depense').reduce((s, o) => s + o.total, 0)
  }));
  const maxMode = Math.max(1, ...modeTotals.map(x => x.val));

  const rank = {};
  allOps.filter(o => o.t == 'vente').forEach(o => (o.lines || []).forEach(l => {
    if (!rank[l.n]) rank[l.n] = { q: 0, rev: 0 };
    rank[l.n].q += l.q;
    rank[l.n].rev += l.q * l.prix;
  }));
  const topItems = Object.entries(rank).sort((a, b) => b[1].rev - a[1].rev).slice(0, 5);

  let html = `<h2>Tableau de bord Patron <span class="badge">${new Date().toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span></h2>`;
  html += `<div class="kpi-grid">
    <div class="kpi primary"><div class="kpi-label">Ventes du jour</div><div class="kpi-val">${F(todaySales)}</div><div class="kpi-sub">${todayCount} ticket${todayCount > 1 ? 's' : ''}</div></div>
    <div class="kpi success"><div class="kpi-label">Net en caisse</div><div class="kpi-val">${F(todayNet)}</div><div class="kpi-sub">Dépenses : ${F(todayExp)}</div></div>
    <div class="kpi danger"><div class="kpi-label">Crédits à recouvrer</div><div class="kpi-val">${F(totalDue)}</div><div class="kpi-sub">${activeCredits.length} client${activeCredits.length > 1 ? 's' : ''}</div></div>
    <div class="kpi accent"><div class="kpi-label">Bilan du mois</div><div class="kpi-val">${F(monthNet)}</div><div class="kpi-sub">Encaissé net</div></div>
  </div>`;

  html += `<div class="grid-2" style="margin-bottom:16px">
    ${btn('+ Nouvelle vente', "tab='Vendre';draw()", 'btn-accent')}
    ${btn('Synchroniser maintenant', 'syncCloud(false)', '')}
  </div>`;

  html += `<div class="card"><h2 style="margin-top:0">Encaissements du jour par canal</h2>
    ${modeTotals.map(m => `
      <div class="stat-bar-wrap">
        <div class="stat-bar-head"><span>${h(m.name)}</span><span>${F(m.val)}</span></div>
        <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${Math.round((m.val / maxMode) * 100)}%"></div></div>
      </div>`).join('')}
  </div>`;

  if (lowStock.length) {
    html += `<h2>Alertes stock faible</h2>` + lowStock.map(i => row(h(i.n), h(i.cat || 'Autres'), `<span class="badge warn">${i.stock - sold(i.id)} restant(s)</span>`)).join('');
  }
  if (topItems.length) {
    html += `<h2>Top services & produits</h2>` + topItems.map(([name, st], idx) => row(`#${idx + 1} · ${h(name)}`, `${st.q} unité(s) vendue(s)`, `<b>${F(st.rev)}</b>`)).join('');
  }
  return html;
}

function draw() {
  const m = $('m');
  $('n').innerHTML = '';
  updateSyncBadge();
  $('who').innerHTML = role ? `<button type="button" class="header-btn" onclick="role=null;cart={};mod=null;draw()">${h(role)} · Quitter</button>` : '';

  if (!D.cfg) return m.innerHTML = `
    <div class="auth-box">
      <div class="card">
        <h2 style="margin-top:0">Configuration initiale</h2>
        <p style="font-size:.86rem;color:var(--text-muted);margin-top:0">Créez deux codes différents (4 chiffres minimum) ou importez les données du Patron.</p>
        ${inp('p', '••••', '', 'password', 'Code secret Patron')}
        ${inp('e', '••••', '', 'password', 'Code secret Employé')}
        ${btn('Initialiser Caisse Cyber', 'setup()', 'btn-primary')}
      </div>
      ${fileCard}
    </div>`;

  if (!role) return m.innerHTML = `
    <div class="auth-box">
      <div class="card">
        <h2 style="margin-top:0">Connexion</h2>
        <p style="font-size:.86rem;color:var(--text-muted);margin-top:0">Entrez votre code personnel (Patron ou Employé).</p>
        ${inp('c', '••••', '', 'password', 'Code d’accès')}
        ${btn('Ouvrir la session', 'login()', 'btn-primary')}
      </div>
    </div>`;

  const P = (role === 'Patron');
  const allowedTabs = P ? ['Accueil', 'Vendre', 'Stock', 'Crédits', 'Caisse', 'Gérer'] : ['Vendre', 'Stock'];
  if (!allowedTabs.includes(tab)) tab = allowedTabs[0];

  const creditCount = ops().filter(o => o.mode == 'Crédit' && due(o) > 0).length;
  const lowCount = items().filter(i => i.type == 'Produit' && (i.stock - sold(i.id)) <= 5).length;

  $('n').innerHTML = allowedTabs.map(t => {
    const badge = (P && t == 'Crédits' && creditCount) ? `<span class="nav-dot">${creditCount}</span>` : (t == 'Stock' && lowCount) ? `<span class="nav-dot">${lowCount}</span>` : '';
    return `<button type="button" class="${t == tab ? 'on' : ''}" onclick="if(mod){mod=null;cart={}}tab='${t}';draw()">${icons[t] || ''}<span>${t}</span>${badge}</button>`;
  }).join('');

  let s = '';

  if (tab == 'Accueil' && P) {
    s = renderDashboard();
  }

  if (tab == 'Vendre') {
    s += `<h2>Point de vente ${mod ? '<span class="badge warn">Mode modification</span>' : ''}</h2>`;
    if (!P) {
      s += `<div style="display:flex;justify-content:flex-end;margin-bottom:10px">${btn('Actualiser le catalogue', 'syncCloud(false)', 'btn-sm')}</div>`;
    }
    if (mod && P) s += `<div class="card" style="border-color:var(--accent);padding:10px 14px;font-size:.85rem">Vous modifiez une vente existante. Changez d'onglet pour annuler.</div>`;
    const categories = [...new Set(items().map(i => i.cat || 'Autres'))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (!categories.includes(itemCategory)) itemCategory = 'Tous';
    if (items().length) {
      s += `<div class="search-bar"><input id="itemSearch" type="search" placeholder="Rechercher un service ou produit..." aria-label="Rechercher"><select id="itemCategory" aria-label="Catégorie"><option value="Tous">Toutes catégories</option>${categories.map(c => `<option value="${h(c)}">${h(c)}</option>`).join('')}</select></div>`;
    }
    const listHtml = D.items.filter(i => !i.del || cart[i.id]).map(i => {
      const cat = i.cat || 'Autres';
      const q = cart[i.id] || 0;
      const rem = i.type == 'Produit' ? i.stock - sold(i.id) : null;
      const sub = `<span class="badge neutral">${h(cat)}</span> <b>${F(px(i.id))}</b> / ${h(i.unite || 'unité')}${rem !== null ? ` · <span class="${rem <= 5 ? 'r' : ''}">${rem} dispo</span>` : ''}`;
      const acts = (q ? btn('−', `qty('${i.id}',-1)`, 'btn-qty') + `<input class="qty-input" type="number" min="0" value="${q}" aria-label="Quantité" onchange="setQty('${i.id}',this.value)">` : '') + btn('+', `qty('${i.id}',1)`, 'btn-qty plus');
      return `<div class="row sale-item" data-category="${h(cat)}" data-search="${h((i.n + ' ' + cat).toLocaleLowerCase())}"><div class="row-info"><div class="row-title">${h(i.n)}</div><div class="row-sub">${sub}</div></div><div class="row-actions">${acts}</div></div>`;
    }).join('');

    s += listHtml || `<div class="empty">Aucun article disponible.${P ? ' Ajoutez vos services dans l’onglet « Gérer ».' : ' Synchronisez ou demandez au patron de créer les articles.'}</div>`;

    const cartTotal = Object.entries(cart).reduce((a, [k, q]) => a + q * px(k), 0);
    s += `<div class="card checkout-card" style="margin-top:16px">
      <div class="total-banner"><span>Total à encaisser</span><strong>${F(cartTotal)}</strong></div>
      ${sel('mode', [...modes, 'Crédit'], 'Mode de règlement')}
      ${inp('ref', 'Ex. ID transaction OM / Wave', '', 'text', 'Référence Mobile Money (facultatif)')}
      ${inp('message', 'Ex. Impression mémoire 45 pages, client Moussa...', messageDraft, 'text', 'Note / Message sur la vente')}
      <div id="cr" hidden>
        ${inp('cl', 'Nom complet du client', '', 'text', 'Client à créditer')}
        ${inp('tel', 'Ex. 70 00 00 00', '', 'tel', 'Numéro de téléphone')}
        ${inp('ech', '', '', 'date', 'Date d’échéance')}
        <div class="field">
          <label for="rappel">Rappel du crédit</label>
          <select id="rappel">
            <option value="-1">Aucun rappel</option>
            <option value="0">Le jour de l’échéance</option>
            <option value="1">1 jour avant</option>
            <option value="3">3 jours avant</option>
            <option value="7">7 jours avant</option>
          </select>
        </div>
      </div>
      ${btn('Enregistrer le paiement', 'vendre()', 'btn-accent')}
    </div>`;
  }

  if (tab == 'Stock') {
    s += `<h2>Consultation du stock <span class="badge">${items().length} articles</span></h2>`;
    if (!P) {
      s += `<div style="display:flex;justify-content:flex-end;margin-bottom:10px">${btn('Actualiser le stock', 'syncCloud(false)', 'btn-sm')}</div>`;
    }
    s += items().map(i => {
      const r = i.stock - sold(i.id);
      const badge = i.type == 'Produit' ? `<span class="badge ${r <= 5 ? 'warn' : 'ok'}">${r} en stock</span>` : `<span class="badge">Service</span>`;
      return row(h(i.n), `<span class="badge neutral">${h(i.cat || 'Autres')}</span> <b>${F(i.prix)}</b> / ${h(i.unite || 'unité')}`, badge);
    }).join('') || '<div class="empty">Aucun article enregistré par le patron.</div>';
  }

  if (tab == 'Crédits' && P) {
    const creds = ops().filter(o => o.mode == 'Crédit' && due(o) > 0);
    s += `<h2>Crédits clients <span class="badge ${creds.length ? 'warn' : ''}">${creds.length} en cours</span></h2>`;
    s += creds.map(c => {
      const rd = reminderDate(c);
      const isOverdue = c.ech < day(Date.now());
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const reminderDay = rd ? new Date(rd) : null;
      if (reminderDay) reminderDay.setHours(0, 0, 0, 0);
      const reminderStatus = reminderDay ? (reminderDay <= today ? '<span class="badge warn">Rappel à envoyer</span>' : `<span class="badge neutral">Rappel : ${rd.toLocaleDateString('fr-FR')}</span>`) : '<span class="badge neutral">Sans rappel</span>';
      return `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px">
          <div><strong style="font-size:1.02rem">${h(c.client)}</strong><div class="row-sub">Tél : ${h(c.tel)} · Accordé par ${h(c.who)}</div></div>
          <span class="badge warn">Reste : ${F(due(c))}</span>
        </div>
        <div class="row-sub ${isOverdue ? 'r' : ''}" style="margin-bottom:8px">Échéance : <b>${h(c.ech)}</b> · Détail : ${c.lines.map(l => l.q + ' × ' + h(l.n)).join(', ')}</div>
        <div class="row-sub" style="margin-bottom:10px">${reminderStatus}<span class="badge neutral">${h(reminderText(c))}</span></div>
        <div class="grid-2">${inp('m' + c.id, 'Montant versé', '', 'number', 'Montant (F)')}${sel('s' + c.id, modes, 'Mode')}</div>
        ${btn('Rappeler par WhatsApp', `rappeler('${c.id}')`, 'btn-primary')}
        ${btn('Enregistrer le versement', `rembourser('${c.id}')`, 'btn-primary')}
      </div>`;
    }).join('') || '<div class="empty">Aucun crédit impayé actuellement.</div>';
  }

  if (tab == 'Caisse' && P) {
    const j = ops().filter(o => day(o.date) == day(Date.now()));
    const tot = (a, x) => a.filter(o => o.mode == x).reduce((s, o) => s + (o.t == 'depense' ? -o.total : o.total), 0);
    s += `<h2>Journal de caisse (Aujourd'hui)</h2>`;
    s += [...modes, 'Crédit'].map(x => row(x == 'Crédit' ? 'Crédits accordés (non encaissés)' : x, '', `<b>${F(tot(j, x))}</b>`)).join('');
    const mo = ops().filter(o => day(o.date).slice(0, 7) == day(Date.now()).slice(0, 7));
    s += row('Total net encaissé ce mois', 'Dépenses déduites', `<span class="badge ok" style="font-size:.9rem">${F(modes.reduce((a, x) => a + tot(mo, x), 0))}</span>`);
    s += `<h2>Historique des opérations</h2>`;
    s += D.ops.sort((a, b) => b.date - a.date).slice(0, 100).map(o => {
      const label = o.t == 'vente' ? o.lines.map(l => l.q + ' × ' + h(l.n)).join(', ') : o.t == 'remb' ? 'Remboursement : ' + h(o.client) : 'Dépense : ' + h(o.n);
      const sub = `${new Date(o.date).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${h(o.mode)} ${o.ref ? '(' + h(o.ref) + ')' : ''} · <b>${h(o.who)}</b>${o.message ? '<br>Note : ' + h(o.message) : ''}`;
      const acts = `<b class="${o.t == 'depense' ? 'r' : ''}">${o.t == 'depense' ? '−' : ''}${F(o.total)}</b>`
        + (o.t == 'vente' && !o.del ? btn('Éditer', `modifier('${o.id}')`, 'btn-sm') : '')
        + btn(o.del ? 'Rétablir' : 'Annuler', `supprimer('ops','${o.id}')`, 'btn-sm btn-danger');
      return row(o.del ? `<s>${label}</s>` : label, sub, acts);
    }).join('') || '<div class="empty">Aucune opération enregistrée.</div>';
    s += fileCard;
  }

  if (tab == 'Gérer' && P) {
    const i = D.items.find(x => x.id == edit) || {};
    s += `<h2>${edit ? 'Modifier l’article' : 'Ajouter un service ou produit'}</h2>
    <div class="card">
      ${inp('an', 'Ex. Impression couleur A4', i.n, 'text', 'Désignation')}
      <div class="grid-2">
        ${sel('at', i.type == 'Produit' ? ['Produit', 'Service'] : ['Service', 'Produit'], 'Type')}
        ${inp('ac', 'Ex. Secrétariat, Boissons', i.cat || 'Autres', 'text', 'Catégorie')}
      </div>
      <div class="grid-2">
        ${inp('ap', 'Ex. 100', i.prix, 'number', 'Prix unitaire (F)')}
        ${inp('au', 'Ex. page, heure, bouteille', i.unite, 'text', 'Unité')}
      </div>
      <label style="font-size:.78rem;color:var(--text-muted);font-weight:600">Raccourcis secrétariat :</label>
      <div class="presets">
        ${btn('Impression A4', "presetPrint('print')")}
        ${btn('Photocopie A4', "presetPrint('copy')")}
        ${btn('Photos ID glacé', "presetPrint('id')")}
      </div>
      ${inp('as', 'Laisser vide si service', edit ? i.stock - sold(edit) : '', 'number', 'Stock disponible (produits uniquement)')}
      <div style="display:flex;gap:8px">
        ${btn(edit ? 'Mettre à jour' : 'Enregistrer l’article', 'article()', 'btn-primary')}
        ${edit ? btn('Annuler', 'edit=null;draw()', '') : ''}
      </div>
    </div>`;

    s += `<h2>Catalogue (${items().length})</h2>`;
    s += items().map(x => row(
      h(x.n),
      `<span class="badge neutral">${h(x.type || 'Service')}</span> ${h(x.cat || 'Autres')} · <b>${F(x.prix)}</b> / ${h(x.unite || 'unité')}`,
      btn('Éditer', `edit='${x.id}';draw()`, 'btn-sm') + btn('Suppr.', `supprimer('items','${x.id}')`, 'btn-sm btn-danger')
    )).join('');

    s += `<h2>Enregistrer une dépense</h2>
    <div class="card">
      ${inp('dn', 'Ex. Achat rame papier A4', '', 'text', 'Motif de la dépense')}
      <div class="grid-2">${inp('dm', 'Ex. 3500', '', 'number', 'Montant (F)')}${sel('ds', modes, 'Payé par')}</div>
      ${btn('Valider la dépense', 'depense()', 'btn-primary')}
    </div>`;

    s += `<h2>Synchronisation Cloud (Supabase)</h2>
    <div class="card">
      <p style="font-size:.84rem;color:var(--text-muted);margin-top:0">Configurez l'URL et la clé publique (anon) de votre projet Supabase pour synchroniser automatiquement les appareils Patron et Employé.</p>
      ${inp('sburl', 'https://xxxx.supabase.co', D.sb?.url || '', 'url', 'URL du projet Supabase')}
      ${inp('sbkey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6...', D.sb?.key || '', 'text', 'Clé publique (anon / publishable)')}
      ${btn('Enregistrer et synchroniser', 'saveCloudCfg()', 'btn-primary')}
    </div>`;

    s += `<h2>Sécurité & Codes d'accès</h2>
    <div class="card">
      <div class="grid-2">${inp('np', '••••', '', 'password', 'Nouveau code Patron')}${inp('ne', '••••', '', 'password', 'Nouveau code Employé')}</div>
      ${btn('Mettre à jour les codes', 'codes()', 'btn-primary')}
    </div>`;
  }

  m.innerHTML = s;

  if ($('mode')) $('mode').onchange = e => $('cr').hidden = e.target.value != 'Crédit';
  if ($('message')) $('message').oninput = e => { messageDraft = e.target.value; };
  if ($('itemSearch')) {
    $('itemSearch').value = itemSearch;
    $('itemSearch').oninput = e => { itemSearch = e.target.value.toLocaleLowerCase(); filterItems(); };
    $('itemCategory').value = itemCategory;
    $('itemCategory').onchange = e => { itemCategory = e.target.value; filterItems(); };
    filterItems();
  }
}

draw();
syncCloud();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
