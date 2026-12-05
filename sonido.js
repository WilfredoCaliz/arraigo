/* Arraigo · sonidos de sesión.
   Todo se sintetiza en el teléfono con Web Audio: no hay grabaciones ni se necesita internet.
   Cada sesión recibe una semilla: con la misma semilla, gotas, chasquidos y truenos caen igual. */
const Sonido = (() => {
  const KEY = 'arraigo.sound';
  const TONES = [174, 396, 417, 528, 639, 741, 852];
  const ELEMS = [
    { id: 'lluvia', name: 'Lluvia' }, { id: 'viento', name: 'Viento' }, { id: 'olas', name: 'Olas' },
    { id: 'fuego', name: 'Fuego' }, { id: 'tormenta', name: 'Tormenta' }, { id: 'arroyo', name: 'Arroyo' }
  ];
  const MAX = 3;
  /* Ruido de color: 8 voces repartidas por el pad «Sintonizar ruido» (x, y de 0 a 1). El centro es silencio.
     Cada voz es ruido sintetizado: blanco, rosa (−3 dB/oct), marrón (−6), azul (+3), violeta (+6); gris es blanco
     ecualizado como lo oye el oído, profundo es marrón bajo 180 Hz y verde realza los medios (~500 Hz). */
  const NOISES = [
    { id: 'marron', name: 'Marrón', color: '#C2642A', x: 0.1, y: 0.1 }, { id: 'rosa', name: 'Rosa', color: '#E9529E', x: 0.5, y: 0.1 },
    { id: 'blanco', name: 'Blanco', color: '#FFFFFF', x: 0.9, y: 0.1 }, { id: 'gris', name: 'Gris', color: '#A9AFAC', x: 0.9, y: 0.5 },
    { id: 'azul', name: 'Azul', color: '#3D63FF', x: 0.9, y: 0.9 }, { id: 'violeta', name: 'Violeta', color: '#9B3BE6', x: 0.5, y: 0.9 },
    { id: 'profundo', name: 'Profundo', color: '#6E6E6E', x: 0.1, y: 0.9 }, { id: 'verde', name: 'Verde', color: '#5CC34A', x: 0.1, y: 0.5 }
  ];
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  // Pesos por cercanía (inverso del cubo de la distancia) y una compuerta que apaga el ruido cerca del centro.
  function noiseMix(pos) {
    if (!pos) return { gate: 0, weights: NOISES.map(() => 0), top: [], silent: true };
    const w = NOISES.map((n) => 1 / Math.pow(Math.hypot(n.x - pos.x, n.y - pos.y) + 0.04, 3));
    const sum = w.reduce((a, b) => a + b, 0), weights = w.map((v) => v / sum);
    const d = Math.hypot(pos.x - 0.5, pos.y - 0.5), k = clamp01((d - 0.08) / 0.1), gate = k * k * (3 - 2 * k);
    const top = NOISES.map((n, i) => ({ ...n, w: weights[i] })).sort((a, b) => b.w - a.w).slice(0, 2);
    const share = Math.round((100 * top[0].w) / (top[0].w + top[1].w));
    return { gate, weights, silent: gate === 0, top: [{ ...top[0], share }, { ...top[1], share: 100 - share }] };
  }
  function noiseLabel(pos) {
    const m = noiseMix(pos);
    if (m.silent) return 'Sin ruido';
    const [a, b] = m.top;
    return a.share >= 80 ? 'Ruido ' + a.name.toLowerCase() : `${a.name} ${a.share} % · ${b.name} ${b.share} %`;
  }
  const DEF = { on: true, tone: 528, elems: ['lluvia', 'arroyo'], vol: 60, noise: null };

  /* ───────── Preferencias ───────── */
  const clean = (x) => ({
    on: x.on !== false,
    tone: TONES.includes(x.tone) ? x.tone : null,
    elems: (Array.isArray(x.elems) ? x.elems : []).filter((id, i, l) => ELEMS.some((e) => e.id === id) && l.indexOf(id) === i).slice(0, MAX),
    vol: Math.max(0, Math.min(100, Number.isFinite(x.vol) ? x.vol : DEF.vol)),
    noise: x.noise && Number.isFinite(x.noise.x) && Number.isFinite(x.noise.y) && !noiseMix({ x: clamp01(x.noise.x), y: clamp01(x.noise.y) }).silent
      ? { x: Math.round(clamp01(x.noise.x) * 1000) / 1000, y: Math.round(clamp01(x.noise.y) * 1000) / 1000 } : null
  });
  let s = (() => { try { return clean({ ...DEF, ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) }); } catch (e) { return clean(DEF); } })();
  const settings = () => ({ ...s, elems: [...s.elems], noise: s.noise ? { ...s.noise } : null });
  function save(patch) {
    s = clean({ ...s, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
    if (eng) { eng.setTone(s.tone); eng.setElems(s.elems); eng.setNoise(noiseNow()); }
    if (playing) setVolume(s.vol);
  }
  const nameOf = (id) => (ELEMS.find((e) => e.id === id) || {}).name || id;
  const describe = (x = s) => {
    const parts = (x.noise ? [noiseLabel(x.noise)] : []).concat(x.tone ? [x.tone + ' Hz'] : []).concat((x.elems || []).map(nameOf));
    return parts.length ? parts.join(' · ') : 'Silencio';
  };

  /* ───────── Azar con semilla (mulberry32) ───────── */
  function prng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const newSeed = () => Math.floor(Math.random() * 4294967296);

  /* ───────── Motor: genera el sonido en un AudioContext (real o fuera de línea) ───────── */
  function makeNoise(ctx) {
    const len = Math.floor(ctx.sampleRate * 8), r = prng(20261129);
    const mk = () => ctx.createBuffer(1, len, ctx.sampleRate);
    const white = mk(), pink = mk(), brown = mk(), blue = mk(), violet = mk();
    const w = white.getChannelData(0), p = pink.getChannelData(0), b = brown.getChannelData(0), bl = blue.getChannelData(0), vi = violet.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const x = r() * 2 - 1;
      w[i] = x;
      b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926;
      last = (last + 0.02 * x) / 1.02; b[i] = last * 3.5;
    }
    // Azul y violeta: la diferencia entre muestras sube 6 dB por octava (rosa → azul, blanco → violeta).
    for (let i = 0; i < len; i++) { const j = (i + len - 1) % len; bl[i] = (p[i] - p[j]) * 2.2; vi[i] = (w[i] - w[j]) * 0.5; }
    return { white, pink, brown, blue, violet };
  }

  function createEngine(ctx, seed) {
    const rnd = prng(seed), noise = makeNoise(ctx);
    const out = ctx.createGain();
    const between = (a, b) => a + rnd() * (b - a);
    const filt = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q != null) n.Q.value = q; return n; };
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };
    const loop = (kind, list) => { const n = ctx.createBufferSource(); n.buffer = noise[kind]; n.loop = true; n.start(ctx.currentTime, rnd() * 7); list.push(n); return n; };
    // Ráfaga corta de ruido con envolvente: gotas, chasquidos, truenos.
    function burst(dest, t, o) {
      const n = ctx.createBufferSource(); n.buffer = noise[o.kind || 'white'];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.peak, t + o.attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.attack + o.decay);
      let node = n;
      if (o.filter) { const f = filt(o.filter[0], o.filter[1], o.filter[2]); n.connect(f); node = f; }
      node.connect(g); g.connect(dest);
      n.start(t, rnd() * 7, o.attack + o.decay + 0.05);
      n.onended = () => { try { g.disconnect(); } catch (e) {} };
    }
    /* Lluvia: una capa de fondo suave cuya intensidad ondula como ráfagas (cada 2–5 s, con claros más suaves), un cuerpo grave,
       un repiqueteo denso de gotas finas y gotas grandes que se distinguen. Las gotas siguen la intensidad,
       así que no queda un siseo constante. k = { bed, body, rate, peak, bigRate, big } */
    function rain(o, src, k) {
      const lp = filt('lowpass', 3000), bed = gain(k.bed * 0.4), body = gain(k.body * 0.7);
      chain(loop('pink', src), filt('highpass', 400), lp, bed, o);
      chain(loop('brown', src), filt('lowpass', 220), body, o);
      let I = 0.6, nextI = ctx.currentTime, nextS = ctx.currentTime + 0.02, nextB = ctx.currentTime + 0.1;
      return (until) => {
        while (nextI < until) {
          I = rnd() < 0.3 ? between(0.1, 0.35) : between(0.45, 1);
          bed.gain.setTargetAtTime(k.bed * I * I, nextI, 1.2);
          body.gain.setTargetAtTime(k.body * (0.3 + 0.7 * I), nextI, 1.2);
          lp.frequency.setTargetAtTime(1600 + 2800 * I, nextI, 1.2);
          nextI += between(2, 5);
        }
        while (nextS < until) {
          burst(o, nextS, { attack: 0.001, decay: between(0.008, 0.03), peak: between(0.02, k.peak) * (0.3 + 0.7 * I), filter: ['bandpass', between(2500, 7000), 1.2] });
          nextS += -Math.log(1 - rnd()) / (k.rate * (0.1 + 1.2 * I * I));
        }
        while (nextB < until) {
          burst(o, nextB, { attack: 0.002, decay: between(0.04, 0.1), peak: between(0.15, k.big), filter: ['bandpass', between(700, 2200), 2.5] });
          nextB += -Math.log(1 - rnd()) / (k.bigRate * (0.3 + I));
        }
      };
    }

    const BUILD = {
      lluvia(o, src) {
        return rain(o, src, { bed: 0.3, body: 0.25, rate: 45, peak: 0.12, bigRate: 5, big: 0.35 });
      },
      viento(o, src) {
        const bp = filt('bandpass', 500, 0.8), g = gain(0.5);
        chain(loop('pink', src), bp, g, o);
        const wb = filt('bandpass', 1200, 4), wg = gain(0.1);
        chain(loop('white', src), wb, wg, o);
        let next = ctx.currentTime;
        return (until) => {
          while (next < until) {
            bp.frequency.setTargetAtTime(between(280, 950), next, 1.6);
            g.gain.setTargetAtTime(between(0.2, 0.85), next, 1.9);
            wb.frequency.setTargetAtTime(between(800, 1700), next, 2.2);
            wg.gain.setTargetAtTime(between(0.02, 0.14), next, 2.2);
            next += between(2, 4.5);
          }
        };
      },
      olas(o, src) {
        const lp = filt('lowpass', 400), gw = gain(0.08);
        chain(loop('brown', src), lp, gw, o);
        const gf = gain(0.02);
        chain(loop('pink', src), filt('highpass', 800), filt('lowpass', 3200), gf, o);
        let next = ctx.currentTime + 0.1;
        return (until) => {
          while (next < until) {
            const period = between(7.5, 10.5), crest = next + period * 0.42, peak = between(0.5, 1);
            gw.gain.setValueAtTime(0.08, next); gw.gain.linearRampToValueAtTime(peak, crest); gw.gain.linearRampToValueAtTime(0.08, next + period);
            lp.frequency.setValueAtTime(300, next); lp.frequency.linearRampToValueAtTime(between(900, 1400), crest); lp.frequency.linearRampToValueAtTime(300, next + period);
            gf.gain.setValueAtTime(0.02, next); gf.gain.linearRampToValueAtTime(peak * 0.35, crest + 0.4); gf.gain.linearRampToValueAtTime(0.02, next + period);
            next += period;
          }
        };
      },
      fuego(o, src) {
        const g = gain(0.6);
        chain(loop('brown', src), filt('lowpass', 350), g, o);
        let next = ctx.currentTime + 0.05, wobble = ctx.currentTime;
        return (until) => {
          while (wobble < until) { g.gain.setTargetAtTime(between(0.4, 0.75), wobble, 0.6); wobble += between(0.8, 2); }
          while (next < until) {
            const pop = rnd() < 0.06;
            burst(o, next, { attack: 0.001, decay: pop ? between(0.02, 0.04) : between(0.003, 0.018), peak: pop ? between(0.6, 0.9) : between(0.08, 0.45), filter: ['highpass', between(1200, 3200)] });
            next += -Math.log(1 - rnd()) / (rnd() < 0.15 ? 25 : 7);
          }
        };
      },
      tormenta(o, src) {
        const shower = rain(o, src, { bed: 0.45, body: 0.4, rate: 70, peak: 0.15, bigRate: 8, big: 0.4 });
        let next = ctx.currentTime + between(4, 10);
        return (until) => {
          shower(until);
          while (next < until) {
            const lp = between(90, 180);
            burst(o, next, { kind: 'brown', attack: between(0.4, 1.2), decay: between(5, 9), peak: between(1.6, 2.4), filter: ['lowpass', lp] });
            for (let k = 0, at = next; k < 1 + Math.floor(rnd() * 3); k++) {
              at += between(0.6, 2);
              burst(o, at, { kind: 'brown', attack: between(0.2, 0.6), decay: between(2, 5), peak: between(0.6, 1.4), filter: ['lowpass', lp * 1.3] });
            }
            next += between(15, 40);
          }
        };
      },
      arroyo(o, src) {
        chain(loop('pink', src), filt('highpass', 300), filt('lowpass', 2500), gain(0.3), o);
        const voices = [0, 1, 2, 3].map(() => {
          const bp = filt('bandpass', between(600, 3000), 14), g = gain(0);
          chain(loop('white', src), bp, g, o);
          return { bp, g, next: ctx.currentTime + rnd() * 0.2 };
        });
        return (until) => {
          voices.forEach((v) => {
            while (v.next < until) {
              v.bp.frequency.setTargetAtTime(between(600, 3000), v.next, 0.02);
              v.g.gain.setTargetAtTime(rnd() * 1.6, v.next, 0.03);
              v.next += between(0.05, 0.23);
            }
          });
        };
      }
    };
    // Volumen relativo de cada elemento, medido para que todos queden cerca de −24 dBFS y el tono un poco por debajo.
    const LEVEL = { lluvia: 1.55, viento: 1.53, olas: 0.65, fuego: 0.56, tormenta: 0.68, arroyo: 0.6, tone: 0.51 };

    const live = {};
    let tone = null;
    function addElem(id, fade) {
      const o = gain(0), src = [];
      o.connect(out);
      const tick = BUILD[id](o, src);
      const t = ctx.currentTime;
      o.gain.setValueAtTime(0, t);
      o.gain.linearRampToValueAtTime(LEVEL[id], t + fade);
      live[id] = { o, src, tick };
    }
    function drop(node, srcs, fade) {
      const t = ctx.currentTime;
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(node.gain.value, t);
      node.gain.linearRampToValueAtTime(0, t + fade);
      srcs.forEach((n) => { try { n.stop(t + fade + 0.05); } catch (e) {} });
      if (srcs[0]) srcs[0].onended = () => { try { node.disconnect(); } catch (e) {} };
    }
    function setElems(ids, fade = 1.5) {
      Object.keys(live).forEach((id) => { if (!ids.includes(id)) { drop(live[id].o, live[id].src, fade); delete live[id]; } });
      ids.forEach((id) => { if (!live[id] && BUILD[id]) addElem(id, fade); });
    }
    function setTone(freq, fade = 1.5) {
      if (tone && tone.freq === freq) return;
      if (tone) { drop(tone.g, tone.src, fade); tone = null; }
      if (!freq) return;
      // Solo la frecuencia elegida (sin octavas añadidas), con una "respiración" de volumen muy lenta.
      const g = gain(0), o1 = ctx.createOscillator(), lfo = ctx.createOscillator();
      o1.frequency.value = freq; lfo.frequency.value = 0.08;
      const depth = gain(0.15);
      o1.connect(g);
      const breath = gain(1); g.connect(breath); breath.connect(out);
      lfo.connect(depth); depth.connect(breath.gain);
      const t = ctx.currentTime;
      [o1, lfo].forEach((n) => n.start(t));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12 * LEVEL.tone, t + fade);
      tone = { freq, g, src: [o1, lfo] };
    }
    // Ruido de color: las 8 voces suenan en bucle y el pad solo cambia sus volúmenes (suave, sin cortes).
    // NLEVEL iguala el volumen percibido de cada voz (medido con ponderación A sobre el audio real, 2 dB por debajo de la mediana de los sonidos de naturaleza).
    const NLEVEL = { marron: 0.378, rosa: 0.3, blanco: 0.086, gris: 0.079, azul: 0.23, violeta: 0.175, profundo: 1.218, verde: 0.582 };
    // Las voces de ruido no usan el azar con semilla: así no cambian las gotas ni los truenos de la sesión.
    const loopN = (kind, l) => { const n = ctx.createBufferSource(); n.buffer = noise[kind]; n.loop = true; n.start(ctx.currentTime, Math.random() * 7); l.push(n); return n; };
    const eq = (type, f, q, db) => { const n = filt(type, f, q); n.gain.value = db; return n; };
    const NSRC = {
      marron: (l) => loopN('brown', l), rosa: (l) => loopN('pink', l), blanco: (l) => loopN('white', l), azul: (l) => loopN('blue', l), violeta: (l) => loopN('violet', l),
      // Gris: blanco con la curva inversa de igual sonoridad (más graves, menos 2–5 kHz, algo más de agudos).
      gris: (l) => chain(loopN('white', l), eq('lowshelf', 220, null, 12), eq('peaking', 3500, 1, -6), eq('highshelf', 9000, null, 5)),
      profundo: (l) => chain(loopN('brown', l), filt('lowpass', 180, 0.7)),
      verde: (l) => chain(loopN('pink', l), filt('bandpass', 500, 0.6))
    };
    let noiseV = null;
    function setNoise(pos, tc = 0.12) {
      const m = noiseMix(pos), t = ctx.currentTime;
      if (m.silent) {
        if (noiseV) { Object.values(noiseV).forEach((v) => drop(v.g, v.src, 0.8)); noiseV = null; }
        return;
      }
      if (!noiseV) {
        noiseV = {};
        NOISES.forEach((n) => { const src = [], g = gain(0); NSRC[n.id](src).connect(g); g.connect(out); noiseV[n.id] = { g, src }; });
      }
      NOISES.forEach((n, i) => {
        const p = noiseV[n.id].g.gain;
        p.cancelScheduledValues(t);
        p.setTargetAtTime(Math.sqrt(m.weights[i]) * m.gate * NLEVEL[n.id], t, tc);
      });
    }
    function tick(until) { Object.keys(live).forEach((id) => live[id].tick(until)); }
    function stop(fade = 1.5) {
      Object.keys(live).forEach((id) => drop(live[id].o, live[id].src, fade));
      if (tone) drop(tone.g, tone.src, fade);
      if (noiseV) { Object.values(noiseV).forEach((v) => drop(v.g, v.src, fade)); noiseV = null; }
      Object.keys(live).forEach((id) => delete live[id]);
      tone = null;
    }
    return { out, setTone, setElems, setNoise, tick, stop, LEVEL, NLEVEL };
  }

  /* ───────── Reproducción en el teléfono ───────── */
  let ctx = null, master = null, eng = null, seed = null, playing = false, timer = null, idle = null, lastResume = 0;
  // Mientras sintonizas, el pad suena en vivo sin guardar; al aplicar o salir vuelve a lo guardado.
  let preview;
  const noiseNow = () => (preview !== undefined ? preview : s.noise);
  function previewNoise(pos) { preview = pos === undefined ? undefined : pos; if (eng) eng.setNoise(noiseNow()); }
  const listeners = [];
  const notify = () => listeners.forEach((fn) => { try { fn(); } catch (e) {} });
  const volGain = (v) => Math.pow(v / 100, 1.6) * 1.1;

  function ensureCtx() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    // iOS 17+: suena aunque el iPhone esté en silencio, como una app de música.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.4;
    master.connect(comp); comp.connect(ctx.destination);
    ctx.onstatechange = notify;
    return true;
  }
  function tryResume(force) {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    if (!force && Date.now() - lastResume < 1500) return;
    lastResume = Date.now();
    try { ctx.resume().catch(() => {}); } catch (e) {}
  }
  function ramp(param, v, secs) {
    const t = ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(v, t + secs);
  }
  function setVolume(v) { if (ctx && playing) ramp(master.gain, volGain(v), 0.25); }
  function startTimer() {
    if (timer) return;
    timer = setInterval(() => { if (eng && ctx.state === 'running') eng.tick(ctx.currentTime + 0.4); }, 100);
  }
  function stopTimer() { if (timer) clearInterval(timer); timer = null; }

  // Idempotente: la app lo llama en cada render con lo que debería estar sonando.
  function setPlaying(on, sd) {
    if (!on) {
      if (!playing) return;
      playing = false;
      ramp(master.gain, 0, 1.5);
      clearTimeout(idle);
      idle = setTimeout(() => { if (!playing) { stopTimer(); try { ctx.suspend(); } catch (e) {} } }, 1800);
      notify();
      return;
    }
    if (!ensureCtx()) return;
    clearTimeout(idle);
    if (!eng || (sd != null && sd !== seed)) {
      if (eng) eng.stop(0.8);
      seed = sd != null ? sd : newSeed();
      eng = createEngine(ctx, seed);
      eng.out.connect(master);
      eng.setTone(s.tone, 2);
      eng.setElems(s.elems, 2);
      eng.setNoise(noiseNow(), 0.6);
    }
    tryResume(!playing);
    startTimer();
    if (!playing) { playing = true; ramp(master.gain, volGain(s.vol), 2); notify(); }
  }
  // Fin de la sesión: se desvanece y la próxima sesión estrena semilla.
  function end(fade = 3) {
    if (!eng && !playing) return;
    const e = eng; eng = null; seed = null;
    if (e) { ramp(e.out.gain, 0, fade); e.stop(fade); }
    setPlaying(false);
  }
  const status = () => (!playing ? 'off' : ctx && ctx.state === 'running' ? 'playing' : 'blocked');

  // Cualquier toque reactiva el audio si iOS lo detuvo (al bloquear la pantalla, una llamada…).
  const unlock = () => { if (playing) tryResume(true); };
  document.addEventListener('touchend', unlock, true);
  document.addEventListener('click', unlock, true);

  return {
    TONES, ELEMS, MAX, NOISES, noiseMix, noiseLabel, previewNoise, settings, save, describe, nameOf, newSeed,
    setPlaying, setVolume, end, status, resume: () => tryResume(true),
    onChange: (fn) => listeners.push(fn),
    _createEngine: createEngine, _prng: prng
  };
})();
