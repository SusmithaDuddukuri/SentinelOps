/* SentinelOps core: utilities, module registry, stats helpers */
(function () {
  'use strict';
  var A = (window.Sec = window.Sec || {});
  A.modules = {};
  A.order = [];
  A.groups = {};
  A.pages = {};
  A.listState = {};
  A.token = 0;

  A.register = function (cfg) {
    A.modules[cfg.id] = cfg;
    A.order.push(cfg.id);
    (A.groups[cfg.group] = A.groups[cfg.group] || []).push(cfg.id);
  };

  A.$ = function (sel, root) { return (root || document).querySelector(sel); };

  A.el = function (tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === false || v === null || v === undefined) return;
        if (k === 'class') e.className = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (v === true) e.setAttribute(k, '');
        else e.setAttribute(k, v);
      });
    }
    var kids = Array.prototype.slice.call(arguments, 2);
    (function add(list) {
      list.forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        if (Array.isArray(c)) return add(c);
        e.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
      });
    })(kids);
    return e;
  };

  A.fmt = function (n) {
    if (typeof n !== 'number' || !isFinite(n)) return n === undefined || n === null ? '—' : String(n);
    return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  };

  A.debounce = function (fn, ms) {
    var t;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  };

  A.stats = function (rows, key) {
    var v = rows.map(function (r) { return Number(r[key]); }).filter(function (x) { return isFinite(x); }).sort(function (a, b) { return a - b; });
    if (!v.length) return { n: 0, sum: 0, avg: 0, min: 0, max: 0, median: 0, sd: 0 };
    var sum = v.reduce(function (a, b) { return a + b; }, 0);
    var avg = sum / v.length;
    var mid = Math.floor(v.length / 2);
    var varr = v.reduce(function (a, b) { return a + (b - avg) * (b - avg); }, 0) / v.length;
    return { n: v.length, sum: sum, avg: avg, min: v[0], max: v[v.length - 1], median: v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2, sd: Math.sqrt(varr) };
  };

  A.countBy = function (rows, key) {
    var m = {};
    rows.forEach(function (r) {
      var k = r[key] === undefined || r[key] === '' || r[key] === null ? '—' : String(r[key]);
      m[k] = (m[k] || 0) + 1;
    });
    return m;
  };

  A.top = function (map, n) {
    var pairs = Object.keys(map).map(function (k) { return [k, map[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n || 8);
    return { labels: pairs.map(function (p) { return p[0]; }), values: pairs.map(function (p) { return p[1]; }) };
  };

  A.monthly = function (rows, key, months) {
    var m = {};
    rows.forEach(function (r) {
      var d = String(r[key] || '').slice(0, 7);
      if (d.length === 7) m[d] = (m[d] || 0) + 1;
    });
    var keys = Object.keys(m).sort().slice(-(months || 18));
    return { labels: keys, values: keys.map(function (k) { return m[k]; }) };
  };

  A.groupAgg = function (rows, gkey, mkey, how) {
    var g = {};
    rows.forEach(function (r) {
      var k = r[gkey] === undefined || r[gkey] === '' ? '—' : String(r[gkey]);
      var o = g[k] = g[k] || { n: 0, sum: 0 };
      o.n++;
      if (mkey) o.sum += Number(r[mkey]) || 0;
    });
    var out = {};
    Object.keys(g).forEach(function (k) {
      out[k] = how === 'sum' ? g[k].sum : how === 'avg' ? g[k].sum / g[k].n : g[k].n;
    });
    return out;
  };

  A.toCSV = function (rows, fields) {
    var cols = [{ key: 'id', label: 'ID' }].concat(fields);
    var q = function (v) {
      v = v === undefined || v === null ? '' : String(v);
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var lines = [cols.map(function (c) { return q(c.label); }).join(',')];
    rows.forEach(function (r) { lines.push(cols.map(function (c) { return q(r[c.key]); }).join(',')); });
    return lines.join('\n');
  };

  A.download = function (name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  };

  A.cmp = function (a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'boolean' && typeof b === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0);
    var na = typeof a === 'number', nb = typeof b === 'number';
    if (na && !nb) return -1;
    if (!na && nb) return 1;
    return String(a === undefined ? '' : a).localeCompare(String(b === undefined ? '' : b));
  };

  A.hash = function (s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  };

  A.pref = {
    get: function (k, d) { try { var v = localStorage.getItem('sec-pref:' + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('sec-pref:' + k, v); } catch (e) { /* ignore */ } }
  };
})();
