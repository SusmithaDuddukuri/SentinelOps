/* SentinelOps dashboards: a different landing page for each role, built only from modules that role can read */
(function (A) {
  'use strict';
  var el = A.el;

  function loadRows(ids) {
    var out = {};
    var usable = ids.filter(function (id) { return A.modules[id] && A.Auth.can(id, 'r'); });
    return Promise.all(usable.map(function (id) { return A.Store.rows(id).then(function (r) { out[id] = r; }); })).then(function () { return out; });
  }

  function rowsOf(data, id) { return data[id] || []; }
  function open(r) { return r.status !== 'Completed'; }
  function count(rows, fn) { return rows.filter(fn).length; }

  function kpi(label, value, href, tone) {
    var inner = [el('div', { class: 'stat-v' }, A.fmt(value)), el('div', { class: 'stat-l' }, label)];
    return href ? el('a', { class: 'stat link ' + (tone || ''), href: href }, inner) : el('div', { class: 'stat ' + (tone || '') }, inner);
  }

  function ordered(rows, key, order) {
    var m = A.countBy(rows, key);
    var labels = order.filter(function (k) { return m[k] !== undefined; });
    Object.keys(m).forEach(function (k) { if (labels.indexOf(k) < 0) labels.push(k); });
    return { labels: labels, values: labels.map(function (k) { return m[k] || 0; }) };
  }

  function chartBar(title, rows, key, order, n) {
    var t = order ? ordered(rows, key, order) : A.top(A.countBy(rows, key), n || 8);
    return { type: 'bar', title: title, labels: t.labels, values: t.values };
  }
  function chartPie(title, rows, key, order) {
    var t = order ? ordered(rows, key, order) : A.top(A.countBy(rows, key), 6);
    return { type: 'doughnut', title: title, labels: t.labels, values: t.values };
  }

  function listPanel(title, modId, rows, render, emptyText) {
    var mod = A.modules[modId];
    return el('section', { class: 'panel' },
      el('h3', null, title, ' ', el('a', { class: 'link-btn', href: '#/m/' + modId }, 'open ' + mod.title)),
      rows.length ? el('ul', { class: 'hits' }, rows.map(function (r) {
        return el('li', null, el('a', { href: '#/m/' + modId + '/' + encodeURIComponent(r.id) }, r[mod.titleField] || r.code), ' ', render(r));
      })) : el('p', { class: 'muted' }, emptyText || 'Nothing to show.'));
  }

  function quickLinks(ids) {
    var usable = ids.filter(function (id) { return A.modules[id] && A.Auth.can(id, 'r'); });
    return el('section', { class: 'panel' }, el('h3', null, 'Your workspaces'),
      el('div', { class: 'tile-grid' }, usable.map(function (id) {
        var m = A.modules[id];
        return el('a', { class: 'tile', href: '#/m/' + id },
          el('span', { class: 'tile-i' }, m.icon), el('span', { class: 'tile-t' }, m.title),
          el('span', { class: 'tile-c' }, A.fmt(m.seedCount) + ' records' + (A.Auth.can(id, 'w') ? '' : ' · read-only')));
      })));
  }

  function hero(user, text, actions) {
    var role = A.Auth.ROLES[user.role];
    return el('div', { class: 'hero' },
      el('div', null, el('h1', null, 'Welcome back, ' + user.name.split(' ')[0]),
        el('p', null, role.label + ' — ' + text)),
      el('div', { class: 'head-actions' }, actions));
  }

  function shell(view, user, heroEl, kpiEls) {
    var chartBox = el('div', { class: 'chart-grid' }, el('div', { class: 'chart-card' }, A.loading('Loading live dashboard…')));
    var body = el('div', null, A.loading());
    var cards = el('div', { class: 'cards' }, kpiEls || []);
    view.replaceChildren(heroEl, cards, chartBox, body);
    return { cards: cards, chartBox: chartBox, body: body };
  }

  function fail(view, tk, e) { if (tk === A.token) A.errorBox(view, e); }

  /* ----- Analyst ----- */
  function analyst(view, user) {
    var tk = A.token;
    var ids = ['security_alerts', 'incidents', 'phishing_reports', 'detection_rules', 'threat_actors', 'playbooks', 'log_sources'];
    var triage = el('a', { class: 'btn primary', id: 'triage-link', href: '#/m/security_alerts' }, 'Open alert queue');
    var s = shell(view, user, hero(user, 'triage alerts, run investigations and track threats.', [
      triage,
      el('a', { class: 'btn', href: '#/m/incidents' }, 'Incidents')]), []);
    loadRows(ids).then(function (d) {
      if (tk !== A.token) return;
      var alerts = rowsOf(d, 'security_alerts'), inc = rowsOf(d, 'incidents'), ph = rowsOf(d, 'phishing_reports');
      var hot = alerts.filter(function (r) { return open(r) && (r.severity === 'High' || r.severity === 'Critical'); });
      var top = alerts.filter(open).sort(function (a, b) { return b.score - a.score; }).slice(0, 10);
      s.cards.replaceChildren(
        kpi('High / Critical open alerts', hot.length, '#/m/security_alerts', 'tone-red'),
        kpi('Open incidents', count(inc, open), '#/m/incidents'),
        kpi('Avg alert risk score', Math.round(A.stats(alerts, 'score').avg), '#/m/security_alerts'),
        kpi('Phishing under analysis', count(ph, function (r) { return r.verdict === 'Under analysis'; }), '#/m/phishing_reports'));
      if (top[0]) { triage.setAttribute('href', '#/m/security_alerts/' + encodeURIComponent(top[0].id)); triage.textContent = 'Triage highest-risk alert'; }
      s.chartBox.replaceChildren();
      A.Charts.mount(s.chartBox, [
        chartBar('Alerts by severity', alerts, 'severity', ['Informational', 'Low', 'Medium', 'High', 'Critical']),
        chartPie('Alerts by source', alerts, 'source'),
        chartBar('Incidents by category', inc, 'category')]);
      s.body.replaceChildren(
        el('div', { class: 'two-col' },
          listPanel('Triage queue — highest-risk open alerts', 'security_alerts', top, function (r) { return [A.badge(r.severity), ' score ' + r.score]; }),
          listPanel('Open critical incidents', 'incidents', inc.filter(function (r) { return open(r) && r.severity === 'Critical'; }).slice(0, 10), function (r) { return [A.badge(r.category), ' ', r.zone]; }, 'No open critical incidents.')),
        quickLinks(ids.concat(['firewall_rules', 'endpoints'])));
    }).catch(function (e) { fail(view, tk, e); });
  }

  /* ----- Engineer ----- */
  function engineer(view, user) {
    var tk = A.token;
    var ids = ['vulnerabilities', 'assets', 'patch_jobs', 'certificates', 'endpoints', 'firewall_rules'];
    var s = shell(view, user, hero(user, 'keep assets patched, certificates valid and endpoints healthy.', [
      el('a', { class: 'btn primary', href: '#/m/vulnerabilities' }, 'Open vulnerabilities'),
      el('a', { class: 'btn', href: '#/m/patch_jobs' }, 'Patch jobs')]), []);
    loadRows(ids.concat(['security_alerts'])).then(function (d) {
      if (tk !== A.token) return;
      var v = rowsOf(d, 'vulnerabilities'), a = rowsOf(d, 'assets'), c = rowsOf(d, 'certificates'), e = rowsOf(d, 'endpoints'), p = rowsOf(d, 'patch_jobs');
      var expiring = c.filter(function (r) { return r.days <= 30; }).sort(function (x, y) { return x.days - y.days; });
      var worst = v.filter(open).sort(function (x, y) { return y.cvss - x.cvss; }).slice(0, 10);
      s.cards.replaceChildren(
        kpi('Critical vulnerabilities open', count(v, function (r) { return open(r) && r.severity === 'Critical'; }), '#/m/vulnerabilities', 'tone-red'),
        kpi('Average CVSS', Math.round(A.stats(v, 'cvss').avg * 10) / 10, '#/m/vulnerabilities'),
        kpi('Crown-jewel assets', count(a, function (r) { return r.criticality === 'Crown jewel'; }), '#/m/assets'),
        kpi('Certificates ≤ 30 days', expiring.length, '#/m/certificates', 'tone-amber'),
        kpi('Avg patch success %', Math.round(A.stats(p, 'success').avg), '#/m/patch_jobs'));
      s.chartBox.replaceChildren();
      A.Charts.mount(s.chartBox, [
        chartBar('Vulnerabilities by severity', v, 'severity', ['Low', 'Medium', 'High', 'Critical']),
        chartPie('Assets by criticality', a, 'criticality', ['Low', 'Medium', 'High', 'Crown jewel']),
        chartPie('Endpoint agent health', e, 'agent')]);
      s.body.replaceChildren(
        el('div', { class: 'two-col' },
          listPanel('Highest-CVSS open findings', 'vulnerabilities', worst, function (r) { return [A.badge(r.severity), ' CVSS ' + r.cvss]; }),
          listPanel('Certificates expiring soon', 'certificates', expiring.slice(0, 10), function (r) { return r.days < 0 ? 'expired ' + (-r.days) + ' days ago' : 'in ' + r.days + ' days'; }, 'No certificates expire in the next 30 days.')),
        quickLinks(ids));
    }).catch(function (err) { fail(view, tk, err); });
  }

  /* ----- Auditor ----- */
  function auditor(view, user) {
    var tk = A.token;
    var ids = ['risk_register', 'audits', 'compliance_controls', 'vendor_risk'];
    var s = shell(view, user, hero(user, 'review risks, controls and audit findings. Operational data is read-only for you.', [
      el('a', { class: 'btn primary', href: '#/m/risk_register' }, 'Open risk register'),
      el('a', { class: 'btn', href: '#/m/compliance_controls' }, 'Control library')]), []);
    loadRows(ids).then(function (d) {
      if (tk !== A.token) return;
      var r = rowsOf(d, 'risk_register'), au = rowsOf(d, 'audits'), cc = rowsOf(d, 'compliance_controls'), vr = rowsOf(d, 'vendor_risk');
      var bad = cc.filter(function (x) { return x.test === 'Ineffective'; }).slice(0, 10);
      var overdue = vr.filter(function (x) { return x.assessment === 'Overdue'; }).sort(function (x, y) { return x.score - y.score; }).slice(0, 10);
      s.cards.replaceChildren(
        kpi('High / Extreme risks', count(r, function (x) { return x.tier === 'High' || x.tier === 'Extreme'; }), '#/m/risk_register', 'tone-red'),
        kpi('Ineffective controls', count(cc, function (x) { return x.test === 'Ineffective'; }), '#/m/compliance_controls', 'tone-amber'),
        kpi('Audits with major findings', count(au, function (x) { return x.result === 'Major findings' || x.result === 'Qualified'; }), '#/m/audits'),
        kpi('Overdue vendor assessments', count(vr, function (x) { return x.assessment === 'Overdue'; }), '#/m/vendor_risk'));
      s.chartBox.replaceChildren();
      A.Charts.mount(s.chartBox, [
        chartPie('Risks by tier', r, 'tier', ['Low', 'Medium', 'High', 'Extreme']),
        chartBar('Control test results', cc, 'test', ['Effective', 'Partially effective', 'Ineffective', 'Not tested']),
        chartBar('Audit results', au, 'result', ['Clean', 'Minor findings', 'Major findings', 'Qualified'])]);
      s.body.replaceChildren(
        el('div', { class: 'two-col' },
          listPanel('Ineffective controls', 'compliance_controls', bad, function (x) { return [A.badge(x.framework), ' maturity ' + x.maturity]; }, 'No ineffective controls.'),
          listPanel('Overdue vendor assessments', 'vendor_risk', overdue, function (x) { return [A.badge(x.tier), ' rating ' + x.score]; }, 'No overdue assessments.')),
        quickLinks(ids.concat(['security_alerts', 'vulnerabilities', 'assets', 'user_accounts'])));
    }).catch(function (e) { fail(view, tk, e); });
  }

  /* ----- Admin ----- */
  function admin(view, user) {
    var tk = A.token;
    var s = shell(view, user, hero(user, 'oversee users, access and the whole platform.', [
      el('a', { class: 'btn primary', href: '#/admin/users' }, 'Manage users'),
      el('a', { class: 'btn', href: '#/admin/audit' }, 'Audit log')]), []);
    loadRows(['security_alerts', 'vulnerabilities', 'risk_register']).then(function (d) {
      if (tk !== A.token) return;
      var users = A.Auth.users();
      var log = A.Auth.auditLog();
      var day = Date.now() - 24 * 3600 * 1000;
      var recent = log.filter(function (x) { return x.t >= day; });
      var al = rowsOf(d, 'security_alerts'), v = rowsOf(d, 'vulnerabilities'), r = rowsOf(d, 'risk_register');
      s.cards.replaceChildren(
        kpi('Active users', count(users, function (u) { return !u.disabled && !u.pending; }), '#/admin/users'),
        kpi('Pending access requests', count(users, function (u) { return u.pending; }), '#/admin/users', count(users, function (u) { return u.pending; }) ? 'tone-amber' : ''),
        kpi('Audit events (24h)', recent.length, '#/admin/audit'),
        kpi('Failed sign-ins (24h)', count(recent, function (x) { return x.action === 'auth.failed'; }), '#/admin/audit', 'tone-amber'),
        kpi('Critical open alerts', count(al, function (x) { return open(x) && x.severity === 'Critical'; }), '#/m/security_alerts', 'tone-red'),
        kpi('Critical vulnerabilities', count(v, function (x) { return open(x) && x.severity === 'Critical'; }), '#/m/vulnerabilities'));
      var byRole = {};
      users.filter(function (u) { return !u.pending; }).forEach(function (u) { var l = A.Auth.ROLES[u.role].label; byRole[l] = (byRole[l] || 0) + 1; });
      var rl = A.top(byRole, 6);
      var byAction = A.top(A.countBy(log, 'action'), 8);
      s.chartBox.replaceChildren();
      A.Charts.mount(s.chartBox, [
        { type: 'doughnut', title: 'Users by role', labels: rl.labels, values: rl.values },
        { type: 'bar', title: 'Audit events by action', labels: byAction.labels, values: byAction.values },
        chartBar('Alerts by severity', al, 'severity', ['Informational', 'Low', 'Medium', 'High', 'Critical']),
        chartPie('Risks by tier', r, 'tier', ['Low', 'Medium', 'High', 'Extreme'])]);
      s.body.replaceChildren(
        el('section', { class: 'panel' }, el('h3', null, 'Recent activity ', el('a', { class: 'link-btn', href: '#/admin/audit' }, 'full audit log')),
          log.length ? el('ul', { class: 'hits' }, log.slice(0, 8).map(function (x) {
            return el('li', null, el('b', null, x.action), ' · ' + x.user + ' ', el('span', { class: 'muted' }, new Date(x.t).toLocaleString() + (x.detail ? ' · ' + x.detail : '')));
          })) : el('p', { class: 'muted' }, 'No activity recorded yet.')),
        quickLinks(A.order));
    }).catch(function (e) { fail(view, tk, e); });
  }

  A.pages.dashboard = function (view) {
    var user = A.Auth.current();
    if (!user) return A.pages.denied(view, 'Please sign in.');
    document.title = 'Dashboard · SentinelOps';
    if (user.role === 'admin') return admin(view, user);
    if (user.role === 'analyst') return analyst(view, user);
    if (user.role === 'engineer') return engineer(view, user);
    if (user.role === 'auditor') return auditor(view, user);
    A.pages.denied(view, 'Your role has no dashboard.');
  };
})(window.Sec);
