// Procedural Web Audio sound engine for Podracer turbines, terrain rattle, drift, combat, and UI

class PodAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;

    // Continuous engine nodes
    this.engineGain = null;
    this.osc1 = null;
    this.osc2 = null;
    this.oscSub = null;
    this.engineFilter = null;

    // Continuous rumble / drift noise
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

    // Master gain
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(this.ctx.destination);

    // Twin Podracer turbine oscillators (signature throbbing chug!)
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 2.5;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 55;

    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = 'triangle';
    this.osc2.frequency.value = 59.5; // slight detune creates Podracer pulse!

    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 42;

    this.osc1.connect(this.engineFilter);
    this.osc2.connect(this.engineFilter);
    this.oscSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.osc1.start();
    this.osc2.start();
    this.oscSub.start();

    // Noise buffer for terrain rattle + salt drift
    const bufSize = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      out[i] = Math.random() * 2 - 1;
    }

    // Terrain rumble noise
    const rumbleSrc = this.ctx.createBufferSource();
    rumbleSrc.buffer = noiseBuf;
    rumbleSrc.loop = true;
    this.rumbleFilter = this.ctx.createBiquadFilter();
    this.rumbleFilter.type = 'bandpass';
    this.rumbleFilter.frequency.value = 110;
    this.rumbleFilter.Q.value = 1.2;
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 0;
    rumbleSrc.connect(this.rumbleFilter);
    this.rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.master);
    rumbleSrc.start();

    // Drift hiss / whoosh
    const driftSrc = this.ctx.createBufferSource();
    driftSrc.buffer = noiseBuf;
    driftSrc.loop = true;
    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 950;
    this.driftFilter.Q.value = 3.0;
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
      this.master.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  updateEngine({ active, speedRatio, boostActive, roughness, driftAmount }) {
    if (!this.started || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.rumbleGain.gain.setTargetAtTime(0, t, 0.08);
      this.driftGain.gain.setTargetAtTime(0, t, 0.08);
      return;
    }

    const s = Math.max(0, Math.min(1.4, speedRatio));
    const baseFreq = 46 + s * 98 + (boostActive ? 34 : 0);
    // Slight wobble on rough terrain
    const jitter = roughness > 0.4 ? Math.sin(t * 45) * roughness * 7 : 0;

    this.osc1.frequency.setTargetAtTime(baseFreq + jitter, t, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.085 - jitter * 0.5, t, 0.04);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.04);

    this.engineFilter.frequency.setTargetAtTime(240 + s * 620 + (boostActive ? 450 : 0), t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.14 + s * 0.12 + (boostActive ? 0.08 : 0), t, 0.05);

    // Terrain vibration noise
    const rumbleLevel = Math.min(0.26, roughness * s * 0.24);
    this.rumbleGain.gain.setTargetAtTime(rumbleLevel, t, 0.05);
    this.rumbleFilter.frequency.setTargetAtTime(85 + roughness * 140, t, 0.05);

    // Drift slide noise
    const driftLevel = Math.min(0.22, Math.max(0, driftAmount - 0.15) * 0.28 * s);
    this.driftGain.gain.setTargetAtTime(driftLevel, t, 0.04);
    this.driftFilter.frequency.setTargetAtTime(700 + driftAmount * 900, t, 0.04);
  }

  playTone(freq, endFreq, duration, type = 'triangle', volume = 0.28) {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + duration);
  }

  playNoiseBurst(duration = 0.22, filterFreq = 450, volume = 0.35) {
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
      this.playTone(660, 990, 0.32, 'sawtooth', 0.28);
    } else {
      this.playTone(440, 420, 0.14, 'square', 0.2);
    }
  }

  playIonShot() {
    this.playTone(980, 220, 0.16, 'sawtooth', 0.22);
  }

  playSideSaw() {
    this.playTone(320, 680, 0.18, 'sawtooth', 0.25);
    this.playNoiseBurst(0.18, 1200, 0.22);
  }

  playEmp() {
    this.playTone(220, 70, 0.35, 'sine', 0.35);
    this.playTone(620, 140, 0.28, 'triangle', 0.22);
  }

  playBoost() {
    this.playTone(160, 520, 0.25, 'sawtooth', 0.24);
  }

  playCardPickup() {
    this.playTone(523, 784, 0.12, 'triangle', 0.22);
    setTimeout(() => this.playTone(784, 1046, 0.16, 'triangle', 0.22), 70);
  }

  playCrash(heavy = false) {
    this.playNoiseBurst(heavy ? 0.42 : 0.22, heavy ? 520 : 800, heavy ? 0.48 : 0.3);
    this.playTone(heavy ? 140 : 190, 42, heavy ? 0.34 : 0.18, 'square', heavy ? 0.3 : 0.2);
  }

  playTrapHit() {
    this.playTone(280, 95, 0.28, 'sawtooth', 0.3);
    this.playNoiseBurst(0.28, 700, 0.35);
  }

  playAttachPart() {
    // Crisp metallic clank + servo lock-in when customizing equipment in Garage
    this.playNoiseBurst(0.08, 1600, 0.24);
    this.playTone(240, 480, 0.1, 'square', 0.16);
    setTimeout(() => this.playTone(540, 720, 0.09, 'triangle', 0.15), 65);
  }
}

export const podAudio = new PodAudioEngine();
