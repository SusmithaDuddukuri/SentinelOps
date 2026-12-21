/* SentinelOps pages: sign in, profile, user administration, audit log, access denied */
(function (A) {
  'use strict';
  var el = A.el;

  function safeNext(n) {
    if (!n || n.charAt(0) !== '/' || n.charAt(1) === '/' || n.indexOf('/login') === 0) return '/dashboard';
    return n;
  }
  function when(t) { return t ? new Date(t).toLocaleString() : '—'; }

  /* ---------------- Access denied ---------------- */
  A.pages.denied = function (view, msg) {
    view.replaceChildren(el('div', { class: 'empty-state' },
      el('div', { class: 'big-icon' }, '🚫'),
      el('h2', null, 'Access denied'),
      el('p', null, msg || 'Your role does not have permission to open this page.'),
      el('div', { class: 'head-actions center-actions' },
        el('a', { class: 'btn primary', href: '#/dashboard' }, 'Go to my dashboard'),
        el('button', { class: 'btn', onclick: function () { history.back(); } }, 'Go back'))));
  };

  /* ---------------- Sign in ---------------- */
  A.pages.login = function (view, query) {
    var next = safeNext(query.get('next'));
    var email = el('input', { type: 'text', id: 'login-email', name: 'email', autocomplete: 'username', placeholder: 'you@company.com', 'aria-label': 'Email' });
    var pw = el('input', { type: 'password', id: 'login-password', name: 'password', autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Password' });
    var err = el('div', { class: 'auth-error', role: 'alert' });
    err.style.display = 'none';
    function showErr(m) { err.textContent = m; err.style.display = m ? 'block' : 'none'; }
    var toggle = el('button', { type: 'button', class: 'link-btn', id: 'toggle-pw', onclick: function () {
      var show = pw.getAttribute('type') === 'password';
      pw.setAttribute('type', show ? 'text' : 'password');
      toggle.textContent = show ? 'Hide' : 'Show';
    } }, 'Show');

    var form = el('form', { class: 'auth-form', id: 'login-form', onsubmit: function (e) {
      e.preventDefault();
      var res = A.Auth.login(email.value, pw.value);
      if (!res.ok) { showErr(res.error); pw.value = ''; pw.focus(); return; }
      showErr('');
      A.toast('Welcome, ' + res.user.name, 'ok');
      if (res.user.role === 'admin' && A.Auth.pendingCount()) A.toast(A.Auth.pendingCount() + ' access request(s) awaiting your approval', 'warn');
      location.hash = '#' + next;
    } },
      el('label', { class: 'field' }, el('span', null, 'Email'), email),
      el('label', { class: 'field' }, el('span', null, 'Password ', toggle), pw),
      err,
      el('button', { class: 'btn primary wide-btn', type: 'submit', id: 'login-submit' }, 'Sign in'),
      el('button', { class: 'link-btn', type: 'button', id: 'forgot-pw', onclick: function () {
        A.modal({
          title: 'Forgot your password?',
          body: el('p', null, 'Passwords are reset by an administrator. Ask your SentinelOps administrator to open Users & Roles → Reset password; you will receive a temporary password and can change it from My Profile after signing in.'),
          actions: function (close) { return [el('button', { class: 'btn primary', onclick: close }, 'Got it')]; }
        });
      } }, 'Forgot password?'));

    var demo = (window.DEMO_ACCOUNTS || []);
    var demoBox = el('div', { class: 'demo-box' },
      el('h4', null, 'Demo accounts'),
      el('p', { class: 'muted' }, 'Pick a role to see its dashboard and access limits.'),
      el('table', { class: 'grid demo-table' }, el('tbody', null, demo.map(function (d) {
        return el('tr', null,
          el('td', null, A.roleBadge(d.role)),
          el('td', null, el('code', null, d.email), el('br'), el('small', { class: 'muted' }, d.password)),
          el('td', { class: 'actions-col' }, el('button', { type: 'button', class: 'btn demo-use', 'data-role': d.role, onclick: function () {
            email.value = d.email; pw.value = d.password; showErr(''); pw.focus();
          } }, 'Use')));
      }))));

    view.replaceChildren(el('div', { class: 'auth-wrap' },
      el('div', { class: 'auth-card' },
        el('div', { class: 'auth-brand' }, el('span', { class: 'logo' }, '🛡️'), el('div', null, el('h1', null, 'SentinelOps'), el('p', { class: 'muted' }, 'Security Operations Platform'))),
        A.Auth.notice ? el('div', { class: 'auth-notice' }, A.Auth.notice) : null,
        form,
        el('p', { class: 'signup-line' }, 'New here? ', el('a', { href: '#/signup', id: 'signup-link' }, 'Request access')),
        demoBox,
        el('p', { class: 'muted tiny' }, 'Demo build: sign-in runs in your browser only and is not a substitute for server-side authentication.'))));
    A.Auth.notice = '';
    email.focus();
  };

  /* ---------------- Request access (self-service sign-up) ---------------- */
  A.pages.signup = function (view) {
    var name = el('input', { type: 'text', id: 'su-name', name: 'name', autocomplete: 'name', placeholder: 'Your full name' });
    var email = el('input', { type: 'text', id: 'su-email', name: 'email', autocomplete: 'email', placeholder: 'you@company.com' });
    var role = el('select', { id: 'su-role', name: 'role' }, ['analyst', 'engineer', 'auditor'].map(function (k) { return el('option', { value: k }, A.Auth.ROLES[k].label); }));
    var pw = el('input', { type: 'password', id: 'su-pw', name: 'password', autocomplete: 'new-password' });
    var pw2 = el('input', { type: 'password', id: 'su-pw2', name: 'confirm', autocomplete: 'new-password' });
    var note = el('input', { type: 'text', id: 'su-note', name: 'note', placeholder: 'Team / reason for access (optional)', maxlength: 200 });
    var hint = el('p', { class: 'muted tiny', id: 'su-hint' }, A.Auth.ROLES.analyst.blurb);
    role.addEventListener('change', function () { hint.textContent = A.Auth.ROLES[role.value].blurb; });
    var err = el('div', { class: 'auth-error', role: 'alert' });
    err.style.display = 'none';
    var card = el('div', { class: 'auth-card' });

    var form = el('form', { class: 'auth-form', id: 'signup-form', onsubmit: function (e) {
      e.preventDefault();
      var r = A.Auth.signup({ name: name.value, email: email.value, role: role.value, password: pw.value, confirm: pw2.value, note: note.value });
      if (!r.ok) { err.textContent = r.error; err.style.display = 'block'; return; }
      card.replaceChildren(
        el('div', { class: 'auth-brand' }, el('span', { class: 'logo' }, '✅'), el('div', null, el('h1', null, 'Request sent'), el('p', { class: 'muted' }, 'Awaiting approval'))),
        el('p', { id: 'su-done' }, 'Thanks, ' + name.value.trim().split(' ')[0] + '. An administrator will review your request for the ' + A.Auth.ROLES[role.value].label + ' role. You can sign in once it is approved.'),
        el('a', { class: 'btn primary wide-btn', href: '#/login', id: 'su-back' }, 'Back to sign in'));
    } },
      el('label', { class: 'field' }, el('span', null, 'Full name'), name),
      el('label', { class: 'field' }, el('span', null, 'Work email'), email),
      el('label', { class: 'field' }, el('span', null, 'Role you are requesting'), role), hint,
      el('label', { class: 'field' }, el('span', null, 'Password (8+ chars, upper, lower, digit)'), pw),
      el('label', { class: 'field' }, el('span', null, 'Confirm password'), pw2),
      el('label', { class: 'field' }, el('span', null, 'Note for the administrator'), note),
      err,
      el('button', { class: 'btn primary wide-btn', type: 'submit', id: 'su-submit' }, 'Request access'),
      el('p', { class: 'signup-line' }, 'Already have an account? ', el('a', { href: '#/login', id: 'su-login' }, 'Sign in')));

    card.replaceChildren(
      el('div', { class: 'auth-brand' }, el('span', { class: 'logo' }, '🛡️'), el('div', null, el('h1', null, 'Request access'), el('p', { class: 'muted' }, 'SentinelOps Security Operations Platform'))),
      form,
      el('p', { class: 'muted tiny' }, 'New accounts have no access until an administrator approves them. Administrator accounts are created by existing administrators only.'));
    view.replaceChildren(el('div', { class: 'auth-wrap' }, card));
    name.focus();
  };

  /* ---------------- Profile ---------------- */
  A.pages.profile = function (view) {
    var user = A.Auth.current();
    var role = A.Auth.ROLES[user.role];
    var oldPw = el('input', { type: 'password', id: 'pw-old', autocomplete: 'current-password' });
    var newPw = el('input', { type: 'password', id: 'pw-new', autocomplete: 'new-password' });
    var newPw2 = el('input', { type: 'password', id: 'pw-new2', autocomplete: 'new-password' });
    var msg = el('div', { class: 'auth-error' });
    msg.style.display = 'none';
    function show(m, ok) { msg.textContent = m; msg.className = ok ? 'auth-ok' : 'auth-error'; msg.style.display = m ? 'block' : 'none'; }

    var pwForm = el('form', { class: 'form-grid', id: 'pw-form', onsubmit: function (e) {
      e.preventDefault();
      if (newPw.value !== newPw2.value) return show('New passwords do not match.');
      var r = A.Auth.changePassword(oldPw.value, newPw.value);
      if (!r.ok) return show(r.error);
      oldPw.value = newPw.value = newPw2.value = '';
      show('Password updated.', true);
      A.toast('Password updated', 'ok');
    } },
      el('label', { class: 'field' }, el('span', null, 'Current password'), oldPw),
      el('label', { class: 'field' }, el('span', null, 'New password'), newPw),
      el('label', { class: 'field' }, el('span', null, 'Confirm new password'), newPw2),
      el('div', null, msg, el('button', { class: 'btn primary', type: 'submit' }, 'Update password')));

    var groups = Object.keys(A.groups);
    var table = el('table', { class: 'grid' },
      el('thead', null, el('tr', null, el('th', null, 'Module group'), el('th', null, 'Your access'))),
      el('tbody', null, groups.map(function (g) {
        var p = A.Auth.groupAccess(user.role, g);
        var label = !p ? 'No access' : [p.indexOf('r') >= 0 ? 'View' : '', p.indexOf('w') >= 0 ? 'Create / edit' : '', p.indexOf('d') >= 0 ? 'Delete' : ''].filter(Boolean).join(' · ');
        return el('tr', null, el('td', null, g), el('td', null, label));
      })));

    view.replaceChildren(
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, '👤 My Profile')),
        el('button', { class: 'btn danger', id: 'profile-signout', onclick: A.signOut }, 'Sign out')),
      el('div', { class: 'panel' },
        el('div', { class: 'profile-head' }, el('span', { class: 'avatar big' }, A.initials(user.name)),
          el('div', null, el('h3', null, user.name), el('div', null, user.email), el('div', { class: 'profile-role' }, A.roleBadge(user.role)),
            el('p', { class: 'muted' }, role.blurb), el('p', { class: 'muted tiny' }, 'Last sign-in: ' + when(user.lastLogin)))),
        el('a', { class: 'btn', href: '#/dashboard' }, 'Open my dashboard')),
      el('div', { class: 'panel' }, el('h3', null, 'What my role can do'), el('div', { class: 'table-scroll' }, table)),
      el('div', { class: 'panel' }, el('h3', null, 'Change password'), pwForm));
  };

  /* ---------------- Admin: users ---------------- */
  A.pages.adminUsers = function (view) {
    if (!A.Auth.isAdmin()) return A.pages.denied(view, 'Only administrators can manage users.');
    var me = A.Auth.current();
    var allUsers = A.Auth.users();
    var users = allUsers.filter(function (u) { return !u.pending; });
    var pending = allUsers.filter(function (u) { return u.pending; });

    function approveForm(u) {
      var role = el('select', { name: 'role', id: 'approve-role' }, Object.keys(A.Auth.ROLES).map(function (k) { return el('option', { value: k }, A.Auth.ROLES[k].label); }));
      role.value = u.requestedRole || u.role;
      var err = el('div', { class: 'auth-error' });
      err.style.display = 'none';
      A.modal({
        title: 'Approve access for ' + u.name,
        body: el('div', null, el('p', { class: 'muted' }, u.email + (u.note ? ' — "' + u.note + '"' : '') + '. Requested: ' + A.Auth.ROLES[u.requestedRole || u.role].label + '.'),
          el('label', { class: 'field' }, el('span', null, 'Grant role'), role), err),
        actions: function (close) {
          return [
            el('button', { class: 'btn', onclick: close }, 'Cancel'),
            el('button', { class: 'btn primary', id: 'approve-save', onclick: function () {
              var r = A.Auth.approveUser(u.id, role.value);
              if (!r.ok) { err.textContent = r.error; err.style.display = 'block'; return; }
              close(); A.toast(u.name + ' approved as ' + A.Auth.ROLES[role.value].label, 'ok'); A.route();
            } }, 'Approve')
          ];
        }
      });
    }

    function userForm(u) {
      var isNew = !u;
      var name = el('input', { type: 'text', name: 'name', value: u ? u.name : '' });
      var email = el('input', { type: 'text', name: 'email', value: u ? u.email : '', disabled: !isNew });
      var role = el('select', { name: 'role' }, Object.keys(A.Auth.ROLES).map(function (k) { return el('option', { value: k }, A.Auth.ROLES[k].label); }));
      role.value = u ? u.role : 'analyst';
      var pw = el('input', { type: 'text', name: 'password', value: '' });
      var dis = el('input', { type: 'checkbox', name: 'disabled' });
      dis.checked = !!(u && u.disabled);
      var err = el('div', { class: 'auth-error' });
      err.style.display = 'none';
      var fields = [
        el('label', { class: 'field' }, el('span', null, 'Full name'), name),
        el('label', { class: 'field' }, el('span', null, 'Email'), email),
        el('label', { class: 'field' }, el('span', null, 'Role'), role)
      ];
      if (isNew) fields.push(el('label', { class: 'field' }, el('span', null, 'Initial password'), pw));
      else fields.push(el('label', { class: 'field inline' }, el('span', null, 'Account disabled'), dis));
      A.modal({
        title: isNew ? 'Add user' : 'Edit user',
        body: el('div', null, el('div', { class: 'form-grid' }, fields), err),
        actions: function (close) {
          return [
            el('button', { class: 'btn', onclick: close }, 'Cancel'),
            el('button', { class: 'btn primary', id: 'user-save', onclick: function () {
              var r = isNew
                ? A.Auth.addUser({ name: name.value, email: email.value, role: role.value, password: pw.value })
                : A.Auth.updateUser(u.id, { name: name.value, role: role.value, disabled: dis.checked });
              if (!r.ok) { err.textContent = r.error; err.style.display = 'block'; return; }
              close(); A.toast(isNew ? 'User added' : 'User updated', 'ok'); A.route();
            } }, isNew ? 'Add user' : 'Save changes')
          ];
        }
      });
    }

    function resetPw(u) {
      A.confirm('Reset password', 'Generate a new temporary password for ' + u.name + '?', function () {
        var r = A.Auth.resetPassword(u.id);
        if (!r.ok) return A.toast(r.error, 'warn');
        A.modal({
          title: 'Temporary password',
          body: el('div', null, el('p', null, 'Share this with ' + u.name + ' securely. It is shown only once.'), el('p', null, el('code', { class: 'temp-pw' }, r.password))),
          actions: function (close) {
            return [
              el('button', { class: 'btn', onclick: function () {
                try { navigator.clipboard.writeText(r.password).then(function () { A.toast('Copied', 'ok'); }, function () { A.toast('Copy not available — select and copy manually', 'warn'); }); }
                catch (e) { A.toast('Copy not available — select and copy manually', 'warn'); }
              } }, 'Copy'),
              el('button', { class: 'btn primary', onclick: close }, 'Done')
            ];
          }
        });
      }, 'Reset password');
    }

    view.replaceChildren(
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, '👥 Users & Roles'), el('p', { class: 'muted' }, users.length + ' accounts' + (pending.length ? ' and ' + pending.length + ' pending request(s)' : '') + '. Roles control which dashboard and modules each person sees.')),
        el('div', { class: 'head-actions' }, el('button', { class: 'btn primary', id: 'add-user', onclick: function () { userForm(null); } }, '＋ Add user'))),
      pending.length ? el('section', { class: 'panel pending-panel', id: 'pending-panel' }, el('h3', null, '⏳ Pending access requests (' + pending.length + ')'),
        el('div', { class: 'table-scroll' }, el('table', { class: 'grid' },
          el('thead', null, el('tr', null, ['Name', 'Email', 'Requested role', 'Note', 'Requested', 'Actions'].map(function (h) { return el('th', null, h); }))),
          el('tbody', null, pending.map(function (u) {
            return el('tr', null, el('td', null, u.name), el('td', null, u.email), el('td', null, A.roleBadge(u.requestedRole || u.role)), el('td', null, u.note || '—'), el('td', null, when(u.created)),
              el('td', { class: 'actions-col' },
                el('button', { class: 'link-btn approve', onclick: function () { approveForm(u); } }, 'Approve'),
                el('button', { class: 'link-btn danger', onclick: function () {
                  A.confirm('Reject request', 'Reject and delete the access request from ' + u.name + '?', function () {
                    var r = A.Auth.rejectUser(u.id); if (!r.ok) return A.toast(r.error, 'warn');
                    A.toast('Request rejected', 'ok'); A.route();
                  }, 'Reject');
                } }, 'Reject')));
          }))))) : null,
      el('div', { class: 'table-scroll' }, el('table', { class: 'grid' },
        el('thead', null, el('tr', null, ['Name', 'Email', 'Role', 'Status', 'Last sign-in', 'Actions'].map(function (h) { return el('th', null, h); }))),
        el('tbody', null, users.map(function (u) {
          var self = u.id === me.id;
          return el('tr', null,
            el('td', null, u.name + (self ? ' (you)' : '')), el('td', null, u.email), el('td', null, A.roleBadge(u.role)),
            el('td', null, u.disabled ? el('span', { class: 'badge b3' }, 'Disabled') : el('span', { class: 'badge b0' }, 'Active')),
            el('td', null, when(u.lastLogin)),
            el('td', { class: 'actions-col' },
              el('button', { class: 'link-btn', onclick: function () { userForm(u); } }, 'Edit'),
              el('button', { class: 'link-btn', onclick: function () { resetPw(u); } }, 'Reset password'),
              self ? null : el('button', { class: 'link-btn ' + (u.disabled ? '' : 'danger'), onclick: function () {
                var r = A.Auth.updateUser(u.id, { disabled: !u.disabled });
                if (!r.ok) return A.toast(r.error, 'warn');
                A.toast(u.disabled ? 'User enabled' : 'User disabled', 'ok'); A.route();
              } }, u.disabled ? 'Enable' : 'Disable')));
        })))),
      el('div', { class: 'panel' }, el('h3', null, 'Role permissions'),
        el('div', { class: 'table-scroll' }, el('table', { class: 'grid' },
          el('thead', null, el('tr', null, [el('th', null, 'Module group')].concat(Object.keys(A.Auth.ROLES).map(function (k) { return el('th', null, A.Auth.ROLES[k].label); })))),
          el('tbody', null, Object.keys(A.groups).map(function (g) {
            return el('tr', null, [el('td', null, g)].concat(Object.keys(A.Auth.ROLES).map(function (k) {
              var p = A.Auth.groupAccess(k, g);
              return el('td', null, !p ? '—' : (p.indexOf('d') >= 0 ? 'Full' : p.indexOf('w') >= 0 ? 'Edit' : 'Read'));
            })));
          }))))));
  };

  /* ---------------- Admin: audit log ---------------- */
  var auditState = { q: '', action: '', page: 1, size: 20 };
  A.pages.adminAudit = function (view) {
    if (!A.Auth.isAdmin()) return A.pages.denied(view, 'Only administrators can view the audit log.');
    var all = A.Auth.auditLog();
    var actions = Object.keys(A.countBy(all, 'action')).sort();
    var box = el('div', null);
    var info = el('span', { class: 'muted' });

    function filtered() {
      var q = auditState.q.trim().toLowerCase();
      return all.filter(function (x) {
        if (auditState.action && x.action !== auditState.action) return false;
        return !q || (x.user + ' ' + x.action + ' ' + x.detail).toLowerCase().indexOf(q) >= 0;
      });
    }
    function draw() {
      var data = filtered();
      var pages = Math.max(1, Math.ceil(data.length / auditState.size));
      if (auditState.page > pages) auditState.page = pages;
      var slice = data.slice((auditState.page - 1) * auditState.size, auditState.page * auditState.size);
      info.textContent = data.length + ' of ' + all.length + ' events';
      box.replaceChildren(
        el('div', { class: 'table-scroll' }, el('table', { class: 'grid' },
          el('thead', null, el('tr', null, ['Time', 'User', 'Role', 'Action', 'Detail'].map(function (h) { return el('th', null, h); }))),
          el('tbody', null, slice.length ? slice.map(function (x) {
            return el('tr', null, el('td', null, when(x.t)), el('td', null, x.user), el('td', null, x.role || '—'), el('td', null, A.badge(x.action)), el('td', null, x.detail));
          }) : [el('tr', null, el('td', { colspan: 5, class: 'muted center' }, 'No events match.'))]))),
        el('div', { class: 'pager' },
          el('button', { class: 'btn', disabled: auditState.page <= 1, onclick: function () { auditState.page--; draw(); } }, '‹ Prev'),
          el('span', null, 'Page ' + auditState.page + ' of ' + pages),
          el('button', { class: 'btn', disabled: auditState.page >= pages, onclick: function () { auditState.page++; draw(); } }, 'Next ›')));
    }

    var q = el('input', { type: 'search', placeholder: 'Search user, action or detail…', value: auditState.q, 'aria-label': 'Search audit log' });
    q.addEventListener('input', A.debounce(function () { auditState.q = q.value; auditState.page = 1; draw(); }, 150));
    var sel = el('select', { 'aria-label': 'Filter by action', onchange: function () { auditState.action = sel.value; auditState.page = 1; draw(); } },
      el('option', { value: '' }, 'All actions'), actions.map(function (a) { return el('option', { value: a }, a); }));
    sel.value = auditState.action;

    view.replaceChildren(
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, '📜 Audit Log'), el('p', { class: 'muted' }, 'Sign-ins, record changes, exports and user administration (latest 400 events).')),
        el('div', { class: 'head-actions' },
          el('button', { class: 'btn', onclick: function () {
            var rows = filtered().map(function (x) { return { id: new Date(x.t).toISOString(), user: x.user, role: x.role, action: x.action, detail: x.detail }; });
            A.download('audit-log.csv', A.toCSV(rows, [{ key: 'user', label: 'User' }, { key: 'role', label: 'Role' }, { key: 'action', label: 'Action' }, { key: 'detail', label: 'Detail' }]).replace(/^"?ID"?/, 'Time'));
            A.toast('Exported ' + rows.length + ' events', 'ok');
          } }, '⬇ Export CSV'),
          el('button', { class: 'btn danger', onclick: function () {
            A.confirm('Clear audit log', 'Delete all stored audit events? A single "audit.clear" event will remain.', function () { A.Auth.clearAudit(); A.toast('Audit log cleared', 'ok'); A.route(); }, 'Clear log');
          } }, 'Clear log'))),
      el('div', { class: 'toolbar' }, q, sel, info), box);
    draw();
  };
})(window.Sec);
