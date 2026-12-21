/* SentinelOps core: data store. Seed data is lazy-loaded per module; user edits are kept as a small delta in localStorage. */
(function (A) {
  'use strict';
  window.SEED = window.SEED || {};
  var mem = {};
  var loading = {};

  function emptyDelta() { return { added: [], edited: {}, deleted: [] }; }

  var Store = {
    loadSeed: function (id) {
      if (window.SEED[id]) return Promise.resolve(window.SEED[id]);
      if (loading[id]) return loading[id];
      loading[id] = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'js/data/' + id + '.js';
        s.onload = function () { delete loading[id]; resolve(window.SEED[id] || []); };
        s.onerror = function () { delete loading[id]; reject(new Error('Could not load data file js/data/' + id + '.js')); };
        document.head.appendChild(s);
      });
      return loading[id];
    },

    delta: function (id) {
      try {
        var raw = localStorage.getItem('sec:' + id);
        if (raw) return JSON.parse(raw);
      } catch (e) { /* fall through to memory */ }
      return mem[id] || emptyDelta();
    },

    saveDelta: function (id, d) {
      try {
        localStorage.setItem('sec:' + id, JSON.stringify(d));
        delete mem[id];
      } catch (e) {
        mem[id] = d;
        if (A.toast) A.toast('Browser storage unavailable — changes kept for this session only', 'warn');
      }
    },

    rows: function (id) {
      return Store.loadSeed(id).then(function (seed) {
        var d = Store.delta(id);
        var del = {};
        d.deleted.forEach(function (x) { del[x] = true; });
        var out = [];
        for (var i = 0; i < seed.length; i++) {
          var r = seed[i];
          if (del[r.id]) continue;
          out.push(d.edited[r.id] || r);
        }
        return out.concat(d.added);
      });
    },

    get: function (id, rid) {
      return Store.rows(id).then(function (rows) {
        for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === String(rid)) return rows[i];
        return null;
      });
    },

    add: function (id, row) {
      var d = Store.delta(id);
      row.id = 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
      d.added.push(row);
      Store.saveDelta(id, d);
      return row;
    },

    update: function (id, row) {
      var d = Store.delta(id);
      var idx = -1;
      for (var i = 0; i < d.added.length; i++) if (String(d.added[i].id) === String(row.id)) idx = i;
      if (idx >= 0) d.added[idx] = row; else d.edited[row.id] = row;
      Store.saveDelta(id, d);
      return row;
    },

    remove: function (id, rid) {
      var d = Store.delta(id);
      var before = d.added.length;
      d.added = d.added.filter(function (r) { return String(r.id) !== String(rid); });
      if (d.added.length === before) {
        delete d.edited[rid];
        var n = Number(rid);
        d.deleted.push(isFinite(n) ? n : rid);
      }
      Store.saveDelta(id, d);
    },

    reset: function (id) {
      try { localStorage.removeItem('sec:' + id); } catch (e) { /* ignore */ }
      delete mem[id];
    },

    resetAll: function () {
      A.order.forEach(Store.reset);
    },

    changeCount: function (id) {
      var d = Store.delta(id);
      return d.added.length + Object.keys(d.edited).length + d.deleted.length;
    },

    totalChanges: function () {
      return A.order.reduce(function (s, id) { return s + Store.changeCount(id); }, 0);
    }
  };
  A.Store = Store;
})(window.Sec);
