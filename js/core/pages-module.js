/* SentinelOps pages: module list (search / filter / sort / paginate / CRUD / export) and record detail */
(function (A) {
  'use strict';
  var el = A.el;

  A.notFound = function (view, msg) {
    view.replaceChildren(el('div', { class: 'empty-state' },
      el('h2', null, 'Not found'),
      el('p', null, msg || 'The page you are looking for does not exist.'),
      el('a', { class: 'btn primary', href: '#/dashboard' }, 'Go to dashboard')));
  };

  A.errorBox = function (view, err) {
    view.replaceChildren(el('div', { class: 'empty-state' },
      el('h2', null, 'Something went wrong'),
      el('p', null, String((err && err.message) || err)),
      el('a', { class: 'btn', href: '#/dashboard' }, 'Back to dashboard')));
  };

  A.loading = function (text) {
    return el('div', { class: 'loading' }, el('div', { class: 'spinner' }), text || 'Loading…');
  };

  A.formatValue = function (f, v) {
    if (v === undefined || v === null || v === '') return '—';
    if (f.type === 'bool') return v ? '✓ Yes' : '— No';
    if (f.type === 'number') return A.fmt(Number(v)) + (f.unit ? ' ' + f.unit : '');
    if (f.type === 'select' && (f.key === 'status' || f.badge)) return A.badge(v);
    if (f.key === 'zone') return v;
    return String(v);
  };

  function selectFields(mod) { return mod.fields.filter(function (f) { return f.type === 'select' && f.key !== 'zone'; }); }

  /* ---------------- Form ---------------- */
  function openForm(mod, rec, onSaved) {
    if (!A.Auth.can(mod.id, 'w')) { A.toast('You have read-only access to this module', 'warn'); return; }
    var isNew = !rec;
    var data = rec ? Object.assign({}, rec) : {};
    var inputs = {};
    var errs = {};
    var today = new Date().toISOString().slice(0, 10);
    var grid = el('div', { class: 'form-grid' });

    mod.fields.forEach(function (f) {
      var input;
      var val = data[f.key];
      if (f.type === 'select') {
        input = el('select', { name: f.key });
        f.options.forEach(function (o) { input.appendChild(el('option', { value: o }, o)); });
        input.value = val !== undefined ? val : f.options[0];
      } else if (f.type === 'bool') {
        input = el('input', { type: 'checkbox', name: f.key });
        input.checked = !!val;
      } else if (f.type === 'number') {
        input = el('input', { type: 'number', step: 'any', name: f.key, min: f.min, max: f.max });
        input.value = val !== undefined ? val : '';
      } else if (f.type === 'date') {
        input = el('input', { type: 'date', name: f.key });
        input.value = val !== undefined ? val : today;
      } else {
        input = el('input', { type: 'text', name: f.key, maxlength: 80 });
        input.value = val !== undefined ? val : (f.key === 'code' ? mod.prefix + '-N' + String(Date.now()).slice(-5) : '');
      }
      inputs[f.key] = input;
      errs[f.key] = el('div', { class: 'err' });
      var lab = el('label', { class: 'field' + (f.type === 'bool' ? ' inline' : '') },
        el('span', null, f.label + (f.required ? ' *' : '') + (f.unit ? ' (' + f.unit + ')' : '')), input, errs[f.key]);
      grid.appendChild(lab);
    });

    function collect() {
      var out = Object.assign({}, data);
      mod.fields.forEach(function (f) {
        var i = inputs[f.key];
        if (f.type === 'bool') out[f.key] = i.checked;
        else if (f.type === 'number') out[f.key] = i.value === '' ? null : Number(i.value);
        else out[f.key] = i.value.trim ? i.value.trim() : i.value;
      });
      return out;
    }

    function validate(out) {
      var bad = {};
      mod.fields.forEach(function (f) {
        var v = out[f.key];
        if (f.required && (v === null || v === '' || v === undefined)) bad[f.key] = f.label + ' is required';
        if (f.type === 'number' && v !== null && v !== undefined) {
          if (!isFinite(v)) bad[f.key] = 'Enter a valid number';
          else if (f.min !== undefined && v < f.min) bad[f.key] = 'Minimum is ' + f.min;
          else if (f.max !== undefined && v > f.max) bad[f.key] = 'Maximum is ' + f.max;
        }
      });
      if (typeof mod.validate === 'function') {
        (mod.validate(out) || []).forEach(function (e) { bad[e.key] = bad[e.key] || e.msg; });
      }
      return bad;
    }

    A.modal({
      title: (isNew ? 'Add ' : 'Edit ') + mod.title.replace(/s$/, ''),
      wide: true,
      body: grid,
      actions: function (close) {
        return [
          el('button', { class: 'btn', onclick: close }, 'Cancel'),
          el('button', { class: 'btn primary', onclick: function () {
            var out = collect();
            var bad = validate(out);
            Object.keys(errs).forEach(function (k) { errs[k].textContent = bad[k] || ''; });
            if (Object.keys(bad).length) { A.toast('Please fix the highlighted fields', 'warn'); return; }
            var saved = isNew ? A.Store.add(mod.id, out) : A.Store.update(mod.id, out);
            A.Auth.audit(isNew ? 'record.create' : 'record.update', mod.id + ' · ' + (saved.code || saved.id));
            close();
            A.toast(isNew ? 'Record added' : 'Record updated', 'ok');
            if (onSaved) onSaved(saved, isNew);
          } }, isNew ? 'Add record' : 'Save changes')
        ];
      }
    });
  }
  A.openForm = openForm;

  /* ---------------- List page ---------------- */
  A.pages.module = function (view, id) {
    var mod = A.modules[id];
    if (!mod) return A.notFound(view, 'Unknown module "' + id + '".');
    if (!A.Auth.can(id, 'r')) return A.pages.denied(view, 'Your role does not have access to ' + mod.title + '.');
    var perm = A.Auth.perm(id);
    var tk = A.token;
    view.replaceChildren(A.loading('Loading ' + mod.title + '…'));
    A.Store.rows(id).then(function (rows) {
      if (tk !== A.token) return;
      render(rows);
    }).catch(function (e) { if (tk === A.token) A.errorBox(view, e); });

    function render(rows) {
      var st = A.listState[id] = A.listState[id] || { q: '', f: {}, sk: 'id', sd: 1, page: 1, size: 15 };
      var tableCols = mod.fields.filter(function (f) { return f.table; });
      var selF = selectFields(mod);
      var ins = typeof mod.insights === 'function' ? mod.insights(rows) : { cards: [], charts: [] };
      var tableBox = el('div', { class: 'table-box' });
      var infoBox = el('span', { class: 'muted' });

      function filtered() {
        var data = rows;
        var q = st.q.trim().toLowerCase();
        if (q) data = data.filter(function (r) { return mod.searchKeys.some(function (k) { return String(r[k] === undefined ? '' : r[k]).toLowerCase().indexOf(q) >= 0; }); });
        Object.keys(st.f).forEach(function (k) { if (st.f[k]) data = data.filter(function (r) { return String(r[k]) === st.f[k]; }); });
        return data.slice().sort(function (a, b) { return A.cmp(a[st.sk], b[st.sk]) * st.sd; });
      }

      function refresh() {
        rows = rows; // rows variable is replaced on reload
        var data = filtered();
        var pages = Math.max(1, Math.ceil(data.length / st.size));
        if (st.page > pages) st.page = pages;
        var slice = data.slice((st.page - 1) * st.size, st.page * st.size);
        infoBox.textContent = data.length.toLocaleString('en-IN') + ' of ' + rows.length.toLocaleString('en-IN') + ' records';

        var thead = el('tr', null, tableCols.map(function (f) {
          var arrow = st.sk === f.key ? (st.sd > 0 ? ' ▲' : ' ▼') : '';
          var doSort = function () {
            if (st.sk === f.key) st.sd = -st.sd; else { st.sk = f.key; st.sd = 1; }
            refresh();
          };
          return el('th', { class: 'sortable', tabindex: '0', 'aria-sort': st.sk === f.key ? (st.sd > 0 ? 'ascending' : 'descending') : 'none', onclick: doSort, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doSort(); } } }, f.label + arrow);
        }).concat([el('th', { class: 'actions-col' }, 'Actions')]));

        var tbody = el('tbody');
        if (!slice.length) tbody.appendChild(el('tr', null, el('td', { colspan: tableCols.length + 1, class: 'muted center' }, 'No records match your filters.')));
        slice.forEach(function (r) {
          tbody.appendChild(el('tr', null,
            tableCols.map(function (f) {
              var v = A.formatValue(f, r[f.key]);
              if (f.key === 'name') return el('td', null, el('a', { href: '#/m/' + id + '/' + encodeURIComponent(r.id) }, v));
              return el('td', { class: f.type === 'number' ? 'num' : '' }, v);
            }),
            el('td', { class: 'actions-col' },
              el('a', { class: 'link-btn', href: '#/m/' + id + '/' + encodeURIComponent(r.id) }, 'View'),
              perm.w ? el('button', { class: 'link-btn', onclick: function () { openForm(mod, r, reload); } }, 'Edit') : null,
              perm.d ? el('button', { class: 'link-btn danger', onclick: function () {
                A.confirm('Delete record', 'Delete "' + (r[mod.titleField] || r.code) + '"? This cannot be undone.', function () {
                  A.Store.remove(id, r.id); A.Auth.audit('record.delete', id + ' · ' + (r.code || r.id)); A.toast('Record deleted', 'ok'); reload();
                }, 'Delete');
              } }, 'Delete') : null)));
        });

        var pager = el('div', { class: 'pager' },
          el('button', { class: 'btn', disabled: st.page <= 1, onclick: function () { st.page = 1; refresh(); } }, '« First'),
          el('button', { class: 'btn', disabled: st.page <= 1, onclick: function () { st.page--; refresh(); } }, '‹ Prev'),
          el('span', null, 'Page ' + st.page + ' of ' + pages),
          el('button', { class: 'btn', disabled: st.page >= pages, onclick: function () { st.page++; refresh(); } }, 'Next ›'),
          el('button', { class: 'btn', disabled: st.page >= pages, onclick: function () { st.page = pages; refresh(); } }, 'Last »'));
        var sizeSel = el('select', { 'aria-label': 'Rows per page', onchange: function () { st.size = Number(sizeSel.value); st.page = 1; refresh(); } },
          [10, 15, 25, 50, 100].map(function (n) { return el('option', { value: n }, n + ' / page'); }));
        sizeSel.value = String(st.size);
        pager.appendChild(sizeSel);

        tableBox.replaceChildren(el('div', { class: 'table-scroll' }, el('table', { class: 'grid' }, el('thead', null, thead), tbody)), pager);
      }

      function reload() {
        A.Store.rows(id).then(function (fresh) {
          if (tk !== A.token) return;
          rows = fresh;
          render(rows);
        });
      }

      var searchInput = el('input', { type: 'search', placeholder: 'Search ' + mod.title.toLowerCase() + '…', value: st.q, 'aria-label': 'Search records' });
      searchInput.addEventListener('input', A.debounce(function () { st.q = searchInput.value; st.page = 1; refresh(); }, 150));

      var filterEls = selF.slice(0, 3).map(function (f) {
        var s = el('select', { 'aria-label': 'Filter by ' + f.label, onchange: function () { st.f[f.key] = s.value; st.page = 1; refresh(); } },
          el('option', { value: '' }, 'All ' + f.label), f.options.map(function (o) { return el('option', { value: o }, o); }));
        s.value = st.f[f.key] || '';
        return s;
      });
      var zoneField = mod.fields.filter(function (f) { return f.key === 'zone'; })[0];
      if (zoneField) {
        var ms = el('select', { 'aria-label': 'Filter by zone', onchange: function () { st.f.zone = ms.value; st.page = 1; refresh(); } },
          el('option', { value: '' }, 'All Regions'), zoneField.options.map(function (o) { return el('option', { value: o }, o); }));
        ms.value = st.f.zone || '';
        filterEls.push(ms);
      }

      var alerts = typeof mod.alerts === 'function' ? mod.alerts(rows) : [];
      var alertBox = alerts.length ? el('details', { class: 'panel alerts' },
        el('summary', null, '⚠️ ' + alerts.length + ' anomal' + (alerts.length === 1 ? 'y' : 'ies') + ' detected by statistical check'),
        el('ul', null, alerts.slice(0, 12).map(function (a) {
          return el('li', null, el('a', { href: '#/m/' + id + '/' + encodeURIComponent(a.id) }, a.title), ' — ', a.msg);
        }))) : null;

      var chartGrid = el('div', { class: 'chart-grid' });

      view.replaceChildren(
        el('div', { class: 'page-head' },
          el('div', null, el('h1', null, mod.icon + ' ' + mod.title), el('p', { class: 'muted' }, mod.desc)),
          el('div', { class: 'head-actions' },
            el('button', { class: 'btn', onclick: function () {
              A.download(id + '.csv', A.toCSV(filtered(), mod.fields)); A.toast('Exported ' + filtered().length + ' rows', 'ok');
            } }, '⬇ Export CSV'),
            perm.w ? el('button', { class: 'btn primary', onclick: function () { openForm(mod, null, reload); } }, '＋ Add record') : el('span', { class: 'badge b2 ro-badge' }, '🔒 Read-only access'))),
        el('div', { class: 'cards' }, ins.cards.map(function (c) { return el('div', { class: 'stat' }, el('div', { class: 'stat-v' }, c.value), el('div', { class: 'stat-l' }, c.label)); })),
        alertBox,
        chartGrid,
        el('div', { class: 'toolbar' }, searchInput, filterEls, el('button', { class: 'btn', onclick: function () {
          st.q = ''; st.f = {}; st.page = 1; st.sk = 'id'; st.sd = 1; render(rows);
        } }, 'Clear'), infoBox),
        tableBox);
      A.Charts.mount(chartGrid, ins.charts);
      refresh();
    }
  };

  /* ---------------- Detail page ---------------- */
  A.pages.detail = function (view, id, rid) {
    var mod = A.modules[id];
    if (!mod) return A.notFound(view, 'Unknown module "' + id + '".');
    if (!A.Auth.can(id, 'r')) return A.pages.denied(view, 'Your role does not have access to ' + mod.title + '.');
    var perm = A.Auth.perm(id);
    var tk = A.token;
    view.replaceChildren(A.loading());
    A.Store.rows(id).then(function (rows) {
      if (tk !== A.token) return;
      var idx = -1;
      for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === String(rid)) { idx = i; break; }
      if (idx < 0) return A.notFound(view, 'Record "' + rid + '" was not found in ' + mod.title + ' (it may have been deleted).');
      var r = rows[idx];
      var prev = rows[idx - 1], next = rows[idx + 1];
      var dl = el('dl', { class: 'detail' });
      mod.fields.forEach(function (f) {
        dl.appendChild(el('dt', null, f.label));
        dl.appendChild(el('dd', null, A.formatValue(f, r[f.key])));
      });
      var related = [];
      mod.fields.forEach(function (f) {
        if (f.key === 'zone' || f.key === 'owner') {
          var same = rows.filter(function (x) { return x[f.key] === r[f.key] && x.id !== r.id; }).slice(0, 5);
          if (same.length) related.push(el('div', { class: 'panel' }, el('h4', null, 'Same ' + f.label.toLowerCase() + ': ' + r[f.key]),
            el('ul', null, same.map(function (x) { return el('li', null, el('a', { href: '#/m/' + id + '/' + encodeURIComponent(x.id) }, x[mod.titleField] || x.code)); }))));
        }
      });
      view.replaceChildren(
        el('div', { class: 'crumbs' }, el('a', { href: '#/dashboard' }, 'Dashboard'), ' / ', el('a', { href: '#/m/' + id }, mod.title), ' / ', r.code || r.id),
        el('div', { class: 'page-head' },
          el('div', null, el('h1', null, mod.icon + ' ' + (r[mod.titleField] || r.code)), el('p', { class: 'muted' }, 'Record ' + (idx + 1) + ' of ' + rows.length)),
          el('div', { class: 'head-actions' },
            perm.w ? el('button', { class: 'btn', onclick: function () { openForm(mod, r, function () { A.route(); }); } }, '✎ Edit') : el('span', { class: 'badge b2 ro-badge' }, '🔒 Read-only access'),
            perm.d ? el('button', { class: 'btn danger', onclick: function () {
              A.confirm('Delete record', 'Delete this record permanently?', function () {
                A.Store.remove(id, r.id); A.Auth.audit('record.delete', id + ' · ' + (r.code || r.id)); A.toast('Record deleted', 'ok'); location.hash = '#/m/' + id;
              }, 'Delete');
            } }, '🗑 Delete') : null)),
        el('div', { class: 'panel' }, dl),
        el('div', { class: 'two-col' }, related),
        el('div', { class: 'pager' },
          prev ? el('a', { class: 'btn', href: '#/m/' + id + '/' + encodeURIComponent(prev.id) }, '‹ Previous') : el('span', { class: 'btn disabled' }, '‹ Previous'),
          el('a', { class: 'btn', href: '#/m/' + id }, 'Back to list'),
          next ? el('a', { class: 'btn', href: '#/m/' + id + '/' + encodeURIComponent(next.id) }, 'Next ›') : el('span', { class: 'btn disabled' }, 'Next ›')));
    }).catch(function (e) { if (tk === A.token) A.errorBox(view, e); });
  };
})(window.Sec);
