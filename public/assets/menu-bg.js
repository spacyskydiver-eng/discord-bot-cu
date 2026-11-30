/* The Great War menu background: the in-game title screen's looping bunker video behind the page, and
   its bunker ambience behind a mute button. Paths come from server/site-media.config.js (window.CUE_MEDIA).
   - The poster (first frame) shows at once; the video loads after the page has rendered and fades in.
     Phones, Save-Data, 2g/3g connections and reduced motion keep the poster instead.
   - Sound is off until the visitor turns it on. The choice is remembered; on a later visit it resumes
     on their first click or key press, because browsers only allow sound after one.
   - The ambience loops without a gap: two players take turns, crossfading over the seam on the audio
     clock, so neither encoder padding nor timer jitter can open a silence.
   - Video and sound pause while the tab is hidden. */
(() => {
  'use strict';
  const M = window.CUE_MEDIA;
  const root = document.getElementById('cue-menubg');
  if (!M || !root) return;

  const KEY = 'cue:menuSound';
  const remember = v => { try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) { /* storage blocked */ } };
  const remembered = () => { try { return localStorage.getItem(KEY) === 'on'; } catch (e) { return false; } };
  const mq = q => window.matchMedia && window.matchMedia(q).matches;
  const reducedMotion = () => mq('(prefers-reduced-motion: reduce)');

  /* ---------------------------------------------------------------- the video */
  function videoAllowed() {
    if (window.CUE_FAST || reducedMotion()) return false;
    if (mq('(max-width: 900px)') || mq('(pointer: coarse)')) return false;
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (c && (c.saveData || /^(slow-2g|2g|3g)$/.test(c.effectiveType || ''))) return false;
    return true;
  }
  let video = null;
  function loadVideo() {
    if (video || !videoAllowed()) return;
    video = document.createElement('video');
    video.className = 'mbg-video';
    Object.assign(video, { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto' });
    video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true');
    video.poster = M.menuPoster + '.jpg';
    video.innerHTML = `<source src="${M.menuVideo}.webm" type='video/webm; codecs="vp9"'><source src="${M.menuVideo}.mp4" type="video/mp4">`;
    video.addEventListener('playing', () => root.classList.add('is-playing'), { once: true });
    root.querySelector('.mbg-poster').after(video);
    if (!document.hidden) video.play().catch(() => {});
  }
  // after the page has rendered and gone quiet, so it never competes with the page itself
  const later = () => (window.requestIdleCallback ? requestIdleCallback(loadVideo, { timeout: 4000 }) : setTimeout(loadVideo, 1500));
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });

  /* ---------------------------------------------------------------- the ambience */
  const XF = 1.5;                     // crossfade at the seam, seconds
  // MP3 first: every browser reports its length exactly, which the seamless handover depends on.
  // (Safari misreports this Ogg file's length by several seconds.) Ogg only if MP3 can't play.
  const audioSrc = (() => {
    const t = document.createElement('audio');
    return M.menuAudio + (t.canPlayType('audio/mpeg') ? '.mp3' : '.ogg');
  })();
  let ctx = null, master = null, players = [], cur = 0, timer = null, wanted = false, playing = false, xfading = false;

  function setup() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    players = [0, 1].map(() => {
      const el = new Audio(); el.src = audioSrc; el.preload = 'auto'; el.crossOrigin = 'anonymous';
      const g = ctx.createGain(); g.gain.value = 0;
      ctx.createMediaElementSource(el).connect(g); g.connect(master);
      const p = { el, g };
      // safety net: if a player ever reaches its end before the handover, the other takes over at once
      el.addEventListener('ended', () => {
        if (!playing || players[cur] !== p || xfading) return;
        const b = players[1 - cur];
        b.g.gain.cancelScheduledValues(ctx.currentTime); b.g.gain.setValueAtTime(1, ctx.currentTime);
        b.el.currentTime = 0; b.el.play().catch(() => {});
        cur = 1 - cur;
      });
      return p;
    });
    return true;
  }
  function ramp(param, to, secs) {
    const t = ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(to, t + secs);
  }
  // hand over to the other player just before the end, crossfading on the audio clock
  function watch() {
    clearInterval(timer);
    timer = setInterval(() => {
      const a = players[cur], b = players[1 - cur];
      if (!playing || xfading || !a.el.duration || !isFinite(a.el.duration)) return;
      const left = a.el.duration - a.el.currentTime;
      // rewind the waiting player well before the seam: a seek right at the handover can stall playback
      if (left < XF + 8 && b.el.paused && b.el.currentTime !== 0 && !b.el.seeking) b.el.currentTime = 0;
      if (left > XF + 0.25) return;
      xfading = true;
      if (b.el.currentTime !== 0) b.el.currentTime = 0;
      b.el.play().then(() => {
        ramp(a.g.gain, 0, XF); ramp(b.g.gain, 1, XF);
        cur = 1 - cur;
        setTimeout(() => { a.el.pause(); xfading = false; }, XF * 1000 + 300);
      }).catch(() => { xfading = false; });
    }, 100);
  }
  async function soundOn() {
    if (!setup()) return;
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const a = players[cur];
    a.g.gain.cancelScheduledValues(ctx.currentTime); a.g.gain.setValueAtTime(1, ctx.currentTime);
    try { await a.el.play(); } catch (e) { return; }
    playing = true;
    ramp(master.gain, M.audioVolume, M.audioFadeSeconds);
    watch();
  }
  function soundOff(secs) {
    if (!ctx || !playing) return;
    playing = false;
    ramp(master.gain, 0, secs);
    clearInterval(timer);
    setTimeout(() => { if (!playing) players.forEach(p => p.el.pause()); }, secs * 1000 + 100);
  }

  /* ---------------------------------------------------------------- fast mode's button */
  const fastBtn = document.getElementById('cue-fast');
  if (fastBtn) {
    const on = !!window.CUE_FAST;
    fastBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>';
    fastBtn.setAttribute('aria-pressed', String(on));
    fastBtn.setAttribute('aria-label', on ? 'Fast mode is on: turn it off' : 'Turn on fast mode');
    fastBtn.title = on ? (window.CUE_FAST_AUTO ? 'Fast mode is on (this computer looks low-end). Click to turn it off.' : 'Fast mode is on. Click to turn it off.')
      : 'Fast mode: smoother on low-end computers and laptops (no background video, blurs or animations).';
    fastBtn.classList.toggle('is-on', on);
    fastBtn.hidden = false;
    fastBtn.addEventListener('click', e => {
      e.stopPropagation();
      try { localStorage.setItem('cue:fast', on ? 'off' : 'on'); } catch (err) { /* storage blocked */ }
      location.reload();
    });
  }

  /* ---------------------------------------------------------------- the button */
  const btn = document.getElementById('cue-sound');
  const ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>';
  function paint() {
    if (!btn) return;
    btn.innerHTML = wanted ? ICON_ON : ICON_OFF;
    btn.setAttribute('aria-pressed', String(wanted));
    btn.setAttribute('aria-label', wanted ? 'Turn the bunker sound off' : 'Turn the bunker sound on');
    btn.title = wanted ? 'Sound on' : 'Sound off';
    btn.classList.toggle('is-on', wanted);
  }
  if (btn) {
    btn.hidden = false;
    btn.addEventListener('click', e => {
      e.stopPropagation();
      wanted = !wanted;
      remember(wanted);
      paint();
      if (wanted) soundOn(); else soundOff(M.audioFadeSeconds);
    });
    paint();
  }
  // they had it on last time: resume on their first click or key press anywhere
  if (remembered()) {
    wanted = true; paint();
    const first = e => {
      if (btn && e.target && btn.contains(e.target)) return;   // the button handles itself
      removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true);
      if (wanted && !playing && !document.hidden) soundOn();
    };
    addEventListener('pointerdown', first, true);
    addEventListener('keydown', first, true);
  }

  /* ---------------------------------------------------------------- night shafts and falling dust */
  // Cold moonlight through gaps in the dugout's roof boards, motes drifting in it; at every shell hit in the ambience
  // the dust shakes down from the boards and the shafts thicken for a moment. Only where the video plays.
  const BOOMS = Array.isArray(M.menuBooms) ? M.menuBooms : [];
  const LOOPLEN = M.menuBoomLoop || 320;
  let fx = null;
  function startFx() {
    if (fx || !videoAllowed()) return;
    const cv = document.createElement('canvas');
    cv.className = 'mbg-fx';
    root.querySelector('.mbg-shade').before(cv);
    const g = cv.getContext('2d');
    let W = 0, H = 0;
    const size = () => { const s = Math.min(window.devicePixelRatio || 1, 1.5); W = cv.width = Math.round(innerWidth * s); H = cv.height = Math.round(innerHeight * s); };
    size(); addEventListener('resize', size);
    // the shafts: where they come in along the top (fraction of width), their width, lean and strength
    const SHAFTS = [{ x: .13, w: .035, lean: .16, a: .55, ph: 0 }, { x: .2, w: .018, lean: .17, a: .4, ph: 2.1 },
                    { x: .7, w: .05, lean: .13, a: .45, ph: 4.2 }, { x: .86, w: .025, lean: .12, a: .5, ph: 1.3 }];
    const rnd = (a, b) => a + Math.random() * (b - a);
    // particles drawn the way the game draws its own: square pixel sprites (eight sizes, a soft blob of 1 to 8 texels,
    // lighter in the middle, a few texels missing at the edge), scaled up whole with no smoothing
    function sprites(rgb, seed) {
      let r = seed;
      const ran = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      return [1, 2, 3, 4, 5, 6, 7, 8].map(n => {
        const c = document.createElement('canvas'); c.width = c.height = n;
        const x = c.getContext('2d'), im = x.createImageData(n, n), m = (n - 1) / 2;
        for (let yy = 0; yy < n; yy++) for (let xx = 0; xx < n; xx++) {
          const d = n < 3 ? 0 : Math.hypot(xx - m, yy - m) / (n / 2);
          if (d > 1.02 || (d > .86 && ran() < .25)) continue;              // the ragged round edge
          const l = 1.08 - d * .42 - ran() * .14, i = (yy * n + xx) * 4;
          im.data[i] = Math.min(255, rgb[0] * l); im.data[i + 1] = Math.min(255, rgb[1] * l); im.data[i + 2] = Math.min(255, rgb[2] * l);
          im.data[i + 3] = 255;
        }
        x.putImageData(im, 0, 0);
        return c;
      });
    }
    const DUST = sprites([196, 186, 168], 7), GRIT = sprites([92, 82, 70], 11), MOTE = sprites([200, 212, 236], 3);
    let P = 4;                                      // one texel on screen, from the window's height (about 4 px at 1080)
    const texel = () => { P = Math.max(2, Math.round(H / 220)); };
    texel(); addEventListener('resize', texel);
    const motes = Array.from({ length: 70 }, () => ({ s: Math.floor(Math.random() * SHAFTS.length), u: Math.random(), v: Math.random(),
      du: rnd(-.002, .002), dv: rnd(.0004, .0014), n: Math.random() < .7 ? 1 : 2, tw: rnd(0, 6) }));
    let fall = [];                      // dust and grit shaken down
    let stir = 0;                       // how thick the shafts are with dust after a hit, 0..1
    function boom(k) {
      stir = Math.min(1, stir + .5 + k * .5);
      const seams = 2 + Math.floor(k * 4);
      for (let i = 0; i < seams; i++) {
        const sx = Math.random(), n = Math.round(14 + k * 40);
        for (let j = 0; j < n; j++) {
          const kind = Math.random(), grit = kind < .22, cloud = !grit && kind < .4;
          // cloud: big slow sprites where it comes out; powder: middling, drifting down and shrinking; grit: small, dropping
          fall.push({ x: sx + (cloud ? rnd(-.03, .03) : rnd(-.012, .012)), y: cloud ? rnd(-.02, .03) : rnd(-.03, .01) - (grit ? 0 : rnd(0, .12)),
                      vx: rnd(-.01, .01), vy: grit ? rnd(.06, .16) : cloud ? rnd(.003, .015) : rnd(.015, .05),
                      n: grit ? 1 + Math.floor(Math.random() * 2) : cloud ? 6 + Math.floor(Math.random() * 3) : 3 + Math.floor(Math.random() * 4),
                      a: grit ? rnd(.7, .95) : cloud ? rnd(.22, .4) : rnd(.5, .85), grit, cloud, life: 1,
                      decay: cloud ? rnd(.35, .6) : rnd(.18, .32), spin: Math.random() < .5 });
        }
      }
      if (fall.length > 900) fall = fall.slice(-900);
      root.classList.remove('is-shaken'); void root.offsetWidth; root.classList.add('is-shaken');
    }
    const sprite = (set, n, x, y, a) => {           // drawn on whole texels, so it stays crisp like the game's
      const z = n * P; g.globalAlpha = Math.max(0, Math.min(1, a));
      g.drawImage(set[n - 1], Math.round(x / P) * P - (z >> 1), Math.round(y / P) * P - (z >> 1), z, z);
    };
    // the clock the hits are timed on: the sound's own while it plays, else the page's on the same schedule
    let t0 = performance.now() / 1000 - Math.random() * LOOPLEN, last = null, prev = performance.now();
    const clock = () => {
      const a = playing && players[cur];
      if (a && a.el.currentTime > 0) { t0 = performance.now() / 1000 - a.el.currentTime; return a.el.currentTime; }
      return (performance.now() / 1000 - t0) % LOOPLEN;
    };
    function frame(now) {
      fx.raf = requestAnimationFrame(frame);
      const dt = Math.min(.05, (now - prev) / 1000); prev = now;
      const t = clock();
      if (last !== null) {
        const wrapped = t < last && last > LOOPLEN - 4 && t < 4;   // round the loop's end
        if (wrapped || (t >= last && t - last < 1)) {              // a jump of the clock (sound turned on or off) fires nothing
          for (const [bt, k] of BOOMS) {
            if (wrapped ? (bt > last || bt <= t) : (last < bt && t >= bt)) boom(k);
          }
        }
      }
      last = t;
      stir = Math.max(0, stir - dt * .35);
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const T = now / 1000;
      // the shafts: soft-edged bands from the roof down to the floor, breathing slowly
      for (const s of SHAFTS) {
        const breath = .75 + .25 * Math.sin(T * .23 + s.ph) * Math.sin(T * .071 + s.ph * 1.7);
        const al = s.a * breath * (1 + stir * 1.2) * .34;
        const x0 = s.x * W, x1 = x0 + s.lean * H, w0 = s.w * W, w1 = w0 * 2.4;
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, `rgba(150,172,210,${al})`); grad.addColorStop(.55, `rgba(120,140,185,${al * .45})`); grad.addColorStop(1, 'rgba(90,105,150,0)');
        g.fillStyle = grad;
        for (const [f, m] of [[1.7, .1], [1.2, .2], [.8, .3], [.4, .35]]) {   // feathered: wide and faint out to a brighter core
          g.globalAlpha = m;
          g.beginPath();
          g.moveTo(x0 - w0 * f / 2, 0); g.lineTo(x0 + w0 * f / 2, 0); g.lineTo(x1 + w1 * f / 2, H); g.lineTo(x1 - w1 * f / 2, H);
          g.closePath(); g.fill();
        }
        g.globalAlpha = 1;
      }
      // motes adrift in the shafts, catching the light as they turn: single texels and pairs
      g.imageSmoothingEnabled = false;
      for (const p of motes) {
        p.u += p.du * dt * 6; p.v += p.dv * dt * 6 * (1 + stir * 2);
        if (p.v > 1 || p.u < 0 || p.u > 1) { p.v = 0; p.u = Math.random(); p.s = Math.floor(Math.random() * SHAFTS.length); }
        const s = SHAFTS[p.s], y = p.v * H, wid = s.w * W * (1 + 1.4 * p.v);
        const x = s.x * W + s.lean * y + (p.u - .5) * wid;
        const tw = .5 + .5 * Math.sin(T * 1.7 + p.tw);
        sprite(MOTE, p.n, x, y, (.25 + .55 * tw) * (1 - p.v) * (1 + stir));
      }
      // the dust coming down: a cloud where it comes out, powder drifting and shrinking as it goes, grit dropping
      g.globalCompositeOperation = 'source-over';
      const live = [];
      for (const p of fall) {
        p.vy += (p.grit ? .9 : p.cloud ? .01 : .1) * dt; p.vx *= .99;
        p.x += p.vx * dt + (p.grit ? 0 : Math.sin(T * 2 + p.n) * .0006); p.y += p.vy * dt;
        p.life -= p.decay * dt * (p.grit ? 1.5 : 1);
        if (p.life <= 0 || p.y > 1.05) continue;
        live.push(p);
        const n = p.grit ? p.n : Math.max(1, Math.ceil(p.n * (.35 + .65 * p.life)));   // shrinks through the sizes, as smoke does
        sprite(p.grit ? GRIT : DUST, n, p.x * W, p.y * H, p.a * Math.min(1, p.life * 1.6));
      }
      g.globalAlpha = 1;
      fall = live;
    }
    fx = { raf: requestAnimationFrame(frame) };
  }
  if (document.readyState === 'complete') setTimeout(startFx, 800);
  else window.addEventListener('load', () => setTimeout(startFx, 800), { once: true });

  /* ---------------------------------------------------------------- hidden tab */
  let resumeOnShow = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (video) video.pause();
      if (playing) { soundOff(0.3); resumeOnShow = true; }
    } else {
      if (video) video.play().catch(() => {});
      if (resumeOnShow && wanted) soundOn();
      resumeOnShow = false;
    }
  });
})();
