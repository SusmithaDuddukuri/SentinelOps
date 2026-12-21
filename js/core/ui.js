/* SentinelOps core: UI shell (toasts, modals, sidebar, topbar) */
(function (A) {
  'use strict';
  var el = A.el;

  A.toast = function (msg, type) {
    var t = el('div', { class: 'toast ' + (type || '') }, msg);
    A.$('#toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  };

  A.modal = function (opts) {
    var root = A.$('#modal-root');
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    var close = function () { root.replaceChildren(); document.removeEventListener('keydown', onKey); };
    document.addEventListener('keydown', onKey);
    var box = el('div', { class: 'modal' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true' },
      el('div', { class: 'modal-head' }, el('h3', null, opts.title), el('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, '✕')),
      el('div', { class: 'modal-body' }, opts.body),
      opts.actions ? el('div', { class: 'modal-foot' }, opts.actions(close)) : null);
    root.replaceChildren(el('div', { class: 'overlay', onmousedown: function (e) { if (e.target.classList.contains('overlay')) close(); } }, box));
    var first = box.querySelector('input,select,textarea,button.primary');
    if (first) first.focus();
    return close;
  };

  A.confirm = function (title, message, onYes, yesLabel) {
    A.modal({
      title: title,
      body: el('p', null, message),
      actions: function (close) {
        return [
          el('button', { class: 'btn', onclick: close }, 'Cancel'),
          el('button', { class: 'btn danger', onclick: function () { close(); onYes(); } }, yesLabel || 'Confirm')
        ];
      }
    });
  };

  A.badge = function (text) {
    return el('span', { class: 'badge b' + (A.hash(String(text)) % 6) }, text);
  };

  A.roleBadge = function (role) {
    var r = A.Auth.ROLES[role];
    return el('span', { class: 'badge ' + (r ? r.badge : 'b5') }, r ? r.label : role);
  };

  A.initials = function (name) {
    return String(name || '?').split(/\s+/).slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('');
  };

  A.signOut = function () {
    A.Auth.logout('Signed out');
    A.toast('You have been signed out', 'ok');
    location.hash = '#/login';
    A.route();
  };

  A.buildShell = function () {
    var user = A.Auth.current();
    var side = A.$('#sidebar');
    var top = A.$('#topbar');
    side.replaceChildren();
    top.replaceChildren();
    if (!user) return;
    A.shellKey = user.id + ':' + user.role;

    side.appendChild(el('a', { class: 'brand', href: '#/dashboard' }, el('span', { class: 'logo' }, '🛡️'), el('span', null, el('b', null, 'SentinelOps'), el('small', null, 'Security Operations Platform'))));
    var filter = el('input', { type: 'search', class: 'side-filter', placeholder: 'Filter modules…', 'aria-label': 'Filter modules' });
    side.appendChild(filter);
    var nav = el('nav', { id: 'nav', 'aria-label': 'Primary' });

    var links = [
      { href: '#/dashboard', icon: '🏠', label: 'My Dashboard' },
      { href: '#/analytics', icon: '📊', label: 'Analytics Studio' },
      { href: '#/search', icon: '🔎', label: 'Global Search' }
    ];
    links.forEach(function (n) { nav.appendChild(el('a', { class: 'nav-link', href: n.href }, el('span', { class: 'ni' }, n.icon), n.label)); });

    if (user.role === 'admin') {
      nav.appendChild(el('div', { class: 'nav-title' }, 'Administration'));
      nav.appendChild(el('a', { class: 'nav-link', href: '#/admin/users' }, el('span', { class: 'ni' }, '👥'), 'Users & Roles'));
      nav.appendChild(el('a', { class: 'nav-link', href: '#/admin/audit' }, el('span', { class: 'ni' }, '📜'), 'Audit Log'));
    }

    nav.appendChild(el('div', { class: 'nav-title' }, 'Modules'));
    var groupsBox = el('div', { id: 'groups' });
    Object.keys(A.groups).forEach(function (g) {
      var ids = A.groups[g].filter(function (id) { return A.Auth.can(id, 'r'); });
      if (!ids.length) return;
      var det = el('details', { class: 'group' }, el('summary', null, g, el('span', { class: 'cnt' }, String(ids.length))));
      ids.forEach(function (id) {
        var m = A.modules[id];
        var ro = !A.Auth.can(id, 'w');
        det.appendChild(el('a', { class: 'nav-link sub', href: '#/m/' + id, 'data-mod': id, 'data-title': (m.title + ' ' + id).toLowerCase() },
          el('span', { class: 'ni' }, m.icon), el('span', { class: 'nl' }, m.title), ro ? el('span', { class: 'ro', title: 'Read-only' }, '🔒') : null));
      });
      groupsBox.appendChild(det);
    });
    nav.appendChild(groupsBox);
    nav.appendChild(el('div', { class: 'nav-title' }, 'Account'));
    nav.appendChild(el('a', { class: 'nav-link', href: '#/profile' }, el('span', { class: 'ni' }, '👤'), 'My Profile'));
    nav.appendChild(el('a', { class: 'nav-link', href: '#/settings' }, el('span', { class: 'ni' }, '⚙️'), 'Settings'));
    nav.appendChild(el('a', { class: 'nav-link', href: '#/about' }, el('span', { class: 'ni' }, 'ℹ️'), 'About'));
    nav.appendChild(el('button', { class: 'nav-link nav-btn', id: 'signout-side', onclick: A.signOut }, el('span', { class: 'ni' }, '🚪'), 'Sign out'));
    side.appendChild(nav);

    filter.addEventListener('input', function () {
      var q = filter.value.trim().toLowerCase();
      groupsBox.querySelectorAll('details').forEach(function (d) {
        var any = false;
        d.querySelectorAll('a').forEach(function (a) {
          var show = !q || a.getAttribute('data-title').indexOf(q) >= 0;
          a.style.display = show ? '' : 'none';
          if (show) any = true;
        });
        d.style.display = any ? '' : 'none';
        if (q) d.open = any;
      });
    });

    var searchInput = el('input', { type: 'search', id: 'top-search', placeholder: 'Search all records  ( / )', 'aria-label': 'Search all records' });
    var form = el('form', { class: 'top-search', onsubmit: function (e) {
      e.preventDefault();
      var q = searchInput.value.trim();
      location.hash = '#/search' + (q ? '?q=' + encodeURIComponent(q) : '');
    } }, searchInput);
    top.appendChild(el('button', { class: 'icon-btn menu-btn', 'aria-label': 'Toggle menu', onclick: function () { document.body.classList.toggle('nav-open'); } }, '☰'));
    top.appendChild(form);
    top.appendChild(el('button', { class: 'icon-btn', id: 'theme-btn', title: 'Toggle dark mode', 'aria-label': 'Toggle dark mode', onclick: A.toggleTheme }, '🌓'));
    top.appendChild(el('a', { class: 'user-chip', href: '#/profile', title: 'My profile' },
      el('span', { class: 'avatar' }, A.initials(user.name)),
      el('span', { class: 'who' }, el('b', null, user.name), el('small', null, A.Auth.ROLES[user.role].label))));
    top.appendChild(el('button', { class: 'btn', id: 'signout-top', onclick: A.signOut }, 'Sign out'));

    if (!A.shortcutBound) {
      A.shortcutBound = true;
      document.addEventListener('keydown', function (e) {
        var tag = (e.target.tagName || '').toLowerCase();
        var box = document.getElementById('top-search');
        if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select' && box) {
          e.preventDefault();
          box.focus();
        }
      });
    }
  };

  A.setActive = function (parts) {
    var cur = location.hash.split('?')[0] || '#/dashboard';
    var mod = parts[0] === 'm' ? parts[1] : null;
    document.querySelectorAll('#sidebar .nav-link').forEach(function (a) {
      var on = mod ? a.getAttribute('data-mod') === mod : a.getAttribute('href') === cur;
      a.classList.toggle('active', on);
      if (on) {
        var d = a.closest('details');
        if (d) d.open = true;
      }
    });
    document.body.classList.remove('nav-open');
  };

  A.applyTheme = function (t) {
    document.documentElement.setAttribute('data-theme', t);
    A.pref.set('theme', t);
  };

  A.toggleTheme = function () {
    var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    A.applyTheme(cur);
    window.dispatchEvent(new Event('resize'));
  };
})(window.Sec);
