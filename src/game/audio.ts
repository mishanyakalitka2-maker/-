import { SurfaceType } from './worldData';

export class WinterAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private stepParity = false;
  private lastCryMs = 0;
  private lastGruntMs = 0;
  private lastBloodMs = 0;
  private lastSighMs = 0;

  public unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      // Generate reusable 2-second filtered noise buffer
      const length = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // Soft pink-ish blend for natural snow & wind textures
        data[i] = (lastOut + 0.06 * white) / 1.06;
        lastOut = data[i];
        data[i] *= 2.4;
      }

      // Continuous subtle winter wind bed
      const windSource = this.ctx.createBufferSource();
      windSource.buffer = this.noiseBuffer;
      windSource.loop = true;

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.6;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.055;

      // Gentle slow LFO on wind pitch
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(windFilter.frequency);
      lfo.start();

      windSource.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSource.start();

      this.unlocked = true;
    } catch {
      // Silently ignore audio errors on restricted devices
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public setWindIntensity(tunnelFactor: number, sprintFactor: number) {
    if (!this.windGain || !this.ctx) return;
    const base = 0.05 + sprintFactor * 0.035;
    const target = tunnelFactor > 0.5 ? 0.025 : base;
    this.windGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  public playFootstep(surface: SurfaceType, sprinting: boolean) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    this.stepParity = !this.stepParity;
    const pitchVar = this.stepParity ? 0.94 : 1.07;
    const vol = sprinting ? 0.34 : 0.22;

    if (surface === 'snow') {
      // Crisp crunch: high-mid filtered burst + soft low thump
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450 * pitchVar, now);
      bp.frequency.exponentialRampToValueAtTime(680, now + 0.14);
      bp.Q.value = 0.9;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol * 1.1, now + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, Math.random() * 1.2, 0.18);
    } else if (surface === 'ice') {
      // Slick skate/boot scrape on frozen ice
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2900 * pitchVar, now);
      hp.frequency.exponentialRampToValueAtTime(1600, now + 0.18);
      hp.Q.value = 2.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol * 0.65, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, Math.random() * 1.2, 0.22);
    } else {
      // Asphalt, concrete, or tunnel echo
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const baseFreq = surface === 'tunnel' ? 92 * pitchVar : 118 * pitchVar;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);

      const gOsc = this.ctx.createGain();
      gOsc.gain.setValueAtTime(vol * (surface === 'tunnel' ? 0.55 : 0.35), now);
      gOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gOsc);
      gOsc.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = surface === 'tunnel' ? 950 : 1200;
      bp.Q.value = surface === 'tunnel' ? 1.8 : 1.0;

      const gNoise = this.ctx.createGain();
      gNoise.gain.setValueAtTime(0.001, now);
      gNoise.gain.linearRampToValueAtTime(vol * 0.45, now + 0.01);
      gNoise.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      src.connect(bp);
      bp.connect(gNoise);
      gNoise.connect(this.masterGain);
      src.start(now, Math.random(), 0.1);

      // Slapback echo inside Khadi Taktash tunnel
      if (surface === 'tunnel') {
        const echo = this.ctx.createBufferSource();
        echo.buffer = this.noiseBuffer;
        const eFilter = this.ctx.createBiquadFilter();
        eFilter.type = 'bandpass';
        eFilter.frequency.value = 620;
        eFilter.Q.value = 2.0;
        const eGain = this.ctx.createGain();
        eGain.gain.setValueAtTime(0.001, now + 0.13);
        eGain.gain.linearRampToValueAtTime(vol * 0.24, now + 0.15);
        eGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        echo.connect(eFilter);
        eFilter.connect(eGain);
        eGain.connect(this.masterGain);
        echo.start(now + 0.12, Math.random(), 0.25);
      }
    }
  }

  public playCoinJingle() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Authentic metallic Soviet coin rattle (cluster of high inharmonic pings)
    const freqs = [3120, 3890, 4420, 5210, 6180, 4050, 4870];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.022 + Math.random() * 0.02;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f + (Math.random() - 0.5) * 180, start);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.085, start + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.22 + Math.random() * 0.14);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  public playCoinPickup() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [2480, 3320, 4180].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + i * 0.06;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  public playPunchSwing(heavy = false) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 320 : 540, now);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 120 : 210, now + (heavy ? 0.22 : 0.13));
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.14, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.24 : 0.15));
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, heavy ? 0.25 : 0.16);
  }

  public playPunchHit(kind: 'jab' | 'heavy' | 'kick' | 'stomp' | 'block') {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const isHeavy = kind === 'heavy' || kind === 'kick' || kind === 'stomp';
    const vol = kind === 'block' ? 0.18 : isHeavy ? 0.42 : 0.28;

    // Low-end meaty body thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const startFreq = kind === 'block' ? 110 : kind === 'stomp' ? 95 : isHeavy ? 140 : 175;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + (isHeavy ? 0.16 : 0.095));

    const gOsc = this.ctx.createGain();
    gOsc.gain.setValueAtTime(vol, now);
    gOsc.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.18 : 0.11));
    osc.connect(gOsc);
    gOsc.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);

    // Crisp slap/impact crack
    if (kind !== 'block') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'stomp' ? 680 : isHeavy ? 920 : 1350;
      bp.Q.value = 0.85;
      const gN = this.ctx.createGain();
      gN.gain.setValueAtTime(0.001, now);
      gN.gain.linearRampToValueAtTime(vol * 0.65, now + 0.006);
      gN.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.13 : 0.08));
      src.connect(bp);
      bp.connect(gN);
      gN.connect(this.masterGain);
      src.start(now, Math.random() * 0.9, 0.15);
    }
  }

  public setBlackoutMuffle(active: boolean) {
    if (!this.windGain || !this.ctx) return;
    this.windGain.gain.setTargetAtTime(active ? 0.008 : 0.05, this.ctx.currentTime, active ? 0.04 : 0.4);
  }

  public playKnockoutBoom() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Loud, heavy muffled sub-bass impact boom
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(128, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.95, now + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.3);

    // 2. Heavy low-passed muffled roar/thump
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 1.0);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.72, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now, 0.1, 1.2);

    // 3. Muffled ringing tinnitus tone fading gradually while blacked out
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(2950, now);
    ring.frequency.exponentialRampToValueAtTime(2350, now + 3.2);
    const rGain = this.ctx.createGain();
    rGain.gain.setValueAtTime(0.001, now);
    rGain.gain.linearRampToValueAtTime(0.085, now + 0.08);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 3.5);
    ring.connect(rGain);
    rGain.connect(this.masterGain);
    ring.start(now);
    ring.stop(now + 3.6);
  }

  public playHeartbeatThump(strong = true) {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const startF = strong ? 72 : 58;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(29, now + (strong ? 0.16 : 0.12));

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = strong ? 180 : 140;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(strong ? 0.58 : 0.38, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + (strong ? 0.22 : 0.16));

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playHeartbeatCatch() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Double pulse sensation confirming caught beat
    this.playHeartbeatThump(true);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playHeartbeatMiss() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.18);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 190;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playWakeUpGasp() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.58);
  }

  public playBattleCry(intensity = 1) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const ms = performance.now();
    if (ms - this.lastCryMs < 380) return;
    this.lastCryMs = ms;

    const now = this.ctx.currentTime;
    const dur = 0.28 + Math.random() * 0.24;
    const baseF = 165 + Math.random() * 95;

    // Formant-shaped hoarse shout tone
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseF * 1.15, now);
    osc.frequency.exponentialRampToValueAtTime(baseF * (0.78 + Math.random() * 0.2), now + dur);

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(640 + Math.random() * 240, now);
    f1.Q.value = 2.8;

    const gOsc = this.ctx.createGain();
    const vol = Math.min(0.22, 0.14 * intensity);
    gOsc.gain.setValueAtTime(0.001, now);
    gOsc.gain.linearRampToValueAtTime(vol, now + 0.035);
    gOsc.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(f1);
    f1.connect(gOsc);
    gOsc.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);

    // Raspy vocal breath layer
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150 + Math.random() * 450, now);
    bp.Q.value = 1.6;
    const gN = this.ctx.createGain();
    gN.gain.setValueAtTime(0.001, now);
    gN.gain.linearRampToValueAtTime(vol * 0.55, now + 0.025);
    gN.gain.exponentialRampToValueAtTime(0.001, now + dur);
    nSrc.connect(bp);
    bp.connect(gN);
    gN.connect(this.masterGain);
    nSrc.start(now, Math.random() * 0.8, dur + 0.04);
  }

  public playPainGrunt() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const ms = performance.now();
    if (ms - this.lastGruntMs < 240) return;
    this.lastGruntMs = ms;

    const now = this.ctx.currentTime;
    const dur = 0.16 + Math.random() * 0.12;
    const baseF = 115 + Math.random() * 55;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseF * 1.25, now);
    osc.frequency.exponentialRampToValueAtTime(baseF * 0.62, now + dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420 + Math.random() * 140;
    bp.Q.value = 1.9;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playBloodSplatter(intensity = 1) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const ms = performance.now();
    if (ms - this.lastBloodMs < 160) return;
    this.lastBloodMs = ms;

    const now = this.ctx.currentTime;
    const vol = Math.min(0.32, 0.18 * intensity);

    // Wet squelchy crunch transient
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980 + Math.random() * 480, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.12);
    bp.Q.value = 2.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.9, 0.15);

    // Quick dripping wet micro-pops
    const drops = intensity > 0.9 ? 3 : 2;
    for (let i = 0; i < drops; i++) {
      const t = now + 0.045 + i * (0.04 + Math.random() * 0.035);
      const pop = this.ctx.createOscillator();
      pop.type = 'sine';
      const pf = 360 + Math.random() * 420;
      pop.frequency.setValueAtTime(pf, t);
      pop.frequency.exponentialRampToValueAtTime(pf * 0.38, t + 0.045);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.001, t);
      pg.gain.linearRampToValueAtTime(vol * 0.35, t + 0.004);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      pop.connect(pg);
      pg.connect(this.masterGain);
      pop.start(t);
      pop.stop(t + 0.055);
    }
  }

  public playHeavySigh() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const ms = performance.now();
    if (ms - this.lastSighMs < 2400) return;
    this.lastSighMs = ms;

    const now = this.ctx.currentTime;
    const dur = 1.05 + Math.random() * 0.3;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(760, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + dur);
    lp.Q.value = 1.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.4, dur + 0.05);
  }

  public playCrowdRoar() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const offsets = [0, 0.28, 0.56];
    offsets.forEach((off) => {
      const start = now + off;
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = this.ctx!.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420 + Math.random() * 240, start);
      bp.frequency.linearRampToValueAtTime(680 + Math.random() * 180, start + 0.55);
      bp.Q.value = 0.9;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.22, start + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, start + 1.35);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(start, Math.random() * 0.3, 1.4);
    });
  }

  private lastMurmurAt = 0;

  // Short muffled Russian-street voice cadence when someone speaks on the rink
  public playVoiceBark(isLeader = false) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = isLeader ? 112 + Math.random() * 22 : 138 + Math.random() * 44;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * (isLeader ? 1.18 : 1.08), now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.82, now + (isLeader ? 0.28 : 0.19));

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(isLeader ? 480 : 620, now);
    f1.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isLeader ? 0.11 : 0.065, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isLeader ? 0.3 : 0.21));

    osc.connect(f1);
    f1.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isLeader ? 0.32 : 0.23));
  }

  public playCrowdMurmur() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const tMs = performance.now();
    if (tMs - this.lastMurmurAt < 900) return;
    this.lastMurmurAt = tMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340 + Math.random() * 220, now);
    bp.frequency.linearRampToValueAtTime(460 + Math.random() * 220, now + 0.45);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.4, 0.76);
  }

  private boomboxTimer: number | null = null;
  private boomboxStep = 0;

  public setBoomboxPlaying(playing: boolean, boosted = false) {
    if (this.boomboxTimer !== null) {
      window.clearInterval(this.boomboxTimer);
      this.boomboxTimer = null;
    }
    if (!playing) return;
    const bassSeq = boosted
      ? [110, 110, 146.8, 130.8, 98, 98, 123.5, 110]
      : [110, 110, 130.8, 130.8, 98, 98, 123.5, 98];
    const leadSeq = boosted
      ? [440, 0, 523.25, 587.3, 659.25, 587.3, 523.25, 440]
      : [329.6, 0, 392.0, 440.0, 392.0, 0, 329.6, 293.7];
    this.boomboxTimer = window.setInterval(() => {
      if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
      const now = this.ctx.currentTime;
      const i = this.boomboxStep % bassSeq.length;
      this.boomboxStep += 1;

      // Retro kick pulse on even steps
      if (i % 2 === 0) {
        const kick = this.ctx.createOscillator();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(118, now);
        kick.frequency.exponentialRampToValueAtTime(38, now + 0.14);
        const kg = this.ctx.createGain();
        kg.gain.setValueAtTime(0.11, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        kick.connect(kg);
        kg.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.17);
      }
      // Cassette synth bassline
      const bass = this.ctx.createOscillator();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bassSeq[i], now);
      const blp = this.ctx.createBiquadFilter();
      blp.type = 'lowpass';
      blp.frequency.value = 420;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.055, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      bass.connect(blp);
      blp.connect(bg);
      bg.connect(this.masterGain);
      bass.start(now);
      bass.stop(now + 0.26);

      // Nostalgic 80s synth lead
      const leadFreq = leadSeq[i];
      if (leadFreq > 0) {
        const lead = this.ctx.createOscillator();
        lead.type = 'triangle';
        lead.frequency.setValueAtTime(leadFreq, now);
        const lg = this.ctx.createGain();
        lg.gain.setValueAtTime(0.04, now);
        lg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        lead.connect(lg);
        lg.connect(this.masterGain);
        lead.start(now);
        lead.stop(now + 0.24);
      }
    }, 280);
  }

  public playPoliceWhistle() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2650, now);
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 34;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.03);
    g.gain.setValueAtTime(0.14, now + 0.36);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.58);
    lfo.stop(now + 0.58);
  }

  public playPoliceSirenBurst() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(910, now + 0.42);
    osc.frequency.linearRampToValueAtTime(620, now + 0.84);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 880;
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.86);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.88);
  }

  public playAmbulanceSiren() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Classic Soviet «03» alternating two-tone horn
    const tones = [
      { freq: 660, start: 0, dur: 0.42 },
      { freq: 880, start: 0.44, dur: 0.42 },
    ];
    for (const t of tones) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(t.freq, now + t.start);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950;
      bp.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + t.start);
      g.gain.linearRampToValueAtTime(0.1, now + t.start + 0.04);
      g.gain.setValueAtTime(0.1, now + t.start + t.dur - 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
    }
  }

  public playGlassShatter() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.38);

    [3800, 4950, 6100, 7250].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.032;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f + Math.random() * 600, t);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.075, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playSnowballWhoosh() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.18);
    bp.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.7, 0.22);
  }

  public playGoalHorn() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [138, 174, 207].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.06);
      g.gain.setValueAtTime(0.12, now + 0.65);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.2);
    });
  }

  public playHealCrunch() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [420, 560, 740].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public dispose() {
    if (this.boomboxTimer !== null) {
      window.clearInterval(this.boomboxTimer);
      this.boomboxTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
