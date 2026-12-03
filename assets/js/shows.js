/* Excalibur - Shows page: upcoming dates, YouTube archive, upvotes.
   Votes: Supabase anonymous sign-in (guarded by Cloudflare Turnstile).
   One removable upvote per visitor per performance. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://rspurtssihujmyisttme.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_sRtt_DKX9Oyp0Z6mLsRrGg_DKiOjxj_'; // publishable key, safe in the browser
  var TURNSTILE_SITEKEY = '0x4AAAAAAGNignEkLUa7cmzR';
  var DATA_URL = 'assets/data/shows.json';

  function $(id) { return document.getElementById(id); }
  var upEl = $('showsUpcoming'), gridEl = $('showsGrid'), statusEl = $('showsStatus');

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso) {
    var p = String(iso || '').split('-');
    if (p.length < 3) return '';
    return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0];
  }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function say(msg) {
    statusEl.textContent = msg || '';
    if (msg) { clearTimeout(say.t); say.t = setTimeout(function () { statusEl.textContent = ''; }, 6000); }
  }

  /* ---------- Upcoming ---------- */
  function renderUpcoming(list) {
    var today = todayIso();
    var items = (list || []).filter(function (s) { return !s.date || s.date >= today; })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    if (!items.length) {
      upEl.innerHTML = '<div class="shows-empty"><p>No dates are announced right now. New shows are posted here first, and you can follow along on <a href="https://www.instagram.com/excalibur_707/" target="_blank" rel="noopener">Instagram</a>. To book Excalibur for your event, visit the <a href="contact.html">contact page</a>.</p></div>';
      return;
    }
    upEl.innerHTML = '<ul class="show-dates">' + items.map(function (s) {
      var p = String(s.date).split('-');
      var link = s.link ? '<a class="show-link" href="' + esc(s.link) + '" target="_blank" rel="noopener">' + esc(s.linkLabel || 'Details') + '</a>' : '';
      return '<li class="show-date"><div class="show-when"><b>' + esc(MONTHS[+p[1] - 1]) + '</b><span>' + (+p[2]) + '</span></div>' +
        '<div class="show-info"><h3>' + esc(s.title) + '</h3><p>' + esc([s.venue, s.location, s.time].filter(Boolean).join(' · ')) + '</p>' +
        (s.note ? '<p class="show-note">' + esc(s.note) + '</p>' : '') + '</div>' + link + '</li>';
    }).join('') + '</ul>';
  }

  /* ---------- Archive ---------- */
  var perfs = [];
  var counts = {};   // id -> total
  var mine = {};     // id -> true

  function renderArchive() {
    gridEl.innerHTML = perfs.map(function (p) {
      var thumb = 'https://i.ytimg.com/vi/' + encodeURIComponent(p.youtube) + '/hqdefault.jpg';
      return '<div class="col-md-6 col-xl-4"><article class="perf-card" data-id="' + esc(p.id) + '">' +
        '<button type="button" class="perf-thumb" data-yt="' + esc(p.youtube) + '" aria-label="Play ' + esc(p.title) + '">' +
        '<img src="' + thumb + '" alt="" loading="lazy" decoding="async"><span class="perf-play"><i class="bi bi-play-fill" aria-hidden="true"></i></span></button>' +
        '<div class="perf-body"><p class="perf-meta">' + esc(fmtDate(p.date)) + (p.location ? ' · ' + esc(p.location) : '') + '</p>' +
        '<h3 class="perf-title">' + esc(p.title) + '</h3>' +
        (p.description ? '<p class="perf-desc">' + esc(p.description) + '</p>' : '') +
        '<div class="perf-actions"><button type="button" class="vote-btn" data-vote="' + esc(p.id) + '" aria-pressed="false">' +
        '<i class="bi bi-arrow-up-circle" aria-hidden="true"></i><span class="vote-label">Upvote</span><span class="vote-count">0</span></button>' +
        '<a class="perf-yt" href="https://www.youtube.com/watch?v=' + encodeURIComponent(p.youtube) + '" target="_blank" rel="noopener">YouTube</a></div>' +
        '</div></article></div>';
    }).join('');
    paintVotes();
  }

  function paintVotes() {
    var btns = gridEl.querySelectorAll('.vote-btn');
    Array.prototype.forEach.call(btns, function (b) {
      var id = b.getAttribute('data-vote');
      var on = !!mine[id];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.querySelector('.vote-count').textContent = counts[id] || 0;
      b.querySelector('.vote-label').textContent = on ? 'Upvoted' : 'Upvote';
      b.querySelector('i').className = 'bi ' + (on ? 'bi-arrow-up-circle-fill' : 'bi-arrow-up-circle');
    });
  }

  gridEl.addEventListener('click', function (e) {
    var t = e.target.closest('.perf-thumb');
    if (t) {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(t.getAttribute('data-yt')) + '?autoplay=1&rel=0';
      f.title = t.getAttribute('aria-label').replace('Play ', '');
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.setAttribute('allowfullscreen', '');
      var w = document.createElement('div'); w.className = 'perf-embed'; w.appendChild(f);
      t.replaceWith(w);
      return;
    }
    var v = e.target.closest('.vote-btn');
    if (v) toggleVote(v.getAttribute('data-vote'), v);
  });

  /* ---------- Supabase ---------- */
  var memStore = {};
  var safeStorage = {
    getItem: function (k) { try { return localStorage.getItem(k); } catch (e) { return memStore[k] || null; } },
    setItem: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { memStore[k] = v; } },
    removeItem: function (k) { try { localStorage.removeItem(k); } catch (e) { delete memStore[k]; } }
  };
  var sb = null;
  if (window.supabase && window.supabase.createClient) {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { storage: safeStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
  }

  function loadCounts() {
    if (!sb) return Promise.resolve();
    return sb.rpc('vote_counts').then(function (r) {
      if (r.error) throw r.error;
      counts = {};
      (r.data || []).forEach(function (row) { counts[row.performance_id] = Number(row.total); });
      paintVotes();
    }).catch(function () { /* totals stay at 0 if the service is unreachable */ });
  }

  function loadMine() {
    if (!sb) return Promise.resolve();
    return sb.auth.getSession().then(function (r) {
      if (!r.data || !r.data.session) return;
      return sb.from('votes').select('performance_id').then(function (q) {
        if (q.error) return;
        mine = {};
        (q.data || []).forEach(function (row) { mine[row.performance_id] = true; });
        paintVotes();
      });
    }).catch(function () {});
  }

  /* Turnstile: invisible unless Cloudflare needs more proof */
  var tsWidget = null, tsPending = null;
  function getToken() {
    return new Promise(function (resolve, reject) {
      if (!window.turnstile) { reject(new Error('Verification is unavailable.')); return; }
      var box = $('tsBox');
      var done = function (fn, val) { clearTimeout(timer); box.classList.remove('is-open'); tsPending = null; fn(val); };
      var timer = setTimeout(function () { done(reject, new Error('Verification timed out.')); }, 45000);
      tsPending = { ok: function (t) { done(resolve, t); }, err: function () { done(reject, new Error('Verification failed.')); } };
      if (tsWidget === null) {
        tsWidget = window.turnstile.render('#tsWidget', {
          sitekey: TURNSTILE_SITEKEY,
          execution: 'execute',
          appearance: 'interaction-only',
          theme: 'dark',
          callback: function (t) { if (tsPending) tsPending.ok(t); },
          'error-callback': function () { if (tsPending) tsPending.err(); },
          'before-interactive-callback': function () { box.classList.add('is-open'); },
          'after-interactive-callback': function () { box.classList.remove('is-open'); }
        });
      } else {
        window.turnstile.reset(tsWidget);
      }
      window.turnstile.execute(tsWidget);
    });
  }

  var signing = null;
  function ensureSession() {
    return sb.auth.getSession().then(function (r) {
      if (r.data && r.data.session) return r.data.session;
      if (signing) return signing;
      signing = getToken().then(function (token) {
        return sb.auth.signInAnonymously({ options: { captchaToken: token } });
      }).then(function (r2) {
        if (r2.error) throw r2.error;
        return loadMine().then(function () { return r2.data.session; });
      });
      signing.then(function () { signing = null; }, function () { signing = null; });
      return signing;
    });
  }

  var busy = {};
  function toggleVote(id, btn) {
    if (!sb) { say('Voting is unavailable right now.'); return; }
    if (busy[id]) return;
    busy[id] = true; btn.disabled = true;
    ensureSession().then(function () {
      var had = !!mine[id];
      var req = had
        ? sb.from('votes').delete().eq('performance_id', id)
        : sb.from('votes').insert({ performance_id: id });
      return req.then(function (r) {
        if (r.error && r.error.code !== '23505') throw r.error;
        mine[id] = !had;
        counts[id] = Math.max(0, (counts[id] || 0) + (had ? -1 : (r.error ? 0 : 1)));
        paintVotes();
        return loadCounts();
      });
    }).catch(function () {
      say('Your vote could not be saved. Please try again in a moment.');
    }).then(function () { busy[id] = false; btn.disabled = false; });
  }

  /* ---------- Boot ---------- */
  fetch(DATA_URL, { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
    renderUpcoming(d.upcoming);
    perfs = (d.performances || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    renderArchive();
    loadCounts();
    loadMine();
  }).catch(function () {
    upEl.innerHTML = '';
    gridEl.innerHTML = '<div class="col-12"><p class="shows-empty">The show list could not be loaded. Please check back soon.</p></div>';
  });
})();
