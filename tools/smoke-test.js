// Headless end-to-end test: DOM stub + real app code. Covers auth, roles, access matrix, link crawl,
// button clicks, form-driven CRUD, admin user management, session expiry.
// Run: node tools/smoke-test.js
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');

/* ---------------- DOM stub ---------------- */
const byId = {};
function mkNode(tag) {
  const n = { tagName: (tag || '').toUpperCase(), nodeType: 1, children: [], attrs: {}, style: {}, listeners: {}, className: '', parentNode: null, value: '', checked: false, _text: '' };
  n.classList = {
    contains: c => (' ' + n.className + ' ').includes(' ' + c + ' '),
    add: c => { if (!n.classList.contains(c)) n.className = (n.className + ' ' + c).trim(); },
    remove: c => { n.className = (' ' + n.className + ' ').replace(' ' + c + ' ', ' ').trim(); },
    toggle: (c, f) => { const on = f === undefined ? !n.classList.contains(c) : f; on ? n.classList.add(c) : n.classList.remove(c); return on; }
  };
  n.setAttribute = (k, v) => { n.attrs[k] = v; if (k === 'value') n.value = v; if (k === 'id') byId[v] = n; if (k === 'class') n.className = v; if (k === 'checked') n.checked = true; };
  n.getAttribute = k => (k in n.attrs ? n.attrs[k] : null);
  n.appendChild = c => { if (c.parentNode) c.parentNode.children = c.parentNode.children.filter(x => x !== c); c.parentNode = n; n.children.push(c); return c; };
  n.replaceChildren = (...cs) => { n.children.forEach(c => { c.parentNode = null; }); n.children = []; cs.forEach(c => c && n.appendChild(c)); n._text = ''; };
  n.remove = () => { if (n.parentNode) n.parentNode.children = n.parentNode.children.filter(x => x !== n); n.parentNode = null; };
  n.addEventListener = (e, f) => { (n.listeners[e] = n.listeners[e] || []).push(f); };
  n.removeEventListener = () => {};
  n.focus = () => {}; n.click = () => fire(n, 'click');
  n.closest = sel => { let p = n.parentNode; while (p) { if (matches(p, sel)) return p; p = p.parentNode; } return null; };
  n.querySelectorAll = sel => qsa(n, sel);
  n.querySelector = sel => qsa(n, sel)[0] || null;
  n.getContext = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  Object.defineProperty(n, 'textContent', { get() { return n._text + n.children.map(textOf).join(''); }, set(v) { n.children = []; n._text = String(v); } });
  Object.defineProperty(n, 'innerHTML', { get() { return n._text; }, set(v) { n._text = String(v); } });
  Object.defineProperty(n, 'clientWidth', { get() { return 600; } });
  return n;
}
function textOf(n) { return n.nodeType === 3 ? n.text : n.textContent; }
function matches(n, simple) {
  if (n.nodeType !== 1) return false;
  const m = simple.match(/^([a-zA-Z0-9]+)?(#[\w-]+)?((?:\.[\w-]+)*)$/);
  if (!m) return false;
  if (m[1] && n.tagName !== m[1].toUpperCase()) return false;
  if (m[2] && n.attrs.id !== m[2].slice(1)) return false;
  if (m[3] && !m[3].split('.').filter(Boolean).every(c => n.classList.contains(c))) return false;
  return true;
}
function walk(n, fn) { n.children.forEach(c => { if (c.nodeType === 1) { fn(c); walk(c, fn); } }); }
function qsa(root, sel) {
  const out = [];
  sel.split(',').map(s => s.trim()).forEach(group => {
    const parts = group.split(/\s+/);
    let scope = [root];
    parts.forEach(p => { const next = []; scope.forEach(s => walk(s, c => { if (matches(c, p)) next.push(c); })); scope = [...new Set(next)]; });
    scope.forEach(x => { if (!out.includes(x)) out.push(x); });
  });
  return out;
}
function fire(n, type, extra) {
  const ev = Object.assign({ type, target: n, preventDefault() {}, stopPropagation() {}, key: '' }, extra || {});
  (n.listeners[type] || []).forEach(f => f.call(n, ev));
}
function all(rootNode, pred) { const out = []; walk(rootNode, c => { if (pred(c)) out.push(c); }); return out; }

const body = mkNode('body'), html = mkNode('html'), head = mkNode('head');
['sidebar', 'topbar', 'view', 'toasts', 'modal-root'].forEach(id => { const n = mkNode('div'); n.setAttribute('id', id); body.appendChild(n); });
const docL = {};
const document = {
  readyState: 'complete', body, documentElement: html, head,
  createElement: t => {
    const n = mkNode(t);
    if (t === 'script') Object.defineProperty(n, 'src', { set(v) { setTimeout(() => { try { vm.runInContext(fs.readFileSync(path.join(root, v), 'utf8'), ctx, { filename: v }); n.onload && n.onload(); } catch (e) { n.onerror && n.onerror(e); } }, 0); } });
    return n;
  },
  createTextNode: t => ({ nodeType: 3, text: t }),
  querySelector: s => (s[0] === '#' ? byId[s.slice(1)] || null : qsa(body, s)[0] || null),
  getElementById: id => byId[id] || null,
  querySelectorAll: s => qsa(body, s),
  addEventListener: (e, f) => { (docL[e] = docL[e] || []).push(f); }, removeEventListener() {}
};
const store = {};
const winL = {};
let _hash = '';
const location = { get hash() { return _hash; }, set hash(v) { v = String(v); if (v[0] !== '#') v = '#' + v; if (v !== _hash) { _hash = v; setTimeout(() => (winL.hashchange || []).forEach(f => f({})), 0); } } };
const window = { document, location,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  addEventListener: (e, f) => { (winL[e] = winL[e] || []).push(f); }, removeEventListener() {}, dispatchEvent() {},
  matchMedia: () => ({ matches: false }), scrollTo() {}, devicePixelRatio: 1,
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class {}, Event: class {}, requestAnimationFrame: f => f() };
const ctx = vm.createContext(Object.assign(window, { window, localStorage: window.localStorage, console, setTimeout, clearTimeout, setInterval: () => 0,
  getComputedStyle: () => ({ getPropertyValue: () => '#888' }), URLSearchParams, history: { back() {} }, navigator: { clipboard: { writeText: () => Promise.resolve() } } }));
ctx.Promise = Promise;

/* ---------------- helpers ---------------- */
let failures = 0;
const fail = m => { failures++; console.log('  FAIL:', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
process.on('unhandledRejection', e => fail('unhandled rejection: ' + (e && e.stack || e)));
process.on('uncaughtException', e => fail('uncaught exception: ' + (e && e.stack || e)));
const view = byId['view'], modalRoot = byId['modal-root'], sidebar = byId['sidebar'], topbar = byId['topbar'];
let A;
const viewText = () => textOf(view);
async function settle() {
  await sleep(8);
  for (let i = 0; i < 150; i++) {
    const busy = viewText().includes('Loading') || all(view, c => c.classList.contains('spinner')).length;
    if (!busy) break;
    await sleep(15);
  }
  await sleep(5);
}
async function go(h) { const same = location.hash === h; location.hash = h; if (same) A.route(); await settle(); }
const btns = (rootNode, label) => all(rootNode, c => c.tagName === 'BUTTON' && textOf(c).trim() === label);
const links = (rootNode) => all(rootNode, c => c.tagName === 'A' && c.attrs.href);
const hasText = (t) => viewText().includes(t);
const inView = (id) => all(view, c => c.attrs.id === id)[0] || null;   // byId keeps detached nodes, so check what is really on screen
async function signIn(email, pw) {
  await go('#/login');
  const form = byId['login-form'];
  if (!form) { fail('login form missing'); return false; }
  byId['login-email'].value = email; byId['login-password'].value = pw;
  fire(form, 'submit');
  await settle();
  await sleep(30);
  await settle();
  return !!A.Auth.current();
}
async function signOutUI() { const b = byId['signout-top']; if (b) fire(b, 'click'); await settle(); await sleep(20); }
function resetAll() { A.Store.resetAll(); A.Auth.resetDemoUsers(); }

/* ---------------- expectations (independent of app code) ---------------- */
const G = {
  DR: ['security_alerts', 'incidents', 'playbooks', 'detection_rules', 'log_sources'],
  AV: ['assets', 'vulnerabilities', 'patch_jobs', 'certificates'],
  IA: ['user_accounts', 'privileged_access', 'access_reviews'],
  NE: ['firewall_rules', 'endpoints'],
  TI: ['threat_actors', 'phishing_reports'],
  RC: ['risk_register', 'audits', 'compliance_controls', 'vendor_risk']
};
const ALL = [].concat(...Object.values(G));
const EXPECT = {
  admin: Object.fromEntries(ALL.map(m => [m, 'rwd'])),
  analyst: Object.assign({}, ...G.DR.map(m => ({ [m]: 'rw' })), ...G.TI.map(m => ({ [m]: 'rwd' })), ...G.NE.map(m => ({ [m]: 'r' })), ...G.AV.map(m => ({ [m]: 'r' }))),
  engineer: Object.assign({}, ...G.AV.map(m => ({ [m]: 'rwd' })), ...G.NE.map(m => ({ [m]: 'rw' })), ...G.IA.map(m => ({ [m]: 'r' })), ...G.DR.map(m => ({ [m]: 'r' }))),
  auditor: Object.assign({}, ...G.RC.map(m => ({ [m]: 'rw' })), ...[...G.DR, ...G.AV, ...G.IA, ...G.NE, ...G.TI].map(m => ({ [m]: 'r' })))
};
const USERS = { admin: ['admin@sentinelops.demo', 'Admin@123'], analyst: ['analyst@sentinelops.demo', 'Analyst@123'], engineer: ['engineer@sentinelops.demo', 'Engineer@123'], auditor: ['auditor@sentinelops.demo', 'Auditor@123'] };
const HEADINGS = { admin: 'Recent activity', analyst: 'Triage queue', engineer: 'Certificates expiring soon', auditor: 'Ineffective controls' };

(async () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...index.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  scripts.forEach(s => { try { vm.runInContext(fs.readFileSync(path.join(root, s), 'utf8'), ctx, { filename: s }); } catch (e) { fail(s + ': ' + e.message); } });
  A = ctx.Sec;
  console.log('scripts:', scripts.length, '| modules:', A.order.length);
  if (A.order.length !== 20) fail('expected 20 modules, got ' + A.order.length);
  // index.html references every file that exists
  fs.readdirSync(path.join(root, 'js/modules')).forEach(f => { if (!index.includes('js/modules/' + f)) fail(f + ' not referenced in index.html'); });

  console.log('1. SHA-256 matches Node crypto');
  ['', 'abc', 'Admin@123', 'salt:pässwörd✓', 'x'.repeat(200)].forEach(s => { if (A.Auth.sha256(s) !== crypto.createHash('sha256').update(s, 'utf8').digest('hex')) fail('sha256 mismatch for ' + JSON.stringify(s.slice(0, 20))); });

  console.log('2. Data loads, insights/validation for every module');
  let rowsTotal = 0;
  for (const id of A.order) {
    const m = A.modules[id];
    const rows = await A.Store.rows(id);
    rowsTotal += rows.length;
    if (rows.length !== m.seedCount) fail(id + ' row count');
    const ins = m.insights(rows);
    if (!ins.cards.length || !ins.charts.length) fail(id + ' insights');
    m.alerts(rows);
    if (m.validate(rows[0]).length) fail(id + ' seed row rejected by validate');
    if (!m.validate(Object.assign({}, rows[0], { name: 'x' })).length) fail(id + ' validate missed bad name');
  }
  console.log('   rows:', rowsTotal);

  console.log('3. Unauthenticated access is redirected to sign-in');
  for (const h of ['#/dashboard', '#/m/assets', '#/m/assets/5', '#/admin/users', '#/analytics', '#/profile']) {
    await go(h); await sleep(30); await settle();
    if (!location.hash.startsWith('#/login')) fail(h + ' did not redirect to login, at ' + location.hash);
    if (!byId['login-form']) fail(h + ' login form not rendered');
    if (sidebar.children.length || topbar.children.length) fail(h + ' shell visible while signed out');
  }
  await go('#/m/assets/5'); await sleep(30);
  if (!decodeURIComponent(location.hash).includes('next=/m/assets/5')) fail('next param missing: ' + location.hash);

  console.log('4. Sign-in errors, lockout, disabled account');
  let ok = await signIn('analyst@sentinelops.demo', 'wrong');
  if (ok || !viewText().includes('Invalid email or password')) fail('wrong password should error');
  ok = await signIn('', '');
  if (ok || !viewText().includes('Enter your email and password')) fail('empty creds should error');
  ok = await signIn('contractor@sentinelops.demo', 'Contract@123');
  if (ok || !viewText().includes('disabled')) fail('disabled account should be blocked');
  for (let i = 0; i < 5; i++) await signIn('ghost@nowhere.com', 'bad' + i);
  if (!viewText().includes('Locked') && !viewText().includes('Too many')) fail('lockout message missing');
  // pw toggle button
  const tg = byId['toggle-pw']; fire(tg, 'click');
  if (byId['login-password'].attrs.type !== 'text') fail('show password toggle');
  fire(tg, 'click');
  // demo "Use" buttons fill the form
  const useBtn = all(view, c => c.classList.contains('demo-use'))[0]; fire(useBtn, 'click');
  if (!byId['login-email'].value.includes('@')) fail('demo Use button did not fill email');
  const forgot = byId['forgot-pw']; fire(forgot, 'click');
  if (!textOf(modalRoot).includes('administrator')) fail('forgot password modal');
  modalRoot.replaceChildren();
  if (A.Auth.current()) fail('nobody should be signed in yet');

  const ONLY = process.env.ONLY_ROLE, SKIP_CLICKS = !!process.env.SKIP_CLICKS, ROLES_ONLY = !!process.env.ROLES_ONLY;
  const finish = () => { console.log(failures ? '\n' + failures + ' FAILURE(S)' : '\nALL CHECKS PASSED'); process.exit(failures ? 1 : 0); };
  for (const role of Object.keys(USERS)) {
    if (ONLY && role !== ONLY) continue;
    console.log('5.' + role + '. role walkthrough');
    A.Store.resetAll();
    const exp = EXPECT[role];
    ok = await signIn(...USERS[role]);
    if (!ok) { fail(role + ' could not sign in'); continue; }
    if (location.hash !== '#/dashboard' && !location.hash.startsWith('#/dashboard')) fail(role + ' not on dashboard: ' + location.hash);
    await go('#/dashboard'); await sleep(60); await settle();
    if (!hasText('Welcome back')) fail(role + ' dashboard greeting');
    if (!hasText(HEADINGS[role])) fail(role + ' dashboard missing "' + HEADINGS[role] + '"');
    Object.keys(HEADINGS).filter(r => r !== role).forEach(r => { if (hasText(HEADINGS[r]) && HEADINGS[r] !== HEADINGS[role]) fail(role + ' dashboard leaks ' + r + ' section'); });
    if (!all(view, c => c.classList.contains('stat')).length) fail(role + ' dashboard has no KPI cards');
    if (hasText('Something went wrong')) fail(role + ' dashboard error');
    // sidebar shows exactly the readable modules
    const sideMods = all(sidebar, c => c.attrs['data-mod']).map(c => c.attrs['data-mod']).sort();
    const wantMods = Object.keys(exp).sort();
    if (JSON.stringify(sideMods) !== JSON.stringify(wantMods)) fail(role + ' sidebar modules ' + sideMods.length + ' != expected ' + wantMods.length);
    const adminLinks = links(sidebar).filter(a => a.attrs.href.startsWith('#/admin')).length;
    if ((role === 'admin') !== (adminLinks === 2)) fail(role + ' admin links in sidebar: ' + adminLinks);
    if (!textOf(topbar).includes(A.Auth.ROLES[role].label)) fail(role + ' topbar role label');

    // access matrix
    for (const id of ALL) {
      const p = exp[id] || '';
      await go('#/m/' + id);
      const denied = hasText('Access denied');
      if (p.includes('r')) {
        if (denied) fail(role + ' wrongly denied ' + id);
        if (!hasText(A.modules[id].title)) fail(role + ' ' + id + ' title missing');
        if (hasText('Something went wrong')) fail(role + ' ' + id + ' error');
        const hasAdd = btns(view, '＋ Add record').length === 1;
        if (hasAdd !== p.includes('w')) fail(role + ' ' + id + ' Add button=' + hasAdd + ' expected ' + p.includes('w'));
        if ((!p.includes('w')) !== hasText('Read-only access')) fail(role + ' ' + id + ' read-only badge');
        const edits = btns(view, 'Edit').length, dels = btns(view, 'Delete').length;
        if ((edits > 0) !== p.includes('w')) fail(role + ' ' + id + ' Edit buttons=' + edits);
        if ((dels > 0) !== p.includes('d')) fail(role + ' ' + id + ' Delete buttons=' + dels);
        if (!all(view, c => c.tagName === 'TR').length) fail(role + ' ' + id + ' empty table');
      } else if (!denied) fail(role + ' should be denied ' + id);
    }
    // detail route enforcement
    const forbidden = ALL.find(id => !(exp[id] || '').includes('r'));
    if (forbidden) { await go('#/m/' + forbidden + '/1'); if (!hasText('Access denied')) fail(role + ' detail not denied for ' + forbidden); }
    await go('#/m/assets/1'); if (!hasText('Record 1 of') && !hasText('Access denied')) fail(role + ' detail page render');
    // admin routes
    for (const h of ['#/admin/users', '#/admin/audit']) {
      await go(h);
      if ((role === 'admin') === hasText('Access denied')) fail(role + ' ' + h + ' access wrong');
    }
    // analytics + search respect permissions
    await go('#/analytics?m=risk_register');
    const optTexts = all(view, c => c.tagName === 'OPTION').map(textOf).join('|');
    if (optTexts.includes('Risk Register') !== !!(exp.risk_register || '').includes('r')) fail(role + ' analytics module list leaks risk_register');
    if (hasText('Something went wrong')) fail(role + ' analytics error');
    await go('#/search?q=RIS-0100'); await sleep(200); await settle(); await sleep(200);
    if (hasText('Risk Register') !== !!(exp.risk_register || '').includes('r')) fail(role + ' search leaks risk_register results');
    await go('#/search?q=SEC-0100'); await sleep(300); await settle(); await sleep(300);
    if (hasText('Alert Queue') !== !!(exp.security_alerts || '').includes('r')) fail(role + ' search alert results');
    // profile, settings, about
    await go('#/profile'); if (!hasText(A.Auth.ROLES[role].label) || !hasText('Change password')) fail(role + ' profile');
    await go('#/settings'); if ((role === 'admin') !== hasText('Reset all record changes')) fail(role + ' settings admin-only section');
    await go('#/about'); if (!hasText('About SentinelOps')) fail(role + ' about');
    await go('#/nonsense'); if (!hasText('Not found')) fail(role + ' 404 page');

    console.log('6.' + role + '. link crawl');
    const seen = new Set(), queue = ['#/dashboard', '#/profile', '#/settings', '#/about', '#/analytics', '#/search'];
    const detailCount = {};   // record pages: visit up to 4 per module (every other page type is crawled exhaustively)
    let pages = 0, skipped = 0;
    while (queue.length) {
      const h = queue.shift();
      if (seen.has(h)) continue; seen.add(h);
      const dm = h.match(/^#\/m\/([^/]+)\/[^/]+$/);
      if (dm) { detailCount[dm[1]] = (detailCount[dm[1]] || 0) + 1; if (detailCount[dm[1]] > 4) { skipped++; continue; } }
      await go(h); pages++;
      if (hasText('Access denied')) fail(role + ' crawl: link leads to Access denied: ' + h);
      if (hasText('Not found')) fail(role + ' crawl: dead link ' + h);
      if (hasText('Something went wrong')) fail(role + ' crawl: error at ' + h);
      if (!viewText().trim()) fail(role + ' crawl: blank page ' + h);
      [...links(view), ...links(sidebar), ...links(topbar)].forEach(a => { const t = a.attrs.href; if (t.startsWith('#/') && !seen.has(t) && !queue.includes(t)) queue.push(t); });
    }
    console.log('   pages crawled:', pages, '| record pages sampled out:', skipped, '| unique links seen:', seen.size);
    if (queue.length) fail(role + ' crawl left ' + queue.length + ' links unvisited');

    if (SKIP_CLICKS) continue;
    console.log('7.' + role + '. click every button on key pages');
    const clickPages = ['#/dashboard', '#/profile', '#/settings', '#/analytics', '#/search?q=SEC-0100', '#/admin/users', '#/admin/audit']
      .concat(Object.keys(exp).filter((id, i) => i % 3 === 0).map(id => '#/m/' + id), ['#/m/' + Object.keys(exp)[0] + '/3']);
    let clicks = 0;
    for (const h of clickPages) {
      await go(h);
      if (hasText('Access denied')) continue;
      const labels = new Set();
      const targets = all(view, c => (c.tagName === 'BUTTON' || c.classList.contains('link-btn') || c.classList.contains('sortable')) && (c.listeners.click) && c.attrs.disabled === undefined)
        .concat(all(topbar, c => c.tagName === 'BUTTON' && c.attrs.id === 'theme-btn'));
      const total = targets.length;
      for (let i = 0; i < total; i++) {
        await go(h);
        const cur = all(view, c => (c.tagName === 'BUTTON' || c.classList.contains('link-btn') || c.classList.contains('sortable')) && c.listeners.click && c.attrs.disabled === undefined);
        const t = cur[i]; if (!t) break;
        const label = textOf(t).trim();
        if (/Sign out|Restore demo users/.test(label) || t.attrs.id === 'forgot-pw') continue;
        try { fire(t, 'click'); } catch (e) { fail(role + ' click "' + label + '" on ' + h + ' threw: ' + e.stack); }
        clicks++;
        await settle();
        // press every button in the opened modal, one at a time
        const modalBtns = all(modalRoot, c => c.tagName === 'BUTTON');
        for (let j = 0; j < modalBtns.length; j++) {
          await go(h); fire(t.listeners ? cur[i] : t, 'click'); await settle();
          const mb = all(modalRoot, c => c.tagName === 'BUTTON')[j]; if (!mb) continue;
          const ml = textOf(mb).trim();
          if (/Restore & sign out/.test(ml)) continue;
          try { fire(mb, 'click'); } catch (e) { fail(role + ' modal button "' + ml + '" on ' + h + ' threw: ' + e.stack); }
          clicks++;
          await settle();
          if (hasText('Something went wrong')) fail(role + ' error after modal button "' + ml + '" on ' + h);
        }
        modalRoot.replaceChildren();
        if (hasText('Something went wrong')) fail(role + ' error after clicking "' + label + '" on ' + h);
        resetAll();
        if (!A.Auth.current()) { fail(role + ' lost session after clicking "' + label + '" on ' + h); await signIn(...USERS[role]); }
      }
    }
    console.log('   buttons clicked:', clicks);

    console.log('8.' + role + '. sign out');
    await go('#/dashboard');
    fire(byId['signout-top'], 'click'); await sleep(40); await settle();
    if (A.Auth.current()) fail(role + ' still signed in after top Sign out');
    if (!location.hash.startsWith('#/login') || !byId['login-form']) fail(role + ' not on login after sign out');
    await go('#/dashboard'); await sleep(30);
    if (!location.hash.startsWith('#/login')) fail(role + ' protected page reachable after sign out');
    await signIn(...USERS[role]);
    fire(byId['signout-side'], 'click'); await sleep(40); await settle();
    if (A.Auth.current()) fail(role + ' sidebar Sign out failed');
  }

  if (ROLES_ONLY) return finish();
  console.log('9. Form-driven CRUD through the real UI');
  async function crud(role, modId, canDelete) {
    A.Store.resetAll();
    await signIn(...USERS[role]);
    await go('#/m/' + modId);
    const before = (await A.Store.rows(modId)).length;
    fire(btns(view, '＋ Add record')[0], 'click'); await settle();
    // empty required field must be rejected
    const nameIn = all(modalRoot, c => c.tagName === 'INPUT' && c.attrs.name === 'name')[0];
    nameIn.value = '';
    fire(btns(modalRoot, 'Add record')[0], 'click'); await settle();
    if ((await A.Store.rows(modId)).length !== before) fail(role + ' ' + modId + ' invalid form was saved');
    if (!textOf(modalRoot).includes('is required')) fail(role + ' ' + modId + ' validation message missing');
    // fill valid values
    A.modules[modId].fields.forEach(f => {
      const inp = all(modalRoot, c => (c.tagName === 'INPUT' || c.tagName === 'SELECT') && c.attrs.name === f.key)[0];
      if (!inp) return;
      if (f.type === 'number') inp.value = String((f.min + f.max) / 2);
      else if (f.type === 'text') inp.value = f.key === 'code' ? 'UI-TEST-1' : 'UI created ' + f.key;
    });
    fire(btns(modalRoot, 'Add record')[0], 'click'); await settle();
    const after = await A.Store.rows(modId);
    if (after.length !== before + 1) { fail(role + ' ' + modId + ' add failed (' + before + ' -> ' + after.length + ') ' + textOf(modalRoot).slice(0, 120)); return; }
    const rec = after[after.length - 1];
    if (!A.Auth.auditLog().some(x => x.action === 'record.create')) fail('audit missing record.create');
    // edit via detail page
    await go('#/m/' + modId + '/' + rec.id);
    if (!hasText('UI created name')) fail(role + ' ' + modId + ' detail does not show new record');
    fire(btns(view, '✎ Edit')[0], 'click'); await settle();
    all(modalRoot, c => c.tagName === 'INPUT' && c.attrs.name === 'name')[0].value = 'Edited by UI';
    fire(btns(modalRoot, 'Save changes')[0], 'click'); await settle(); await sleep(20); await settle();
    if ((await A.Store.get(modId, rec.id)).name !== 'Edited by UI') fail(role + ' ' + modId + ' edit not saved');
    if (!hasText('Edited by UI')) fail(role + ' ' + modId + ' detail not refreshed after edit');
    // delete
    const delBtn = btns(view, '🗑 Delete')[0];
    if (!!delBtn !== canDelete) fail(role + ' ' + modId + ' delete button presence');
    if (delBtn) {
      fire(delBtn, 'click'); await settle();
      fire(btns(modalRoot, 'Cancel')[0], 'click');
      if ((await A.Store.rows(modId)).length !== before + 1) fail('cancel should not delete');
      fire(delBtn, 'click'); await settle();
      fire(btns(modalRoot, 'Delete')[0], 'click'); await sleep(30); await settle();
      if ((await A.Store.rows(modId)).length !== before) fail(role + ' ' + modId + ' delete failed');
      if (!location.hash.startsWith('#/m/' + modId) || location.hash.includes('/' + rec.id)) fail('did not navigate back to list after delete: ' + location.hash);
    }
    await signOutUI();
  }
  await crud('analyst', 'security_alerts', false);   // rw, no delete
  await crud('analyst', 'threat_actors', true);      // rwd
  await crud('engineer', 'vulnerabilities', true);
  await crud('auditor', 'risk_register', false);
  await crud('admin', 'incidents', true);

  console.log('10. Search / filter / sort / paginate controls on a list page');
  await signIn(...USERS.admin);
  await go('#/m/assets');
  const search = all(view, c => c.tagName === 'INPUT' && c.attrs.type === 'search')[0];
  search.value = 'zzzzzzzz'; fire(search, 'input'); await sleep(250);
  if (!hasText('No records match')) fail('search no-match message');
  search.value = ''; fire(search, 'input'); await sleep(250);
  const next = btns(view, 'Next ›')[0]; fire(next, 'click'); await settle();
  if (!hasText('Page 2 of')) fail('pagination next');
  fire(btns(view, '« First')[0], 'click'); if (!hasText('Page 1 of')) fail('pagination first');
  fire(btns(view, 'Last »')[0], 'click'); if (hasText('Page 1 of')) fail('pagination last');
  const th = all(view, c => c.tagName === 'TH' && c.classList.contains('sortable'))[1]; fire(th, 'click'); fire(th, 'keydown', { key: 'Enter' });
  const filt = all(view, c => c.tagName === 'SELECT' && (c.attrs['aria-label'] || '').startsWith('Filter by'))[0];
  filt.value = filt.children[1].attrs.value; fire(filt, 'change'); await settle();
  const fm = viewText().match(/([\d,]+) of ([\d,]+) records/);
  if (!fm || Number(fm[2].replace(/,/g, '')) !== 1900 || Number(fm[1].replace(/,/g, '')) >= 1900 || Number(fm[1].replace(/,/g, '')) < 1) fail('filter did not narrow results: ' + (fm && fm[0]));
  fire(btns(view, 'Clear')[0], 'click'); await settle();
  fire(btns(view, '⬇ Export CSV')[0], 'click');
  if (hasText('Something went wrong')) fail('list controls error');

  console.log('11. Admin user management');
  await go('#/admin/users');
  fire(byId['add-user'], 'click'); await settle();
  const fld = n => all(modalRoot, c => c.attrs.name === n)[0];
  fld('name').value = 'Test Engineer'; fld('email').value = 'bad-email'; fld('role').value = 'engineer'; fld('password').value = 'weak';
  fire(byId['user-save'], 'click');
  if (!textOf(modalRoot).includes('valid email')) fail('add user email validation');
  fld('email').value = 'new.eng@sentinelops.demo';
  fire(byId['user-save'], 'click');
  if (!textOf(modalRoot).includes('Password must')) fail('add user password validation');
  fld('password').value = 'Strong#Pass1';
  fire(byId['user-save'], 'click'); await settle();
  if (!A.Auth.users().some(u => u.email === 'new.eng@sentinelops.demo')) fail('user not created');
  await signOutUI();
  if (!(await signIn('new.eng@sentinelops.demo', 'Strong#Pass1'))) fail('new user cannot sign in');
  await go('#/dashboard'); await sleep(60); await settle();
  if (!hasText(HEADINGS.engineer)) fail('new engineer gets engineer dashboard');
  await go('#/admin/users'); if (!hasText('Access denied')) fail('new engineer reached admin');
  // password change by the user
  await go('#/profile');
  byId['pw-old'].value = 'Strong#Pass1'; byId['pw-new'].value = 'Another#Pass2'; byId['pw-new2'].value = 'Another#Pass2';
  fire(byId['pw-form'], 'submit');
  if (!(A.Auth.sha256 && !A.Auth.current() === false)) fail('session lost');
  await signOutUI();
  if (await signIn('new.eng@sentinelops.demo', 'Strong#Pass1')) fail('old password still works after change');
  if (!(await signIn('new.eng@sentinelops.demo', 'Another#Pass2'))) fail('new password does not work');
  await signOutUI();
  // admin: change role, disable, reset password, protections
  await signIn(...USERS.admin);
  const uid = A.Auth.users().find(u => u.email === 'new.eng@sentinelops.demo').id;
  let r = A.Auth.updateUser(uid, { role: 'auditor' }); if (!r.ok) fail('role change');
  await signOutUI(); await signIn('new.eng@sentinelops.demo', 'Another#Pass2'); await go('#/dashboard'); await sleep(60); await settle();
  if (!hasText(HEADINGS.auditor)) fail('role change did not change dashboard');
  await signOutUI(); await signIn(...USERS.admin);
  r = A.Auth.updateUser(uid, { disabled: true }); if (!r.ok) fail('disable');
  await signOutUI();
  if (await signIn('new.eng@sentinelops.demo', 'Another#Pass2')) fail('disabled user could sign in');
  await signIn(...USERS.admin);
  A.Auth.updateUser(uid, { disabled: false });
  r = A.Auth.resetPassword(uid); if (!r.ok) fail('reset password');
  await signOutUI();
  if (!(await signIn('new.eng@sentinelops.demo', r.password))) fail('temporary password does not work');
  await signOutUI(); await signIn(...USERS.admin);
  const me = A.Auth.current();
  if (A.Auth.updateUser(me.id, { disabled: true }).ok) fail('admin could disable self');
  if (A.Auth.updateUser(me.id, { role: 'analyst' }).ok) fail('admin could demote self');
  A.Auth.updateUser('u1', {}); 
  await go('#/admin/users');
  fire(all(view, c => c.classList.contains('link-btn') && textOf(c) === 'Reset password')[0], 'click'); await settle();
  fire(btns(modalRoot, 'Reset password')[0], 'click'); await settle();
  if (!textOf(modalRoot).includes('Temporary password')) fail('reset password modal');
  fire(btns(modalRoot, 'Copy')[0], 'click'); fire(btns(modalRoot, 'Done')[0], 'click');
  await go('#/admin/audit');
  if (!hasText('auth.login') || !hasText('user.create')) fail('audit log missing events');
  if (!A.Auth.auditLog().some(x => x.action === 'auth.failed')) fail('failed login not audited');
  // non-admin API calls are refused
  await signOutUI(); await signIn(...USERS.analyst);
  if (A.Auth.addUser({ name: 'Eve Hacker', email: 'eve@x.com', role: 'admin', password: 'Passw0rdX1' }).ok) fail('analyst could add user via API');
  if (A.Auth.updateUser('u4', { role: 'admin' }).ok) fail('analyst could change roles via API');
  if (A.Auth.resetPassword('u1').ok) fail('analyst could reset admin password via API');
  await signOutUI();

  console.log('12. Session expiry and idle timeout');
  await signIn(...USERS.engineer);
  let s = JSON.parse(store['sec-session']); s.last = Date.now() - 31 * 60 * 1000; store['sec-session'] = JSON.stringify(s);
  if (A.Auth.current()) fail('idle session should expire');
  if (!A.Auth.notice.includes('inactivity')) fail('idle notice missing');
  await go('#/dashboard'); await sleep(30); if (!viewText().includes('inactivity')) fail('idle notice not shown on login page');
  await signIn(...USERS.engineer);
  s = JSON.parse(store['sec-session']); s.exp = Date.now() - 1000; store['sec-session'] = JSON.stringify(s);
  if (A.Auth.current()) fail('expired session should end');
  resetAll();

  console.log('13. New users: request access, approval and rejection');
  resetAll();
  await go('#/login');
  const suLink = byId['signup-link'];
  if (!suLink || suLink.attrs.href !== '#/signup') fail('login page has no Request access link');
  await go(suLink.attrs.href);
  if (!byId['signup-form']) fail('signup form not rendered');
  if (sidebar.children.length || topbar.children.length) fail('shell visible on signup page');
  if (!byId['su-login'] || byId['su-login'].attrs.href !== '#/login') fail('signup page has no way back to sign in');
  const roleOpts = all(byId['su-role'], c => c.tagName === 'OPTION').map(c => c.attrs.value);
  if (roleOpts.includes('admin') || roleOpts.length !== 3) fail('signup must not offer the admin role: ' + roleOpts);
  const fillSu = (n, e, r, p1, p2) => { byId['su-name'].value = n; byId['su-email'].value = e; byId['su-role'].value = r; byId['su-pw'].value = p1; byId['su-pw2'].value = p2; byId['su-note'].value = 'Joining SOC'; fire(byId['signup-form'], 'submit'); };
  const suErr = () => textOf(byId['signup-form']);
  fillSu('N', 'nina@sentinelops.demo', 'auditor', 'Nina#Pass12', 'Nina#Pass12'); if (!suErr().includes('full name')) fail('signup name validation');
  fillSu('Nina Patel', 'not-an-email', 'auditor', 'Nina#Pass12', 'Nina#Pass12'); if (!suErr().includes('valid email')) fail('signup email validation');
  fillSu('Nina Patel', 'nina@sentinelops.demo', 'auditor', 'weak', 'weak'); if (!suErr().includes('Password must')) fail('signup password validation');
  fillSu('Nina Patel', 'nina@sentinelops.demo', 'auditor', 'Nina#Pass12', 'Different#1'); if (!suErr().includes('do not match')) fail('signup mismatch validation');
  fillSu('Nina Patel', 'admin@sentinelops.demo', 'auditor', 'Nina#Pass12', 'Nina#Pass12'); if (!suErr().includes('already exists')) fail('signup duplicate email');
  if (A.Auth.signup({ name: 'Eve', email: 'eve@x.com', role: 'admin', password: 'Evil#Pass12', confirm: 'Evil#Pass12' }).ok) fail('self-signup as admin must be refused');
  if (A.Auth.users().some(u => u.email === 'nina@sentinelops.demo' || u.email === 'eve@x.com')) fail('invalid signups were stored');
  fillSu('Nina Patel', 'nina@sentinelops.demo', 'auditor', 'Nina#Pass12', 'Nina#Pass12');
  if (!textOf(view).includes('Request sent') || !byId['su-done']) fail('signup confirmation missing');
  if (!byId['su-back'] || byId['su-back'].attrs.href !== '#/login') fail('confirmation has no way back');
  const nina = A.Auth.users().find(u => u.email === 'nina@sentinelops.demo');
  if (!nina || !nina.pending) fail('new signup should be pending');
  // pending users cannot sign in and get no session
  if (await signIn('nina@sentinelops.demo', 'Nina#Pass12') || !viewText().includes('awaiting administrator approval')) fail('pending user was able to sign in');
  if (await signIn('meera.joshi@sentinelops.demo', 'Meera@1234')) fail('seeded pending user could sign in');
  if (await signIn('nina@sentinelops.demo', 'wrong') || viewText().includes('awaiting')) fail('wrong password must not reveal pending state');
  // a forged/leftover session for a pending account must not count as signed in
  store['sec-session'] = JSON.stringify({ uid: nina.id, exp: Date.now() + 3600000, last: Date.now() });
  if (A.Auth.current()) fail('pending account with a session was treated as signed in');
  delete store['sec-session'];
  // signed-in users are redirected away from signup
  await signIn(...USERS.analyst); await go('#/signup'); await sleep(30);
  if (location.hash.startsWith('#/signup') || inView('signup-form')) fail('signed-in user can open signup (hash ' + location.hash + ')');
  if (A.Auth.approveUser(nina.id, 'admin').ok || A.Auth.rejectUser(nina.id).ok) fail('non-admin could approve/reject requests');
  await signOutUI();
  // admin approves / rejects
  await signIn(...USERS.admin);
  await go('#/dashboard'); await sleep(60); await settle();
  if (!hasText('Pending access requests')) fail('admin dashboard has no pending-requests KPI');
  await go('#/admin/users');
  if (!inView('pending-panel') || !textOf(inView('pending-panel')).includes('Nina Patel') || !textOf(inView('pending-panel')).includes('Meera Joshi')) fail('pending panel missing requests');
  const rowBtn = (who, label) => all(inView('pending-panel'), c => c.tagName === 'TR' && textOf(c).includes(who)).map(tr => all(tr, c => textOf(c) === label)[0])[0];
  if (A.Auth.updateUser(nina.id, { role: 'admin' }).ok) fail('pending user role edited before approval');
  fire(rowBtn('Nina Patel', 'Approve'), 'click'); await settle();
  if (!byId['approve-role'] || byId['approve-role'].value !== 'auditor') fail('approve dialog should preselect requested role');
  byId['approve-role'].value = 'engineer';   // admin overrides the requested role
  fire(byId['approve-save'], 'click'); await settle(); await sleep(20); await settle();
  const nina2 = A.Auth.users().find(u => u.email === 'nina@sentinelops.demo');
  if (nina2.pending || nina2.role !== 'engineer') fail('approval did not apply chosen role');
  if (inView('pending-panel') && textOf(inView('pending-panel')).includes('Nina Patel')) fail('approved user still listed as pending');
  fire(rowBtn('Meera Joshi', 'Reject'), 'click'); await settle();
  fire(btns(modalRoot, 'Cancel')[0], 'click');
  if (!A.Auth.users().some(u => u.email === 'meera.joshi@sentinelops.demo')) fail('cancel should keep the request');
  fire(rowBtn('Meera Joshi', 'Reject'), 'click'); await settle();
  fire(btns(modalRoot, 'Reject')[0], 'click'); await settle(); await sleep(20); await settle();
  if (A.Auth.users().some(u => u.email === 'meera.joshi@sentinelops.demo')) fail('rejected request still exists');
  if (inView('pending-panel')) fail('pending panel should disappear when the queue is empty');
  await signOutUI();
  // approved user signs in with the role the admin granted
  if (!(await signIn('nina@sentinelops.demo', 'Nina#Pass12'))) fail('approved user cannot sign in');
  await go('#/dashboard'); await sleep(60); await settle();
  if (!hasText(HEADINGS.engineer)) fail('approved user did not get the granted role dashboard');
  await go('#/admin/users'); if (!hasText('Access denied')) fail('approved engineer reached admin');
  await go('#/m/risk_register'); if (!hasText('Access denied')) fail('approved engineer reached risk register');
  await signOutUI(); await signIn(...USERS.admin);
  const log = A.Auth.auditLog().map(x => x.action);
  ['auth.signup', 'user.approve', 'user.reject'].forEach(a => { if (!log.includes(a)) fail('audit missing ' + a); });
  await signOutUI();
  resetAll();

  console.log(failures ? '\n' + failures + ' FAILURE(S)' : '\nALL CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})();
