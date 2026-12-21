/* SentinelOps core: authentication, roles, permissions and audit log.
 * NOTE: this is a browser-only demo. Credentials, sessions and the audit log live in localStorage,
 * so it demonstrates the UX and access-control flow but is NOT a substitute for server-side authentication. */
(function (A) {
  'use strict';

  var ROLES = {
    admin: { label: 'Administrator', badge: 'b3', blurb: 'Full access to every module, user management and the audit trail.' },
    analyst: { label: 'SOC Analyst', badge: 'b1', blurb: 'Works the alert queue, incidents, detections and threat intelligence.' },
    engineer: { label: 'Security Engineer', badge: 'b0', blurb: 'Owns assets, vulnerabilities, patching, certificates and endpoints.' },
    auditor: { label: 'Compliance Auditor', badge: 'b4', blurb: 'Manages risks, audits and controls; read-only on operational data.' }
  };

  // r = read, w = create/edit, d = delete. '*' = every group.
  var ACCESS = {
    admin: { '*': 'rwd' },
    analyst: { 'Detection & Response': 'rw', 'Threat Intelligence': 'rwd', 'Network & Endpoint': 'r', 'Assets & Vulnerabilities': 'r' },
    engineer: { 'Assets & Vulnerabilities': 'rwd', 'Network & Endpoint': 'rw', 'Identity & Access': 'r', 'Detection & Response': 'r' },
    auditor: { 'Risk & Compliance': 'rw', 'Detection & Response': 'r', 'Assets & Vulnerabilities': 'r', 'Identity & Access': 'r', 'Network & Endpoint': 'r', 'Threat Intelligence': 'r' }
  };

  var SESSION_KEY = 'sec-session', USERS_KEY = 'sec-users', AUDIT_KEY = 'sec-audit', LOCK_KEY = 'sec-lock';
  var SESSION_TTL = 8 * 3600 * 1000, IDLE_TTL = 30 * 60 * 1000, MAX_FAILS = 5, LOCK_MS = 30 * 1000, AUDIT_MAX = 400;
  var mem = {};

  function lsGet(k) {
    try { var v = localStorage.getItem(k); if (v !== null) return v; } catch (e) { /* use memory */ }
    return mem[k] === undefined ? null : mem[k];
  }
  function lsSet(k, v) { try { localStorage.setItem(k, v); delete mem[k]; } catch (e) { mem[k] = v; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } delete mem[k]; }
  function jget(k, d) { var v = lsGet(k); if (v === null) return d; try { return JSON.parse(v); } catch (e) { return d; } }
  function jset(k, v) { lsSet(k, JSON.stringify(v)); }

  /* ---- SHA-256 (pure JS so it also works on file:// without WebCrypto) ---- */
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];

  function sha256(msg) {
    function rr(n, x) { return (x >>> n) | (x << (32 - n)); }
    var s = unescape(encodeURIComponent(String(msg)));
    var bytes = [], i;
    for (i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
    var bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    bytes.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    for (var off = 0; off < bytes.length; off += 64) {
      var w = new Array(64);
      for (i = 0; i < 16; i++) w[i] = (bytes[off + 4 * i] << 24) | (bytes[off + 4 * i + 1] << 16) | (bytes[off + 4 * i + 2] << 8) | bytes[off + 4 * i + 3];
      for (i = 16; i < 64; i++) {
        var s0 = rr(7, w[i - 15]) ^ rr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
        var s1 = rr(17, w[i - 2]) ^ rr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rr(6, e) ^ rr(11, e) ^ rr(25, e);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rr(2, a) ^ rr(13, a) ^ rr(22, a);
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  function hashPw(salt, pw) { return sha256(salt + ':' + pw); }
  function randStr(n) {
    var chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    for (var i = 0; i < n; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  function seedUsers() { return (window.SEED_USERS || []).map(function (u) { return Object.assign({}, u); }); }
  function users() {
    var u = jget(USERS_KEY, null);
    if (!u || !u.length) { u = seedUsers(); jset(USERS_KEY, u); }
    return u;
  }
  function saveUsers(list) { jset(USERS_KEY, list); }
  function pub(u) { var o = Object.assign({}, u); delete o.hash; delete o.salt; return o; }
  function findById(id) { return users().filter(function (u) { return u.id === id; })[0] || null; }
  function findByEmail(email) {
    email = String(email || '').trim().toLowerCase();
    return users().filter(function (u) { return u.email.toLowerCase() === email; })[0] || null;
  }

  var lastTouch = 0;

  var Auth = {
    ROLES: ROLES,
    ACCESS: ACCESS,
    notice: '',
    sha256: sha256,

    /* ---------- session ---------- */
    readSession: function () {
      var s = jget(SESSION_KEY, null);
      if (!s) return null;
      var now = Date.now();
      if (now > s.exp || now - s.last > IDLE_TTL) {
        var u = findById(s.uid);
        Auth.auditAs(u ? u.email : '(unknown)', u ? u.role : '', 'auth.timeout', now > s.exp ? 'Session expired' : 'Idle timeout');
        lsDel(SESSION_KEY);
        Auth.notice = now > s.exp ? 'Your session has expired. Please sign in again.' : 'You were signed out after 30 minutes of inactivity.';
        return null;
      }
      return s;
    },

    current: function () {
      var s = Auth.readSession();
      if (!s) return null;
      var u = findById(s.uid);
      if (!u || u.disabled || u.pending) { lsDel(SESSION_KEY); return null; }
      return pub(u);
    },

    touch: function () {
      var now = Date.now();
      if (now - lastTouch < 15000) return;
      lastTouch = now;
      var s = jget(SESSION_KEY, null);
      if (s && now <= s.exp && now - s.last <= IDLE_TTL) { s.last = now; jset(SESSION_KEY, s); }
    },

    login: function (email, pw) {
      email = String(email || '').trim().toLowerCase();
      if (!email || !pw) return { ok: false, error: 'Enter your email and password.' };
      var locks = jget(LOCK_KEY, {});
      var L = locks[email] || { n: 0, until: 0 };
      var now = Date.now();
      if (L.until > now) return { ok: false, error: 'Too many failed attempts. Try again in ' + Math.ceil((L.until - now) / 1000) + ' seconds.' };
      var all = users();
      var u = all.filter(function (x) { return x.email.toLowerCase() === email; })[0];
      var good = !!u && hashPw(u.salt, pw) === u.hash;
      if (!good) {
        L.n = (L.n || 0) + 1;
        var locked = false;
        if (L.n >= MAX_FAILS) { L.until = now + LOCK_MS; L.n = 0; locked = true; }
        locks[email] = L; jset(LOCK_KEY, locks);
        Auth.auditAs(email, u ? u.role : '', 'auth.failed', locked ? 'Account temporarily locked' : 'Wrong credentials');
        return { ok: false, error: locked ? 'Too many failed attempts. Locked for ' + (LOCK_MS / 1000) + ' seconds.' : 'Invalid email or password.' };
      }
      if (u.pending) {
        Auth.auditAs(email, '', 'auth.blocked', 'Access request pending approval');
        return { ok: false, error: 'Your access request is still awaiting administrator approval.' };
      }
      if (u.disabled) {
        Auth.auditAs(email, u.role, 'auth.blocked', 'Disabled account');
        return { ok: false, error: 'This account is disabled. Contact an administrator.' };
      }
      delete locks[email]; jset(LOCK_KEY, locks);
      u.lastLogin = now;
      saveUsers(all);
      jset(SESSION_KEY, { uid: u.id, exp: now + SESSION_TTL, last: now });
      lastTouch = now;
      Auth.notice = '';
      Auth.auditAs(u.email, u.role, 'auth.login', 'Signed in');
      return { ok: true, user: pub(u) };
    },

    logout: function (reason) {
      var s = jget(SESSION_KEY, null);
      var u = s ? findById(s.uid) : null;
      if (u) Auth.auditAs(u.email, u.role, 'auth.logout', reason || 'Signed out');
      lsDel(SESSION_KEY);
    },

    /* ---------- permissions ---------- */
    perm: function (moduleId) {
      var none = { r: false, w: false, d: false };
      var u = Auth.current();
      var m = A.modules[moduleId];
      if (!u || !m) return none;
      var acc = ACCESS[u.role] || {};
      var p = acc[m.group] !== undefined ? acc[m.group] : (acc['*'] || '');
      return { r: p.indexOf('r') >= 0, w: p.indexOf('w') >= 0, d: p.indexOf('d') >= 0 };
    },
    can: function (moduleId, action) { return !!Auth.perm(moduleId)[action]; },
    readable: function () { return A.order.filter(function (id) { return Auth.can(id, 'r'); }); },
    isAdmin: function () { var u = Auth.current(); return !!u && u.role === 'admin'; },
    groupAccess: function (role, group) {
      var acc = ACCESS[role] || {};
      return acc[group] !== undefined ? acc[group] : (acc['*'] || '');
    },

    /* ---------- audit ---------- */
    auditAs: function (email, role, action, detail) {
      var log = jget(AUDIT_KEY, []);
      log.unshift({ t: Date.now(), user: email, role: role, action: action, detail: detail || '' });
      if (log.length > AUDIT_MAX) log.length = AUDIT_MAX;
      jset(AUDIT_KEY, log);
    },
    audit: function (action, detail) {
      var s = jget(SESSION_KEY, null);
      var u = s ? findById(s.uid) : null;
      Auth.auditAs(u ? u.email : '(anonymous)', u ? u.role : '', action, detail);
    },
    auditLog: function () { return jget(AUDIT_KEY, []); },
    clearAudit: function () { lsDel(AUDIT_KEY); Auth.audit('audit.clear', 'Audit log cleared'); },

    /* ---------- users (admin) ---------- */
    users: function () { return users().map(pub); },
    validatePassword: function (pw) {
      if (!pw || pw.length < 8) return 'Password must be at least 8 characters.';
      if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use upper-case, lower-case and a digit.';
      return '';
    },
    /* Self-service access request: creates a PENDING account that cannot sign in until an administrator approves it. */
    signup: function (d) {
      var name = String(d.name || '').trim(), email = String(d.email || '').trim().toLowerCase();
      if (name.length < 2) return { ok: false, error: 'Enter your full name.' };
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Enter a valid email address.' };
      if (!ROLES[d.role] || d.role === 'admin') return { ok: false, error: 'Choose the role you are requesting.' };
      var pwErr = Auth.validatePassword(d.password);
      if (pwErr) return { ok: false, error: pwErr };
      if (d.password !== d.confirm) return { ok: false, error: 'Passwords do not match.' };
      var list = users();
      if (list.some(function (x) { return x.email.toLowerCase() === email; })) return { ok: false, error: 'An account or access request with this email already exists.' };
      if (list.filter(function (x) { return x.pending; }).length >= 50) return { ok: false, error: 'Too many pending requests. Please contact an administrator.' };
      var salt = randStr(12);
      list.push({ id: 'u' + Date.now().toString(36) + randStr(3), name: name, email: email, role: d.role, requestedRole: d.role,
        note: String(d.note || '').trim().slice(0, 200), salt: salt, hash: hashPw(salt, d.password), disabled: false, pending: true, lastLogin: null, created: Date.now() });
      saveUsers(list);
      Auth.auditAs(email, '', 'auth.signup', 'Requested access as ' + d.role);
      return { ok: true };
    },
    pendingCount: function () { return users().filter(function (x) { return x.pending; }).length; },
    approveUser: function (id, role) {
      if (!Auth.isAdmin()) return { ok: false, error: 'Only administrators can approve requests.' };
      var list = users();
      var u = list.filter(function (x) { return x.id === id && x.pending; })[0];
      if (!u) return { ok: false, error: 'Request not found.' };
      if (!ROLES[role]) return { ok: false, error: 'Choose a role.' };
      u.pending = false; u.role = role; u.disabled = false;
      saveUsers(list);
      Auth.audit('user.approve', u.email + ' as ' + role);
      return { ok: true };
    },
    rejectUser: function (id) {
      if (!Auth.isAdmin()) return { ok: false, error: 'Only administrators can reject requests.' };
      var list = users();
      var u = list.filter(function (x) { return x.id === id && x.pending; })[0];
      if (!u) return { ok: false, error: 'Request not found.' };
      saveUsers(list.filter(function (x) { return x !== u; }));
      Auth.audit('user.reject', u.email);
      return { ok: true };
    },
    addUser: function (d) {
      if (!Auth.isAdmin()) return { ok: false, error: 'Only administrators can add users.' };
      var name = String(d.name || '').trim(), email = String(d.email || '').trim().toLowerCase();
      if (name.length < 2) return { ok: false, error: 'Enter the full name.' };
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Enter a valid email address.' };
      if (!ROLES[d.role]) return { ok: false, error: 'Choose a role.' };
      if (findByEmail(email)) return { ok: false, error: 'A user with this email already exists.' };
      var pwErr = Auth.validatePassword(d.password);
      if (pwErr) return { ok: false, error: pwErr };
      var list = users();
      var salt = randStr(12);
      list.push({ id: 'u' + Date.now().toString(36), name: name, email: email, role: d.role, salt: salt, hash: hashPw(salt, d.password), disabled: false, lastLogin: null, created: Date.now() });
      saveUsers(list);
      Auth.audit('user.create', email + ' as ' + d.role);
      return { ok: true };
    },
    updateUser: function (id, patch) {
      if (!Auth.isAdmin()) return { ok: false, error: 'Only administrators can edit users.' };
      var list = users();
      var u = list.filter(function (x) { return x.id === id; })[0];
      if (!u) return { ok: false, error: 'User not found.' };
      if (u.pending) return { ok: false, error: 'Approve or reject this access request first.' };
      var me = Auth.current();
      var nextRole = patch.role || u.role;
      var nextDisabled = patch.disabled !== undefined ? !!patch.disabled : u.disabled;
      if (me && me.id === id && (nextRole !== 'admin' || nextDisabled)) return { ok: false, error: 'You cannot demote or disable your own account.' };
      if (u.role === 'admin' && (nextRole !== 'admin' || nextDisabled)) {
        var others = list.filter(function (x) { return x.id !== id && x.role === 'admin' && !x.disabled; });
        if (!others.length) return { ok: false, error: 'At least one active administrator is required.' };
      }
      if (patch.name !== undefined) {
        if (String(patch.name).trim().length < 2) return { ok: false, error: 'Enter the full name.' };
        u.name = String(patch.name).trim();
      }
      if (patch.role) {
        if (!ROLES[patch.role]) return { ok: false, error: 'Unknown role.' };
        u.role = patch.role;
      }
      u.disabled = nextDisabled;
      saveUsers(list);
      Auth.audit('user.update', u.email + ' → ' + u.role + (u.disabled ? ' (disabled)' : ''));
      return { ok: true };
    },
    resetPassword: function (id) {
      if (!Auth.isAdmin()) return { ok: false, error: 'Only administrators can reset passwords.' };
      var list = users();
      var u = list.filter(function (x) { return x.id === id; })[0];
      if (!u) return { ok: false, error: 'User not found.' };
      var temp = 'Tmp' + randStr(6) + '7a';
      u.salt = randStr(12);
      u.hash = hashPw(u.salt, temp);
      saveUsers(list);
      Auth.audit('user.reset-password', u.email);
      return { ok: true, password: temp };
    },
    changePassword: function (oldPw, newPw) {
      var me = Auth.current();
      if (!me) return { ok: false, error: 'You are not signed in.' };
      var list = users();
      var u = list.filter(function (x) { return x.id === me.id; })[0];
      if (!u || hashPw(u.salt, oldPw) !== u.hash) return { ok: false, error: 'Current password is incorrect.' };
      var err = Auth.validatePassword(newPw);
      if (err) return { ok: false, error: err };
      if (newPw === oldPw) return { ok: false, error: 'Choose a password different from the current one.' };
      u.salt = randStr(12);
      u.hash = hashPw(u.salt, newPw);
      saveUsers(list);
      Auth.audit('auth.password-change', u.email);
      return { ok: true };
    },
    resetDemoUsers: function () { lsDel(USERS_KEY); users(); }
  };

  A.Auth = Auth;
})(window.Sec);
