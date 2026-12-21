/* SentinelOps core: hash router with authentication guard, role checks and bootstrap */
(function (A) {
  'use strict';

  function parse() {
    var h = location.hash.replace(/^#/, '') || '/dashboard';
    var split = h.split('?');
    var parts = split[0].split('/').filter(Boolean).map(function (p) {
      try { return decodeURIComponent(p); } catch (e) { return p; }
    });
    return { parts: parts, query: new URLSearchParams(split.slice(1).join('?') || ''), raw: h };
  }

  function clearShell() {
    A.$('#sidebar').replaceChildren();
    A.$('#topbar').replaceChildren();
    A.shellKey = null;
  }

  A.route = function () {
    var r = parse();
    var view = A.$('#view');
    A.token++;
    window.scrollTo(0, 0);
    var p0 = r.parts[0] || 'dashboard';
    var user = A.Auth.current();

    if (p0 === 'login') {
      if (user) { location.hash = '#/dashboard'; return; }
      document.body.classList.add('auth-page');
      clearShell();
      document.title = 'Sign in · SentinelOps';
      try { A.pages.login(view, r.query); } catch (e) { console.error(e); A.errorBox(view, e); }
      return;
    }

    if (p0 === 'signup') {
      if (user) { location.hash = '#/dashboard'; return; }
      document.body.classList.add('auth-page');
      clearShell();
      document.title = 'Request access · SentinelOps';
      try { A.pages.signup(view); } catch (e) { console.error(e); A.errorBox(view, e); }
      return;
    }

    if (!user) {
      document.body.classList.add('auth-page');
      clearShell();
      var next = r.raw && r.raw !== '/dashboard' ? '?next=' + encodeURIComponent(r.raw) : '';
      location.hash = '#/login' + next;
      return;
    }

    document.body.classList.remove('auth-page');
    if (A.shellKey !== user.id + ':' + user.role) A.buildShell();
    A.setActive(r.parts);

    var title = 'SentinelOps';
    try {
      if (p0 === 'dashboard') { A.pages.dashboard(view); title = 'Dashboard'; }
      else if (p0 === 'm' && r.parts[1]) {
        var mod = A.modules[r.parts[1]];
        title = mod ? mod.title : 'Not found';
        if (r.parts[2]) A.pages.detail(view, r.parts[1], r.parts[2]);
        else A.pages.module(view, r.parts[1]);
      }
      else if (p0 === 'analytics') { A.pages.analytics(view, r.query); title = 'Analytics Studio'; }
      else if (p0 === 'search') { A.pages.search(view, r.query); title = 'Search'; }
      else if (p0 === 'profile') { A.pages.profile(view); title = 'My Profile'; }
      else if (p0 === 'settings') { A.pages.settings(view); title = 'Settings'; }
      else if (p0 === 'about') { A.pages.about(view); title = 'About'; }
      else if (p0 === 'admin' && r.parts[1] === 'users') { A.pages.adminUsers(view); title = 'Users & Roles'; }
      else if (p0 === 'admin' && r.parts[1] === 'audit') { A.pages.adminAudit(view); title = 'Audit Log'; }
      else { A.notFound(view); title = 'Not found'; }
    } catch (e) {
      console.error(e);
      A.errorBox(view, e);
    }
    document.title = title + ' · SentinelOps';
  };

  function boot() {
    A.applyTheme(A.pref.get('theme', window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    window.addEventListener('hashchange', A.route);
    // keep the session alive on activity; check expiry/idle once a minute and react to sign-out in other tabs
    ['click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { A.Auth.touch(); }); });
    setInterval(function () { if (!A.Auth.current() && parse().parts[0] !== 'login') A.route(); }, 60000);
    window.addEventListener('storage', function (e) { if (e.key === 'sec-session') A.route(); });
    A.route();
  }

  window.addEventListener('error', function (e) {
    if (A.toast && document.getElementById('toasts')) A.toast('Unexpected error: ' + e.message, 'warn');
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window.Sec);
