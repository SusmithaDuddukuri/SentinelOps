/* SentinelOps core: tiny dependency-free canvas charts (bar, line, doughnut) */
(function (A) {
  'use strict';
  var PALETTE = ['#2f9e44', '#1c7ed6', '#f08c00', '#d6336c', '#7048e8', '#0c8599', '#e8590c', '#5c940d', '#c2255c', '#364fc7'];

  function css(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  }

  function setup(canvas, h) {
    var w = canvas.parentNode.clientWidth || 320;
    var dpr = window.devicePixelRatio || 1;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    var f = v / p;
    var n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return n * p;
  }

  function short(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  function empty(s, text) {
    s.ctx.fillStyle = css('--muted', '#888');
    s.ctx.font = '13px system-ui, sans-serif';
    s.ctx.textAlign = 'center';
    s.ctx.fillText(text || 'No data', s.w / 2, s.h / 2);
  }

  var Charts = {
    bar: function (canvas, labels, values, opts) {
      opts = opts || {};
      var s = setup(canvas, opts.height || 240), ctx = s.ctx;
      if (!labels.length) return empty(s);
      var pad = { l: 44, r: 10, t: 12, b: 46 };
      var max = niceMax(Math.max.apply(null, values));
      var cw = s.w - pad.l - pad.r, ch = s.h - pad.t - pad.b;
      ctx.font = '11px system-ui, sans-serif';
      ctx.strokeStyle = css('--border', '#ddd');
      ctx.fillStyle = css('--muted', '#888');
      ctx.textAlign = 'right';
      for (var i = 0; i <= 4; i++) {
        var y = pad.t + ch - (ch * i) / 4;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(s.w - pad.r, y); ctx.stroke();
        ctx.fillText(A.fmt(Math.round((max * i) / 4 * 100) / 100), pad.l - 6, y + 4);
      }
      var bw = cw / labels.length;
      labels.forEach(function (lab, k) {
        var bh = (values[k] / max) * ch;
        ctx.fillStyle = opts.color || PALETTE[k % PALETTE.length];
        var x = pad.l + k * bw + bw * 0.15;
        ctx.fillRect(x, pad.t + ch - bh, bw * 0.7, bh);
        ctx.save();
        ctx.translate(pad.l + k * bw + bw / 2, pad.t + ch + 8);
        ctx.rotate(labels.length > 6 ? -0.5 : 0);
        ctx.fillStyle = css('--muted', '#888');
        ctx.textAlign = labels.length > 6 ? 'right' : 'center';
        ctx.fillText(short(lab, labels.length > 6 ? 12 : 16), 0, 8);
        ctx.restore();
      });
    },

    line: function (canvas, labels, values, opts) {
      opts = opts || {};
      var s = setup(canvas, opts.height || 240), ctx = s.ctx;
      if (!labels.length) return empty(s);
      var pad = { l: 44, r: 12, t: 12, b: 40 };
      var max = niceMax(Math.max.apply(null, values));
      var cw = s.w - pad.l - pad.r, ch = s.h - pad.t - pad.b;
      ctx.font = '11px system-ui, sans-serif';
      ctx.strokeStyle = css('--border', '#ddd');
      ctx.fillStyle = css('--muted', '#888');
      ctx.textAlign = 'right';
      for (var i = 0; i <= 4; i++) {
        var y = pad.t + ch - (ch * i) / 4;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(s.w - pad.r, y); ctx.stroke();
        ctx.fillText(A.fmt(Math.round((max * i) / 4 * 100) / 100), pad.l - 6, y + 4);
      }
      var step = labels.length > 1 ? cw / (labels.length - 1) : 0;
      var pts = values.map(function (v, k) { return [pad.l + (labels.length > 1 ? k * step : cw / 2), pad.t + ch - (v / max) * ch]; });
      ctx.beginPath();
      pts.forEach(function (p, k) { if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.strokeStyle = opts.color || PALETTE[0];
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.lineTo(pts[pts.length - 1][0], pad.t + ch);
      ctx.lineTo(pts[0][0], pad.t + ch);
      ctx.closePath();
      ctx.globalAlpha = 0.12; ctx.fillStyle = opts.color || PALETTE[0]; ctx.fill(); ctx.globalAlpha = 1;
      pts.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, 6.2832); ctx.fillStyle = opts.color || PALETTE[0]; ctx.fill(); });
      ctx.fillStyle = css('--muted', '#888');
      ctx.textAlign = 'center';
      var every = Math.ceil(labels.length / 8);
      labels.forEach(function (lab, k) { if (k % every === 0) ctx.fillText(lab, pts[k][0], s.h - 14); });
    },

    doughnut: function (canvas, labels, values, opts) {
      opts = opts || {};
      var s = setup(canvas, opts.height || 240), ctx = s.ctx;
      var total = values.reduce(function (a, b) { return a + b; }, 0);
      if (!total) return empty(s);
      var cx = Math.min(s.w * 0.32, 110) + 10, cy = s.h / 2, R = Math.min(cx - 6, s.h / 2 - 8), r = R * 0.58;
      var ang = -Math.PI / 2;
      values.forEach(function (v, k) {
        var a2 = ang + (v / total) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(cx, cy, R, ang, a2); ctx.arc(cx, cy, r, a2, ang, true); ctx.closePath();
        ctx.fillStyle = PALETTE[k % PALETTE.length]; ctx.fill();
        ang = a2;
      });
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      var ly = Math.max(14, cy - (labels.length * 18) / 2);
      labels.forEach(function (lab, k) {
        var x = cx + R + 22;
        ctx.fillStyle = PALETTE[k % PALETTE.length];
        ctx.fillRect(x, ly + k * 18 - 9, 10, 10);
        ctx.fillStyle = css('--text', '#222');
        ctx.fillText(short(lab, 16) + ' · ' + Math.round((values[k] / total) * 100) + '%', x + 16, ly + k * 18);
      });
    },

    draw: function (canvas, spec) {
      var fn = Charts[spec.type] || Charts.bar;
      fn(canvas, spec.labels, spec.values, spec);
    },

    card: function (spec) {
      var canvas = A.el('canvas');
      var box = A.el('div', { class: 'chart-card' }, A.el('h4', null, spec.title), A.el('div', { class: 'chart-wrap' }, canvas));
      box._redraw = function () { Charts.draw(canvas, spec); };
      return box;
    },

    mount: function (container, specs) {
      var cards = specs.map(Charts.card);
      cards.forEach(function (c) { container.appendChild(c); });
      requestAnimationFrame(function () { cards.forEach(function (c) { c._redraw(); }); });
      var onResize = A.debounce(function () {
        if (!document.body.contains(container)) { window.removeEventListener('resize', onResize); return; }
        cards.forEach(function (c) { c._redraw(); });
      }, 150);
      window.addEventListener('resize', onResize);
    }
  };
  A.Charts = Charts;
})(window.Sec);
