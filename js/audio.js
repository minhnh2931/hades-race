// Smooth, warm Web Audio jet-turbine & combat synthesizer (no harsh sawtooth buzz!)

class PodAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;

    this.engineGain = null;
    this.oscHum = null;
    this.oscHarm = null;
    this.oscSub = null;
    this.lfo = null;
    this.lfoGain = null;
    this.jetNoiseGain = null;
    this.jetFilter = null;
    this.engineFilter = null;

    this.rumbleGain = null;
    this.rumbleFilter = null;
    this.driftGain = null;
    this.driftFilter = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.38;
    this.master.connect(this.ctx.destination);

    // Smooth lowpass with gentle Q (0.7) so engine sounds deep & turbine-like, never raspy
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;
    this.engineFilter.Q.value = 0.7;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    // Warm dual-sine + soft triangle turbine core
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 46;

    this.oscHum = this.ctx.createOscillator();
    this.oscHum.type = 'triangle';
    this.oscHum.frequency.value = 72;

    this.oscHarm = this.ctx.createOscillator();
    this.oscHarm.type = 'sine';
    this.oscHarm.frequency.value = 144;

    const humGain = this.ctx.createGain();
    humGain.gain.value = 0.45;
    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.18;

    // Subtle Podracer twin-engine pulse LFO (throbbing idle/cruise)
    this.lfo = this.ctx.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = 11;
    this.lfoGain = this.ctx.createGain();
    this.lfoGain.gain.value = 0.04;
    this.lfo.connect(this.lfoGain);
    this.lfoGain.connect(this.engineGain.gain);

    this.oscSub.connect(this.engineFilter);
    this.oscHum.connect(humGain);
    humGain.connect(this.engineFilter);
    this.oscHarm.connect(harmGain);
    harmGain.connect(this.engineFilter);

    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.oscSub.start();
    this.oscHum.start();
    this.oscHarm.start();
    this.lfo.start();

    // Soft pink-ish filtered noise buffer for smooth jet airflow & terrain rumble
    const bufSize = this.ctx.sampleRate * 2;
    const pinkBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const out = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2) * 1.4));
    }

    // Turbine jet air-rush layer
    const jetSrc = this.ctx.createBufferSource();
    jetSrc.buffer = pinkBuf;
    jetSrc.loop = true;
    this.jetFilter = this.ctx.createBiquadFilter();
    this.jetFilter.type = 'bandpass';
    this.jetFilter.frequency.value = 340;
    this.jetFilter.Q.value = 0.8;
    this.jetNoiseGain = this.ctx.createGain();
    this.jetNoiseGain.gain.value = 0;
    jetSrc.connect(this.jetFilter);
    this.jetFilter.connect(this.jetNoiseGain);
    this.jetNoiseGain.connect(this.master);
    jetSrc.start();

    // Terrain bump rumble (deep lowpass)
    const rumbleSrc = this.ctx.createBufferSource();
    rumbleSrc.buffer = pinkBuf;
    rumbleSrc.loop = true;
    this.rumbleFilter = this.ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 115;
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 0;
    rumbleSrc.connect(this.rumbleFilter);
    this.rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.master);
    rumbleSrc.start();

    // Salt drift whoosh
    const driftSrc = this.ctx.createBufferSource();
    driftSrc.buffer = pinkBuf;
    driftSrc.loop = true;
    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 680;
    this.driftFilter.Q.value = 1.6;
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;
    driftSrc.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.master);
    driftSrc.start();

    this.started = true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.38, this.ctx.currentTime, 0.04);
    }
  }

  updateEngine({ active, speedRatio, boostActive, roughness, driftAmount }) {
    if (!this.started || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.1);
      this.jetNoiseGain.gain.setTargetAtTime(0, t, 0.1);
      this.rumbleGain.gain.setTargetAtTime(0, t, 0.1);
      this.driftGain.gain.setTargetAtTime(0, t, 0.1);
      return;
    }

    const s = Math.max(0, Math.min(1.4, speedRatio));
    const subFreq = 40 + s * 48 + (boostActive ? 16 : 0);
    const humFreq = subFreq * 1.5;
    const harmFreq = subFreq * 3.0;

    this.oscSub.frequency.setTargetAtTime(subFreq, t, 0.06);
    this.oscHum.frequency.setTargetAtTime(humFreq, t, 0.06);
    this.oscHarm.frequency.setTargetAtTime(harmFreq, t, 0.06);
    this.lfo.frequency.setTargetAtTime(8 + s * 16 + (boostActive ? 8 : 0), t, 0.08);

    this.engineFilter.frequency.setTargetAtTime(190 + s * 280 + (boostActive ? 180 : 0), t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.14 + s * 0.1 + (boostActive ? 0.06 : 0), t, 0.06);

    // Smooth turbine air whoosh grows at high speed & boost
    this.jetFilter.frequency.setTargetAtTime(260 + s * 620 + (boostActive ? 450 : 0), t, 0.06);
    this.jetNoiseGain.gain.setTargetAtTime(0.03 + s * 0.09 + (boostActive ? 0.07 : 0), t, 0.06);

    // Terrain suspension rattle
    const rumbleLevel = Math.min(0.24, roughness * s * 0.22);
    this.rumbleGain.gain.setTargetAtTime(rumbleLevel, t, 0.06);

    // Smooth drift wind slide
    const driftLevel = Math.min(0.16, Math.max(0, driftAmount - 0.16) * 0.22 * s);
    this.driftGain.gain.setTargetAtTime(driftLevel, t, 0.05);
  }

  playTone(freq, endFreq, duration, type = 'triangle', volume = 0.24) {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t + duration);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + duration);
  }

  playNoiseBurst(duration = 0.22, filterFreq = 450, volume = 0.3) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  playCountdown(go = false) {
    if (go) {
      this.playTone(523, 784, 0.28, 'triangle', 0.26);
    } else {
      this.playTone(392, 370, 0.14, 'sine', 0.2);
    }
  }

  playIonShot() {
    // Punchy sci-fi blaster thump instead of harsh square screech
    this.playTone(720, 140, 0.12, 'triangle', 0.2);
    this.playTone(180, 65, 0.08, 'sine', 0.16);
  }

  playMortarShot() {
    this.playTone(220, 58, 0.28, 'triangle', 0.3);
    this.playNoiseBurst(0.24, 520, 0.28);
  }

  playHitConfirm() {
    // Crisp satisfying hitmarker crunch + chime!
    this.playTone(980, 1320, 0.08, 'sine', 0.26);
    this.playNoiseBurst(0.12, 1100, 0.22);
  }

  playSideSaw() {
    this.playTone(320, 620, 0.16, 'triangle', 0.24);
    this.playNoiseBurst(0.16, 1200, 0.2);
  }

  playEmp() {
    this.playTone(220, 70, 0.34, 'sine', 0.32);
    this.playTone(540, 140, 0.26, 'triangle', 0.2);
  }

  playBoost() {
    this.playTone(150, 420, 0.26, 'sine', 0.24);
    this.playNoiseBurst(0.25, 900, 0.18);
  }

  playCardPickup() {
    this.playTone(523, 784, 0.12, 'triangle', 0.22);
    setTimeout(() => this.playTone(784, 1046, 0.16, 'triangle', 0.22), 70);
  }

  playAmmoReload() {
    this.playTone(420, 640, 0.09, 'triangle', 0.22);
    setTimeout(() => this.playTone(640, 880, 0.14, 'triangle', 0.22), 75);
  }

  playCrash(heavy = false) {
    this.playNoiseBurst(heavy ? 0.38 : 0.2, heavy ? 480 : 750, heavy ? 0.42 : 0.28);
    this.playTone(heavy ? 120 : 170, 40, heavy ? 0.3 : 0.16, 'triangle', heavy ? 0.28 : 0.18);
  }

  playBarrierHit() {
    // Metallic clang + hard thud
    this.playNoiseBurst(0.22, 1300, 0.34);
    this.playTone(340, 110, 0.22, 'triangle', 0.3);
  }

  playTrapHit() {
    this.playTone(240, 80, 0.28, 'triangle', 0.28);
    this.playNoiseBurst(0.28, 650, 0.32);
  }

  playAttachPart() {
    this.playNoiseBurst(0.08, 1500, 0.2);
    this.playTone(260, 480, 0.1, 'triangle', 0.16);
    setTimeout(() => this.playTone(540, 720, 0.09, 'sine', 0.14), 65);
  }
}

export const podAudio = new PodAudioEngine();
