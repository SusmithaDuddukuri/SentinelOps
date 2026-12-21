/* SentinelOps pages: analytics studio, global search, settings, about (all respect the signed-in role) */
(function (A) {
  'use strict';
  var el = A.el;

  /* ---------------- Analytics Studio ---------------- */
  A.pages.analytics = function (view, query) {
    var tk = A.token;
    var readable = A.Auth.readable();
    if (!readable.length) return A.pages.denied(view, 'Your role has no readable modules.');
    var modId = query.get('m') && readable.indexOf(query.get('m')) >= 0 ? query.get('m') : readable[0];
    var mod = A.modules[modId];
    var groupFields = mod.fields.filter(function (f) { return f.type === 'select'; });
    var numFields = mod.fields.filter(function (f) { return f.type === 'number'; });
    var gKey = query.get('g') && groupFields.some(function (f) { return f.key === query.get('g'); }) ? query.get('g') : groupFields[0].key;
    var mKey = query.get('x') && numFields.some(function (f) { return f.key === query.get('x'); }) ? query.get('x') : (numFields[0] ? numFields[0].key : '');
    var how = ['avg', 'sum', 'count'].indexOf(query.get('h')) >= 0 ? query.get('h') : 'avg';
    var kind = ['bar', 'line', 'doughnut'].indexOf(query.get('t')) >= 0 ? query.get('t') : 'bar';

    function go(patch) {
      var p = { m: modId, g: gKey, x: mKey, h: how, t: kind };
      Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
      if (patch.m && patch.m !== modId) { delete p.g; delete p.x; }
      location.hash = '#/analytics?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&');
    }
    function sel(label, opts, cur, key) {
      var s = el('select', { 'aria-label': label, onchange: function () { var o = {}; o[key] = s.value; go(o); } },
        opts.map(function (o) { return el('option', { value: o[0] }, o[1]); }));
      s.value = cur;
      return el('label', { class: 'field' }, el('span', null, label), s);
    }

    var out = el('div', null, A.loading());
    view.replaceChildren(
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, '📊 Analytics Studio'), el('p', { class: 'muted' }, 'Group, aggregate and chart the modules your role can read.'))),
      el('div', { class: 'panel filters-grid' },
        sel('Module', readable.map(function (id) { return [id, A.modules[id].icon + ' ' + A.modules[id].title]; }), modId, 'm'),
        sel('Group by', groupFields.map(function (f) { return [f.key, f.label]; }), gKey, 'g'),
        sel('Measure', [['', 'Record count']].concat(numFields.map(function (f) { return [f.key, f.label]; })), mKey, 'x'),
        sel('Aggregate', [['avg', 'Average'], ['sum', 'Sum'], ['count', 'Count']], how, 'h'),
        sel('Chart', [['bar', 'Bar'], ['line', 'Line'], ['doughnut', 'Doughnut']], kind, 't')),
      out);

    A.Store.rows(modId).then(function (rows) {
      if (tk !== A.token) return;
      var useCount = !mKey || how === 'count';
      var map = A.groupAgg(rows, gKey, useCount ? '' : mKey, useCount ? 'count' : how);
      var keys = Object.keys(map).sort(function (a, b) { return map[b] - map[a]; });
      var labels = keys.slice(0, 12);
      var values = labels.map(function (k) { return Math.round(map[k] * 100) / 100; });
      var mf = numFields.filter(function (f) { return f.key === mKey; })[0];
      var gf = groupFields.filter(function (f) { return f.key === gKey; })[0] || {};
      var title = (useCount ? 'Count' : (how === 'sum' ? 'Total ' : 'Average ') + (mf ? mf.label : '')) + ' by ' + gf.label;
      var grid = el('div', { class: 'chart-grid one' });
      var tbl = el('table', { class: 'grid' }, el('thead', null, el('tr', null, el('th', null, 'Group'), el('th', { class: 'num' }, 'Value'))),
        el('tbody', null, keys.map(function (k) { return el('tr', null, el('td', null, k), el('td', { class: 'num' }, A.fmt(Math.round(map[k] * 100) / 100))); })));
      out.replaceChildren(
        grid,
        el('div', { class: 'panel' }, el('h4', null, 'Data table (' + rows.length.toLocaleString('en-IN') + ' records analysed)'), el('div', { class: 'table-scroll' }, tbl)),
        el('div', { class: 'head-actions' },
          el('button', { class: 'btn', onclick: function () {
            A.download(modId + '-analysis.csv', 'group,value\n' + keys.map(function (k) { return '"' + k.replace(/"/g, '""') + '",' + map[k]; }).join('\n'));
            A.Auth.audit('export', modId + ' analysis');
          } }, '⬇ Export result'),
          el('a', { class: 'btn', href: '#/m/' + modId }, 'Open ' + mod.title)));
      A.Charts.mount(grid, [{ type: kind, title: title, labels: labels, values: values }]);
    }).catch(function (e) { if (tk === A.token) A.errorBox(view, e); });
  };

  /* ---------------- Global search ---------------- */
  A.pages.search = function (view, query) {
    var tk = A.token;
    var q = (query.get('q') || '').trim();
    var readable = A.Auth.readable();
    var results = el('div', null);
    var input = el('input', { type: 'search', value: q, placeholder: 'Search codes, names, owners, regions…', 'aria-label': 'Global search' });
    var progress = el('div', { class: 'muted' });
    view.replaceChildren(
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, '🔎 Global Search'), el('p', { class: 'muted' }, 'Searches the ' + readable.length + ' modules your role can read. The first search loads their datasets and may take a few seconds.'))),
      el('form', { class: 'toolbar', onsubmit: function (e) { e.preventDefault(); location.hash = '#/search?q=' + encodeURIComponent(input.value.trim()); } },
        input, el('button', { class: 'btn primary', type: 'submit' }, 'Search')),
      progress, results);
    if (!q) { results.appendChild(el('p', { class: 'muted' }, 'Type something and press Search.')); return; }

    var needle = q.toLowerCase();
    var done = 0, hits = 0;
    var chain = Promise.resolve();
    readable.forEach(function (id) {
      chain = chain.then(function () {
        if (tk !== A.token) throw new Error('cancelled');
        return A.Store.rows(id).then(function (rows) {
          done++;
          progress.textContent = 'Searched ' + done + ' of ' + readable.length + ' modules…';
          var mod = A.modules[id];
          var found = [];
          for (var i = 0; i < rows.length && found.length < 6; i++) {
            var r = rows[i];
            for (var k = 0; k < mod.searchKeys.length; k++) {
              if (String(r[mod.searchKeys[k]] === undefined ? '' : r[mod.searchKeys[k]]).toLowerCase().indexOf(needle) >= 0) { found.push(r); break; }
            }
          }
          if (found.length) {
            hits += found.length;
            results.appendChild(el('section', { class: 'panel' },
              el('h3', null, mod.icon + ' ' + mod.title, ' ', el('a', { class: 'link-btn', href: '#/m/' + id }, 'open module')),
              el('ul', { class: 'hits' }, found.map(function (r) {
                return el('li', null, el('a', { href: '#/m/' + id + '/' + encodeURIComponent(r.id) }, r[mod.titleField] || r.code), el('span', { class: 'muted' }, ' · ' + r.code + ' · ' + (r.zone || '')));
              }))));
          }
        });
      });
    });
    chain.then(function () {
      if (tk !== A.token) return;
      progress.textContent = hits ? 'Showing up to 6 matches per module.' : '';
      if (!hits) results.appendChild(el('div', { class: 'empty-state' }, el('h3', null, 'No matches for "' + q + '"'), el('p', null, 'Try a code such as SEC-0100, a region like Mumbai, or a shorter word.')));
    }).catch(function (e) { if (e.message !== 'cancelled' && tk === A.token) A.errorBox(view, e); });
  };

  /* ---------------- Settings ---------------- */
  A.pages.settings = function (view) {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var admin = A.Auth.isAdmin();
    var changed = A.order.filter(function (id) { return A.Store.changeCount(id) > 0; });
    var panels = [
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, '⚙️ Settings'))),
      el('div', { class: 'panel' }, el('h3', null, 'Appearance'),
        el('button', { class: 'btn', id: 'settings-theme', onclick: function () { A.toggleTheme(); A.route(); } }, dark ? 'Switch to light mode' : 'Switch to dark mode'))
    ];
    if (admin) {
      panels.push(el('div', { class: 'panel' }, el('h3', null, 'Record changes in this browser'),
        el('p', { class: 'muted' }, 'Seed data ships with the app. Records anyone adds, edits or deletes here are stored only in this browser.'),
        changed.length ? el('ul', null, changed.map(function (id) {
          return el('li', null, el('a', { href: '#/m/' + id }, A.modules[id].title), ' — ' + A.Store.changeCount(id) + ' change(s) ',
            el('button', { class: 'link-btn danger', onclick: function () { A.Store.reset(id); A.Auth.audit('data.reset', id); A.toast('Reset ' + A.modules[id].title, 'ok'); A.route(); } }, 'reset'));
        })) : el('p', null, 'No local record changes yet.'),
        el('button', { class: 'btn danger', disabled: !changed.length, onclick: function () {
          A.confirm('Reset all records', 'Discard all local record changes in every module?', function () {
            A.Store.resetAll(); A.Auth.audit('data.reset', 'all modules'); A.toast('All local changes cleared', 'ok'); A.route();
          }, 'Reset all');
        } }, 'Reset all record changes')));
      panels.push(el('div', { class: 'panel' }, el('h3', null, 'Demo users'),
        el('p', { class: 'muted' }, 'Restore the original demo accounts and passwords (this signs you out).'),
        el('button', { class: 'btn danger', onclick: function () {
          A.confirm('Restore demo users', 'Replace all users with the original demo accounts and sign out?', function () {
            A.Auth.auditAs('system', 'admin', 'user.restore-demo', 'Demo users restored');
            A.Auth.resetDemoUsers(); A.Auth.logout('Demo users restored'); location.hash = '#/login'; A.route();
          }, 'Restore & sign out');
        } }, 'Restore demo users')));
    } else {
      panels.push(el('div', { class: 'panel' }, el('p', { class: 'muted' }, 'Data and user management settings are available to administrators only.')));
    }
    view.replaceChildren.apply(view, panels);
  };

  /* ---------------- About ---------------- */
  A.pages.about = function (view) {
    var total = A.order.reduce(function (s, id) { return s + (A.modules[id].seedCount || 0); }, 0);
    view.replaceChildren(
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, 'ℹ️ About SentinelOps'))),
      el('div', { class: 'panel prose' },
        el('p', null, 'SentinelOps is a front-end reference platform for security operations (SOC), vulnerability management and cyber risk. It has ' + A.order.length + ' modules across ' + Object.keys(A.groups).length + ' domains and ' + A.fmt(total) + ' synthetic records.'),
        el('ul', null,
          el('li', null, 'Role-based access: Administrator, SOC Analyst, Security Engineer and Compliance Auditor each get their own dashboard and permissions.'),
          el('li', null, 'Hash-based router: every page has a shareable URL (#/m/security_alerts, #/m/security_alerts/12, #/analytics?m=vulnerabilities).'),
          el('li', null, 'Lazy-loaded datasets, full CRUD with validation, anomaly detection, CSV export, charts and global search.'),
          el('li', null, 'No build step and no dependencies: plain HTML, CSS and JavaScript.')),
        el('p', { class: 'muted' }, 'Sign-in here is a browser-only demo: accounts, sessions and the audit log live in localStorage, so it shows the access-control flow but is not a replacement for server-side authentication. All records are synthetic and the app contains no exploit or malware content.'),
        el('a', { class: 'btn primary', href: '#/dashboard' }, 'Back to dashboard')));
  };
})(window.Sec);
