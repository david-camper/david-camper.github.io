/* Beyond The Stars Radio player
   Reads assets/data/radio-playlist.json, plays tracks in order, loops forever.
   Uses the browser's built-in audio, so no extra libraries are needed. */
(function () {
  'use strict';

  var DATA_URL = 'assets/data/radio-playlist.json';
  var $ = function (id) { return document.getElementById(id); };

  var el = {
    cover: $('radioCover'), title: $('radioTitle'), artist: $('radioArtist'),
    lyrics: $('radioLyrics'), prod: $('radioProd'), status: $('radioStatus'),
    play: $('radioPlay'), playLabel: $('radioPlayLabel'), playIcon: $('radioPlayIcon'),
    prev: $('radioPrev'), next: $('radioNext'), shuffle: $('radioShuffle'),
    seek: $('radioSeek'), cur: $('radioCur'), dur: $('radioDur'),
    mute: $('radioMute'), vol: $('radioVol'), queue: $('radioQueue'), count: $('radioCount'),
    panel: $('radioPanel')
  };
  if (!el.play) return;

  var base = '', tracks = [], order = [], pos = 0;
  var audio = new Audio();
  audio.preload = 'auto';
  var started = false, shuffleOn = false, seeking = false, errorStreak = 0;
  var nextAudio = null, nextPreloadedFor = -1;

  function url(file) { return base + encodeURIComponent(file); }
  function fmt(s) {
    if (!isFinite(s)) return '0:00';
    var m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function fullTitle(t) { return t.title + (t.featuring ? ' (ft. ' + t.featuring + ')' : ''); }
  function current() { return tracks[order[pos]]; }

  /* ---------- queue list ---------- */
  function buildQueue() {
    el.queue.innerHTML = '';
    order.forEach(function (idx, p) {
      var t = tracks[idx];
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.pos = p;
      b.innerHTML = '<span class="q-num"></span><span class="q-eq" aria-hidden="true"><i></i><i></i><i></i></span>' +
                    '<span class="q-title"></span>';
      b.querySelector('.q-num').textContent = p + 1;
      b.querySelector('.q-title').textContent = fullTitle(t);
      b.addEventListener('click', function () { started = true; load(p, true); });
      li.appendChild(b);
      el.queue.appendChild(li);
    });
    el.count.textContent = order.length + ' tracks';
  }

  function markActive() {
    var items = el.queue.querySelectorAll('button');
    items.forEach(function (b) {
      var on = Number(b.dataset.pos) === pos;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    var active = el.queue.querySelector('.is-active');
    if (active) {   // keep the playing row in view inside the list, without moving the page
      var box = el.queue, top = active.offsetTop - box.offsetTop;
      if (top < box.scrollTop || top + active.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTop = top - box.clientHeight / 2 + active.offsetHeight / 2;
      }
    }
  }

  /* ---------- loading and playing ---------- */
  function showTrack(t) {
    el.title.textContent = fullTitle(t);
    el.artist.textContent = t.artist || 'Excalibur';
    el.lyrics.textContent = t.lyrics || '';
    el.prod.textContent = t.production || '';
    el.cover.classList.add('is-loading');
    el.cover.onload = function () { el.cover.classList.remove('is-loading'); };
    el.cover.src = url(t.cover);
    el.cover.alt = 'Cover art for ' + t.title;
    document.title = (started ? fullTitle(t) + ' | ' : '') + 'Music | Excalibur';
    setMediaSession(t);
  }

  function load(p, autoplay) {
    pos = (p + order.length) % order.length;
    var t = current();
    showTrack(t);
    markActive();
    el.seek.value = 0; el.cur.textContent = '0:00'; el.dur.textContent = '0:00';
    audio.src = url(t.audio);
    el.status.textContent = '';
    if (autoplay) {
      var pr = audio.play();
      if (pr && pr.catch) pr.catch(function () { setPlaying(false); });
    }
  }

  function setPlaying(on) {
    el.panel.classList.toggle('is-playing', on);
    el.playIcon.className = 'bi ' + (on ? 'bi-pause-fill' : 'bi-play-fill');
    el.playLabel.textContent = on ? 'Pause' : (started ? 'Play' : 'Tune In');
    el.play.setAttribute('aria-label', on ? 'Pause' : (started ? 'Play' : 'Tune in'));
    el.queue.classList.toggle('is-paused', !on);
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
  }

  function toggle() {
    if (audio.paused) {
      started = true;
      var pr = audio.play();
      if (pr && pr.catch) pr.catch(function () { setPlaying(false); });
    } else { audio.pause(); }
  }

  function goNext() { load(pos + 1, true); }
  function goPrev() {
    if (audio.currentTime > 3) { audio.currentTime = 0; } else { load(pos - 1, true); }
  }

  /* Start fetching the next song a little before this one ends, so there is no gap */
  function preloadNext() {
    var np = (pos + 1) % order.length;
    if (nextPreloadedFor === np) return;
    nextPreloadedFor = np;
    nextAudio = new Audio();
    nextAudio.preload = 'auto';
    nextAudio.src = url(tracks[order[np]].audio);
  }

  /* ---------- shuffle ---------- */
  function setOrder(shuffle) {
    var cur = order.length ? order[pos] : 0;
    order = tracks.map(function (_, i) { return i; });
    if (shuffle) {
      for (var i = order.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1)), x = order[i]; order[i] = order[j]; order[j] = x;
      }
      order.splice(order.indexOf(cur), 1); order.unshift(cur);   // keep the current song first
      pos = 0;
    } else { pos = order.indexOf(cur); }
    nextPreloadedFor = -1;
  }

  /* ---------- lock screen / headphone controls ---------- */
  function setMediaSession(t) {
    if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: fullTitle(t), artist: t.artist || 'Excalibur', album: 'Beyond The Stars Radio',
      artwork: [{ src: url(t.cover) }]
    });
  }
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', toggle);
      navigator.mediaSession.setActionHandler('pause', toggle);
      navigator.mediaSession.setActionHandler('previoustrack', goPrev);
      navigator.mediaSession.setActionHandler('nexttrack', goNext);
    } catch (e) {}
  }

  /* ---------- audio events ---------- */
  audio.addEventListener('play', function () { setPlaying(true); });
  audio.addEventListener('pause', function () { setPlaying(false); });
  audio.addEventListener('playing', function () { errorStreak = 0; el.status.textContent = ''; });
  audio.addEventListener('waiting', function () { el.status.textContent = 'Buffering...'; });
  audio.addEventListener('canplay', function () { if (!audio.paused) el.status.textContent = ''; });
  audio.addEventListener('loadedmetadata', function () {
    el.dur.textContent = fmt(audio.duration);
    el.seek.max = Math.floor(audio.duration) || 100;
  });
  audio.addEventListener('timeupdate', function () {
    if (!seeking) { el.seek.value = audio.currentTime; el.cur.textContent = fmt(audio.currentTime); }
    el.seek.style.setProperty('--pct', (audio.duration ? (audio.currentTime / audio.duration) * 100 : 0) + '%');
    if (audio.duration && audio.duration - audio.currentTime < 25) preloadNext();
  });
  audio.addEventListener('ended', goNext);   // after the last track it wraps to the first
  audio.addEventListener('error', function () {
    errorStreak++;
    if (errorStreak > 3) { el.status.textContent = 'Having trouble loading music. Please try again in a moment.'; setPlaying(false); return; }
    el.status.textContent = 'Skipping a track that would not load...';
    setTimeout(goNext, 600);
  });

  /* ---------- controls ---------- */
  el.play.addEventListener('click', toggle);
  el.next.addEventListener('click', function () { started = true; goNext(); });
  el.prev.addEventListener('click', function () { started = true; goPrev(); });
  el.shuffle.addEventListener('click', function () {
    shuffleOn = !shuffleOn;
    el.shuffle.classList.toggle('is-on', shuffleOn);
    el.shuffle.setAttribute('aria-pressed', shuffleOn);
    setOrder(shuffleOn); buildQueue(); markActive();
  });
  el.seek.addEventListener('input', function () { seeking = true; el.cur.textContent = fmt(Number(el.seek.value)); });
  el.seek.addEventListener('change', function () { audio.currentTime = Number(el.seek.value); seeking = false; });

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  var savedVol = parseFloat(store('btsRadioVolume'));
  audio.volume = isFinite(savedVol) ? savedVol : 0.8;
  el.vol.value = audio.volume;
  el.vol.addEventListener('input', function () {
    audio.volume = Number(el.vol.value); audio.muted = false;
    store('btsRadioVolume', audio.volume);
    syncMute();
  });
  function syncMute() {
    var off = audio.muted || audio.volume === 0;
    el.mute.querySelector('i').className = 'bi ' + (off ? 'bi-volume-mute-fill' : 'bi-volume-up-fill');
  }
  el.mute.addEventListener('click', function () { audio.muted = !audio.muted; syncMute(); });
  syncMute();

  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.code === 'Space' && tag !== 'button' && tag !== 'a') { e.preventDefault(); toggle(); }
  });

  /* ---------- start ---------- */
  fetch(DATA_URL, { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (data) {
      base = data.mediaBase.replace(/\/?$/, '/');
      tracks = data.tracks.filter(function (t) { return t.active !== false; });
      if (!tracks.length) throw new Error();
      setOrder(false); buildQueue();
      load(0, false);       // show the first song, but wait for the visitor to press Tune In
      setPlaying(false);
      el.panel.classList.remove('is-empty');
    })
    .catch(function () {
      el.title.textContent = 'The station is offline right now';
      el.status.textContent = 'Please check back soon.';
    });
})();
