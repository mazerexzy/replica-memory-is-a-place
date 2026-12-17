import type { RevealPresetId, WorldId } from '../types';

export type HoverFoleyKind =
  | 'nav'
  | 'button'
  | 'magnetic'
  | 'rail'
  | 'poi'
  | 'card'
  | 'preset'
  | 'bottle';

export type ClickFoleyKind =
  | 'primary'
  | 'secondary'
  | 'stepper-up'
  | 'stepper-down'
  | 'volume-30'
  | 'volume-100'
  | 'close'
  | 'remove'
  | 'toggle-lite';

export interface MotionAudioMetrics {
  camSpeed: number;
  camPanX: number;
  orbitVel: number;
  orbitDragging: boolean;
  orbitAngleDelta: number;
  pointerVel: number;
  pointerX: number;
  scrollVel: number;
  isReveal: boolean;
}

export interface AudioDiagnostics {
  enabled: boolean;
  contextState: AudioContextState | 'uninitialized';
  currentWorld: WorldId;
  hasCompressor: boolean;
  hasReverb: boolean;
  hasMotionBus: boolean;
  foleyEventsTriggered: number;
  lastFoleyName: string;
  motionCamGain: number;
  motionOrbitGain: number;
  motionScrollGain: number;
  liveRms: number;
  livePeak: number;
}

interface WorldAudioLayer {
  gain: GainNode;
  stop: () => void;
}

const WORLD_ROOT_FREQ: Record<WorldId, number> = {
  'memory-room': 220.0, // A3 concrete gallery serenity
  fireplace: 196.0, // G3 warm hearth amber
  'sailing-day': 293.66, // D4 open Mediterranean air
  'jazz-club': 174.61, // F3 midnight club Fmaj9
  'lazy-sunday': 261.63, // C4 bright morning linen
};

const WORLD_REVERB_WET: Record<WorldId, number> = {
  'memory-room': 0.42, // Vast concrete museum acoustics
  fireplace: 0.24, // Intimate timber chalet warmth
  'sailing-day': 0.36, // Open coastal limestone reflection
  'jazz-club': 0.28, // Plush velvet subterranean lounge
  'lazy-sunday': 0.32, // Airy sunlit Florentine bedroom
};

/**
 * SOUND ENGINE 3.0 — Atelier Procedural Foley, Architectural Reverb & Motion-Linked Audio.
 *
 * Mastering Chain:
 *   [World Ambient Bus -> StereoPanner] \
 *   [Continuous Motion Bus (Cam Air, Orbit Turntable, Pointer Silk, Scroll Linen)] -> MasterPre -> DynamicsCompressor -> MasterGain -> Analyser -> Destination
 *   [Tactile Foley Dry + ConvolverNode Architectural Reverb Return] /
 *
 * Design Principles:
 * - Luxury physical materials only: crystal glass, brushed steel, woven cotton, honed stone, linen, atomizer mist.
 * - Zero auto-play before explicit user consent (`SOUND ON` toggle).
 * - Zero per-frame AudioBuffer allocations; all continuous motion modulation uses smooth `setTargetAtTime`.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterPre: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Float32Array<ArrayBuffer> | null = null;

  // Spatial ambient + reverb buses
  private ambientPanner: StereoPannerNode | null = null;
  private foleyBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;

  // Continuous motion-linked audio nodes (zero per-frame allocations)
  private camAirFilter: BiquadFilterNode | null = null;
  private camAirGain: GainNode | null = null;
  private camAirPanner: StereoPannerNode | null = null;

  private orbitFilter: BiquadFilterNode | null = null;
  private orbitGain: GainNode | null = null;
  private orbitPanner: StereoPannerNode | null = null;
  private orbitAngleAccum = 0;

  private pointerFilter: BiquadFilterNode | null = null;
  private pointerGain: GainNode | null = null;
  private pointerPanner: StereoPannerNode | null = null;

  private scrollFilter: BiquadFilterNode | null = null;
  private scrollGain: GainNode | null = null;
  private scrollAccum = 0;

  // Reusable noise & IR buffers
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private impulseBuffer: AudioBuffer | null = null;
  private motionSources: AudioScheduledSourceNode[] = [];

  // State & scheduling
  private layers = new Map<WorldId, WorldAudioLayer>();
  private enabled = false;
  private currentWorld: WorldId = 'memory-room';
  private ambientDetailTimer = 0;

  // Throttling timestamps (ms) to keep rapid interactions silky & non-fatiguing
  private lastHoverAt = 0;
  private lastBottleHoverAt = 0;
  private lastZoomTickAt = 0;
  private lastOrbitDetentAt = 0;
  private lastScrollTickAt = 0;
  private lastRailHoverTarget: string | null = null;

  // Lightweight live metrics & callback for subtle UI energy reaction
  private foleyEventsTriggered = 0;
  private lastFoleyName = 'none';
  private onEnergyPulse?: (strength: number) => void;

  public setEnergyCallback(cb: (strength: number) => void): void {
    this.onEnergyPulse = cb;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): boolean {
    if (this.ctx) return true;
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // 1. Pre-build shared stereo buffers once
    this.pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx, 4.0);
    this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.0);
    this.impulseBuffer = this.createArchitecturalImpulse(ctx, 1.85);

    // 2. Mastering chain: masterPre -> gentle studio limiter/compressor -> masterGain -> analyser -> destination
    this.masterPre = ctx.createGain();
    this.masterPre.gain.value = 1.0;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4.2;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyserData = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));

    this.masterPre.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // 3. Spatial Ambient Bus
    this.ambientPanner = ctx.createStereoPanner();
    this.ambientPanner.connect(this.masterPre);

    // 4. Dry Foley Bus + Architectural Convolution Reverb Bus
    this.foleyBus = ctx.createGain();
    this.foleyBus.gain.value = 1.0;
    this.foleyBus.connect(this.masterPre);

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.72;
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.impulseBuffer;
    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = WORLD_REVERB_WET[this.currentWorld];
    this.reverbSend.connect(this.convolver);
    this.convolver.connect(this.reverbReturn);
    this.reverbReturn.connect(this.masterPre);

    // 5. Continuous Motion-Linked Audio Bus (permanently routed at gain 0 until movement occurs)
    this.setupMotionBus(ctx);

    // 6. Subtle world-tailored micro-detail scheduler (fireplace crackles, jazz bass, sea shimmer, etc.)
    this.startAmbientDetailScheduler();

    return true;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
        b6 = white * 0.115926;
      }
      // Crossfade loop seam (first/last 1024 samples) for zero loop clicks
      const fade = Math.min(1024, Math.floor(len / 8));
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[i] = data[i] * t + data[len - fade + i] * (1 - t);
      }
    }
    return buf;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.36;
      }
    }
    return buf;
  }

  /**
   * Algorithmic stereo impulse response simulating a warm stone & timber architectural hall
   * with smooth early reflections and progressive high-frequency damping.
   */
  private createArchitecturalImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    const preDelay = Math.floor(sr * 0.016);

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lpState = 0;
      for (let i = preDelay; i < len; i++) {
        const norm = (i - preDelay) / (len - preDelay);
        const env = Math.pow(1 - norm, 2.9);
        const white = Math.random() * 2 - 1;
        // Progressive warm low-pass absorption so tail never hisses
        const alpha = 0.34 - norm * 0.24;
        lpState += alpha * (white - lpState);
        data[i] = lpState * env * 0.42;
      }
      // Subtle early architectural reflections (distinct L/R timing for stereo width)
      const taps = ch === 0 ? [0.022, 0.041, 0.068, 0.095] : [0.027, 0.049, 0.074, 0.104];
      taps.forEach((sec, idx) => {
        const sample = Math.floor(sec * sr);
        if (sample < len) {
          data[sample] += (idx % 2 === 0 ? 1 : -1) * (0.22 / (idx + 1));
        }
      });
    }
    return buf;
  }

  private setupMotionBus(ctx: AudioContext): void {
    // 1. Camera dolly / pan silk air movement bed
    const camSrc = this.makeLoopingPinkNoise();
    this.camAirFilter = ctx.createBiquadFilter();
    this.camAirFilter.type = 'bandpass';
    this.camAirFilter.frequency.value = 320;
    this.camAirFilter.Q.value = 1.25;
    this.camAirGain = ctx.createGain();
    this.camAirGain.gain.value = 0;
    this.camAirPanner = ctx.createStereoPanner();
    camSrc
      .connect(this.camAirFilter)
      .connect(this.camAirGain)
      .connect(this.camAirPanner)
      .connect(this.masterPre!);
    const camAirWet = ctx.createGain();
    camAirWet.gain.value = 0.28;
    this.camAirGain.connect(camAirWet).connect(this.reverbSend!);

    // 2. Reveal 3D bottle orbit turntable velvet/crystal friction bed
    const orbitSrc = this.makeLoopingPinkNoise();
    this.orbitFilter = ctx.createBiquadFilter();
    this.orbitFilter.type = 'bandpass';
    this.orbitFilter.frequency.value = 540;
    this.orbitFilter.Q.value = 2.1;
    this.orbitGain = ctx.createGain();
    this.orbitGain.gain.value = 0;
    this.orbitPanner = ctx.createStereoPanner();
    orbitSrc
      .connect(this.orbitFilter)
      .connect(this.orbitGain)
      .connect(this.orbitPanner)
      .connect(this.masterPre!);

    // 3. Ultra-delicate pointer parallax silk-air presence
    const ptrSrc = this.makeLoopingWhiteNoise();
    this.pointerFilter = ctx.createBiquadFilter();
    this.pointerFilter.type = 'bandpass';
    this.pointerFilter.frequency.value = 1480;
    this.pointerFilter.Q.value = 1.8;
    this.pointerGain = ctx.createGain();
    this.pointerGain.gain.value = 0;
    this.pointerPanner = ctx.createStereoPanner();
    ptrSrc
      .connect(this.pointerFilter)
      .connect(this.pointerGain)
      .connect(this.pointerPanner)
      .connect(this.masterPre!);

    // 4. Collection / About smooth editorial scroll archival-paper glide bed
    const scrSrc = this.makeLoopingWhiteNoise();
    this.scrollFilter = ctx.createBiquadFilter();
    this.scrollFilter.type = 'bandpass';
    this.scrollFilter.frequency.value = 1150;
    this.scrollFilter.Q.value = 1.6;
    this.scrollGain = ctx.createGain();
    this.scrollGain.gain.value = 0;
    scrSrc.connect(this.scrollFilter).connect(this.scrollGain).connect(this.masterPre!);

    this.motionSources.push(camSrc, orbitSrc, ptrSrc, scrSrc);
  }

  private recordFoley(name: string, pulseStrength = 0.45): void {
    this.foleyEventsTriggered++;
    this.lastFoleyName = name;
    this.onEnergyPulse?.(pulseStrength);
  }

  /**
   * Connects a foley node to both dry bus and optional architectural reverb send,
   * optionally stereo-panned from a normalized screen X coordinate [-1, 1].
   */
  private routeFoley(node: AudioNode, reverbAmount = 0.25, pan = 0): void {
    if (!this.ctx || !this.foleyBus) return;
    let out: AudioNode = node;
    if (Math.abs(pan) > 0.02) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      node.connect(panner);
      out = panner;
    }
    out.connect(this.foleyBus);
    if (reverbAmount > 0.005 && this.reverbSend) {
      const wet = this.ctx.createGain();
      wet.gain.value = reverbAmount;
      out.connect(wet);
      wet.connect(this.reverbSend);
    }
  }

  private screenXToPan(screenX?: number): number {
    if (screenX === undefined || !Number.isFinite(screenX)) return 0;
    const w = Math.max(1, window.innerWidth);
    return Math.max(-0.55, Math.min(0.55, ((screenX / w) * 2 - 1) * 0.55));
  }

  /* ==========================================================================
     PUBLIC LIFECYCLE & WORLD CONTROLS
     ========================================================================== */

  public async toggle(): Promise<boolean> {
    if (!this.enabled) {
      await this.enable();
    } else {
      this.disable();
    }
    return this.enabled;
  }

  public async enable(): Promise<void> {
    if (!this.ensureContext() || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(0.42, now + 0.55);

    this.activateWorldLayer(this.currentWorld);
    this.playToggleSound(true);
  }

  public disable(): void {
    if (!this.enabled) return;
    if (this.ctx && this.masterGain) {
      this.playToggleSound(false);
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0, now + 0.45);
      // Quiet motion buses promptly
      this.camAirGain?.gain.setTargetAtTime(0, now, 0.06);
      this.orbitGain?.gain.setTargetAtTime(0, now, 0.05);
      this.pointerGain?.gain.setTargetAtTime(0, now, 0.05);
      this.scrollGain?.gain.setTargetAtTime(0, now, 0.05);
    }
    this.enabled = false;
  }

  public setWorld(id: WorldId): void {
    this.currentWorld = id;
    if (!this.enabled || !this.ctx) return;
    this.activateWorldLayer(id);
    if (this.reverbReturn) {
      this.reverbReturn.gain.setTargetAtTime(WORLD_REVERB_WET[id], this.ctx.currentTime, 0.6);
    }
  }

  private activateWorldLayer(id: WorldId): void {
    if (!this.ctx || !this.masterPre) return;
    const now = this.ctx.currentTime;

    this.layers.forEach((layer, layerId) => {
      if (layerId !== id) {
        layer.gain.gain.cancelScheduledValues(now);
        layer.gain.gain.setValueAtTime(layer.gain.gain.value, now);
        layer.gain.gain.linearRampToValueAtTime(0, now + 1.85);
      }
    });

    let target = this.layers.get(id);
    if (!target) {
      target = this.buildLayer(id);
      this.layers.set(id, target);
    }

    target.gain.gain.cancelScheduledValues(now);
    target.gain.gain.setValueAtTime(target.gain.gain.value, now);
    target.gain.gain.linearRampToValueAtTime(1, now + 1.85);
  }

  private makeLoopingPinkNoise(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.pinkNoiseBuffer!;
    src.loop = true;
    src.start();
    return src;
  }

  private makeLoopingWhiteNoise(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.whiteNoiseBuffer!;
    src.loop = true;
    src.start();
    return src;
  }

  /* ==========================================================================
     5 ARCHITECTURAL WORLD SOUNDSCAPES
     ========================================================================== */

  private buildLayer(id: WorldId): WorldAudioLayer {
    const ctx = this.ctx!;
    const layerGain = ctx.createGain();
    layerGain.gain.value = 0;
    layerGain.connect(this.ambientPanner ?? this.masterPre!);
    const nodes: AudioNode[] = [layerGain];
    const sources: AudioScheduledSourceNode[] = [];

    if (id === 'memory-room') {
      // Vast concrete museum stillness + slow high gallery air + serene E2/B2 architectural room tone
      const roomNoise = this.makeLoopingPinkNoise();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 230;
      const ng = ctx.createGain();
      ng.gain.value = 0.44;
      roomNoise.connect(lp).connect(ng).connect(layerGain);

      const hallAir = this.makeLoopingWhiteNoise();
      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.value = 1720;
      airBp.Q.value = 2.4;
      const airG = ctx.createGain();
      airG.gain.value = 0.012;
      const airLfo = ctx.createOscillator();
      airLfo.frequency.value = 0.07;
      const airLfoG = ctx.createGain();
      airLfoG.gain.value = 0.006;
      airLfo.connect(airLfoG).connect(airG.gain);
      airLfo.start();
      hallAir.connect(airBp).connect(airG).connect(layerGain);

      // Subtle architectural fifth resonance (E2 + B2)
      const freqs = [82.41, 123.47];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const og = ctx.createGain();
        og.gain.value = idx === 0 ? 0.026 : 0.012;
        osc.connect(og).connect(layerGain);
        osc.start();
        sources.push(osc);
        nodes.push(og);
      });

      sources.push(roomNoise, hallAir, airLfo);
      nodes.push(lp, ng, airBp, airG, airLfoG);
    } else if (id === 'fireplace') {
      // Deep Chamonix hearth fire bed with organic flame-flicker LFO + mid flame tongue + alpine window wind
      const fireBed = this.makeLoopingPinkNoise();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 175;
      const fg = ctx.createGain();
      fg.gain.value = 0.85;

      const flickerLfo = ctx.createOscillator();
      flickerLfo.frequency.value = 0.62;
      const flickerCut = ctx.createGain();
      flickerCut.gain.value = 42;
      flickerLfo.connect(flickerCut).connect(lp.frequency);
      flickerLfo.start();

      const firePan = ctx.createStereoPanner();
      firePan.pan.value = -0.26; // Hearth sits left of the bottle
      fireBed.connect(lp).connect(fg).connect(firePan).connect(layerGain);

      // Warm flame tongue mid-flutter
      const tongue = this.makeLoopingPinkNoise();
      const tBp = ctx.createBiquadFilter();
      tBp.type = 'bandpass';
      tBp.frequency.value = 620;
      tBp.Q.value = 1.4;
      const tg = ctx.createGain();
      tg.gain.value = 0.14;
      tongue.connect(tBp).connect(tg).connect(firePan);

      // Alpine winter blizzard wind muted outside the right window
      const wind = this.makeLoopingPinkNoise();
      const wBp = ctx.createBiquadFilter();
      wBp.type = 'bandpass';
      wBp.frequency.value = 490;
      wBp.Q.value = 2.8;
      const wg = ctx.createGain();
      wg.gain.value = 0.13;
      const windLfo = ctx.createOscillator();
      windLfo.frequency.value = 0.13;
      const windLfoG = ctx.createGain();
      windLfoG.gain.value = 170;
      windLfo.connect(windLfoG).connect(wBp.frequency);
      windLfo.start();
      const windPan = ctx.createStereoPanner();
      windPan.pan.value = 0.34;
      wind.connect(wBp).connect(wg).connect(windPan).connect(layerGain);

      sources.push(fireBed, flickerLfo, tongue, wind, windLfo);
      nodes.push(lp, fg, flickerCut, firePan, tBp, tg, wBp, wg, windLfoG, windPan);
    } else if (id === 'sailing-day') {
      // Wide stereo dual-wave Aegean surf (L/R independent wave cycles) + sun-warmed coastal breeze
      const waveConfigs = [
        { pan: -0.52, rate: 0.115, baseCut: 360, cutDepth: 240, baseGain: 0.42, gainDepth: 0.18 },
        { pan: 0.52, rate: 0.148, baseCut: 410, cutDepth: 250, baseGain: 0.4, gainDepth: 0.18 },
      ];
      for (const cfg of waveConfigs) {
        const surf = this.makeLoopingPinkNoise();
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = cfg.baseCut;
        const sg = ctx.createGain();
        sg.gain.value = cfg.baseGain;
        const pan = ctx.createStereoPanner();
        pan.pan.value = cfg.pan;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = cfg.rate;
        const cDepth = ctx.createGain();
        cDepth.gain.value = cfg.cutDepth;
        const aDepth = ctx.createGain();
        aDepth.gain.value = cfg.gainDepth;
        lfo.connect(cDepth).connect(lp.frequency);
        lfo.connect(aDepth).connect(sg.gain);
        lfo.start();

        surf.connect(lp).connect(sg).connect(pan).connect(layerGain);
        sources.push(surf, lfo);
        nodes.push(lp, sg, pan, cDepth, aDepth);
      }

      // Open sunlight sea-spray air shimmer
      const spray = this.makeLoopingWhiteNoise();
      const spBp = ctx.createBiquadFilter();
      spBp.type = 'bandpass';
      spBp.frequency.value = 1650;
      spBp.Q.value = 1.3;
      const spG = ctx.createGain();
      spG.gain.value = 0.022;
      spray.connect(spBp).connect(spG).connect(layerGain);
      sources.push(spray);
      nodes.push(spBp, spG);
    } else if (id === 'jazz-club') {
      // Intimate velvet Brooklyn club room + midnight Fmaj9 Rhodes pad + whisper vinyl sheen
      const room = this.makeLoopingPinkNoise();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 290;
      bp.Q.value = 0.75;
      const rg = ctx.createGain();
      rg.gain.value = 0.34;
      room.connect(bp).connect(rg).connect(layerGain);
      sources.push(room);
      nodes.push(bp, rg);

      // Warm Fmaj9 muted lounge voicing (F2, C3, E3, G3, A3)
      const freqs = [87.31, 130.81, 164.81, 196.0, 220.0];
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 350;
      const padGain = ctx.createGain();
      padGain.gain.value = 0.028;
      padFilter.connect(padGain).connect(layerGain);
      if (this.reverbSend) {
        // Connect AFTER layerGain so crossfading out of Jazz Club fully mutes its reverb send too!
        const jazzWet = ctx.createGain();
        jazzWet.gain.value = 0.24;
        layerGain.connect(jazzWet).connect(this.reverbSend);
        nodes.push(jazzWet);
      }
      nodes.push(padFilter, padGain);

      const tremolo = ctx.createOscillator();
      tremolo.frequency.value = 0.21;
      const tremDepth = ctx.createGain();
      tremDepth.gain.value = 0.011;
      tremolo.connect(tremDepth).connect(padGain.gain);
      tremolo.start();
      sources.push(tremolo);
      nodes.push(tremDepth);

      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (Math.random() - 0.5) * 6.5;
        osc.connect(padFilter);
        osc.start();
        sources.push(osc);
      }
    } else if (id === 'lazy-sunday') {
      // Open Florentine window morning breeze + soft sheer-linen curtain rustle + sunlit A-E-B wash
      const breeze = this.makeLoopingPinkNoise();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 720;
      bp.Q.value = 0.95;
      const bg = ctx.createGain();
      bg.gain.value = 0.16;
      const bLfo = ctx.createOscillator();
      bLfo.frequency.value = 0.11;
      const bLfoG = ctx.createGain();
      bLfoG.gain.value = 220;
      bLfo.connect(bLfoG).connect(bp.frequency);
      bLfo.start();
      breeze.connect(bp).connect(bg).connect(layerGain);

      // Gentle breathing sheer-linen curtain rustle
      const linen = this.makeLoopingWhiteNoise();
      const lBp = ctx.createBiquadFilter();
      lBp.type = 'bandpass';
      lBp.frequency.value = 2350;
      lBp.Q.value = 1.9;
      const lg = ctx.createGain();
      lg.gain.value = 0.012;
      const lLfo = ctx.createOscillator();
      lLfo.frequency.value = 0.17;
      const lLfoG = ctx.createGain();
      lLfoG.gain.value = 0.009;
      lLfo.connect(lLfoG).connect(lg.gain);
      lLfo.start();
      const lPan = ctx.createStereoPanner();
      lPan.pan.value = 0.3;
      linen.connect(lBp).connect(lg).connect(lPan).connect(layerGain);

      // Sunlit major-ninth whisper shimmer
      for (const [freq, amp] of [
        [220.0, 0.011],
        [329.63, 0.0085],
        [493.88, 0.0045],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const og = ctx.createGain();
        og.gain.value = amp;
        osc.connect(og).connect(layerGain);
        osc.start();
        sources.push(osc);
        nodes.push(og);
      }

      sources.push(breeze, bLfo, linen, lLfo);
      nodes.push(bp, bg, bLfoG, lBp, lg, lLfoG, lPan);
    }

    return {
      gain: layerGain,
      stop: () => {
        sources.forEach((s) => {
          try {
            s.stop();
          } catch {
            /* already stopped */
          }
        });
        nodes.forEach((n) => n.disconnect());
      },
    };
  }

  /**
   * Single clean stochastic scheduler adding living organic environmental micro-events
   * specific to whichever world is currently active.
   */
  private startAmbientDetailScheduler(): void {
    if (this.ambientDetailTimer) window.clearInterval(this.ambientDetailTimer);
    let jazzBassIdx = 0;
    const jazzBassNotes = [87.31, 98.0, 110.0, 130.81, 146.83, 130.81, 110.0, 98.0];

    this.ambientDetailTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.whiteNoiseBuffer || document.visibilityState !== 'visible') {
        return;
      }
      const w = this.currentWorld;

      if (w === 'fireplace') {
        // Organic split-birch crackles & rare cedar ember pops (panned slightly left toward hearth)
        if (Math.random() < 0.56) {
          this.spawnFireplaceCrackle(Math.random() < 0.22);
        }
      } else if (w === 'jazz-club') {
        // Sparse late-night muted upright-bass walking plucks & rare crystal tumbler ice clink
        const r = Math.random();
        if (r < 0.11) {
          const note = jazzBassNotes[jazzBassIdx % jazzBassNotes.length];
          jazzBassIdx++;
          this.spawnJazzBassPluck(note);
        } else if (r > 0.965) {
          this.spawnCrystalIceClink(0.32, 0.55);
        }
      } else if (w === 'sailing-day') {
        // Rare distant sailboat rigging chime or coastal spray shimmer
        if (Math.random() < 0.045) {
          this.spawnGlassShimmer(1174.66 + Math.random() * 240, 0.011, 1.35, 0.42, 0.55);
        }
      } else if (w === 'lazy-sunday') {
        // Rare soft linen billow harmonic breath
        if (Math.random() < 0.05) {
          this.spawnGlassShimmer(880 + Math.random() * 140, 0.0085, 1.4, 0.35, 0.6);
        }
      } else if (w === 'memory-room') {
        // Rare vast museum gallery light-shaft acoustic harmonic
        if (Math.random() < 0.032) {
          this.spawnGlassShimmer(659.25, 0.0075, 1.8, (Math.random() - 0.5) * 0.4, 0.72);
        }
      }
    }, 220);
  }

  private spawnFireplaceCrackle(deepLogPop: boolean): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer!;
    const offset = Math.random() * 1.4;
    const dur = deepLogPop ? 0.032 + Math.random() * 0.02 : 0.012 + Math.random() * 0.018;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = deepLogPop ? 520 + Math.random() * 480 : 1900 + Math.random() * 2800;
    bp.Q.value = deepLogPop ? 2.4 : 1.5;

    const g = ctx.createGain();
    const amp = deepLogPop ? 0.095 + Math.random() * 0.07 : 0.048 + Math.random() * 0.08;
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(bp).connect(g);
    this.routeFoley(g, 0.16, -0.32 + (Math.random() - 0.5) * 0.18);
    src.start(now, offset, dur + 0.005);
  }

  private spawnJazzBassPluck(freq: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.992, now + 0.75);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.75);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.052, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    osc.connect(lp).connect(g);
    this.routeFoley(g, 0.25, -0.25);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  private spawnCrystalIceClink(pan = 0.28, scale = 1.0): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const partials = [
      { f: 2480, a: 0.022 * scale, d: 0.26 },
      { f: 3820, a: 0.014 * scale, d: 0.19 },
      { f: 5210, a: 0.007 * scale, d: 0.11 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = p.f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.a, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
      osc.connect(g);
      this.routeFoley(g, 0.35, pan);
      osc.start(now);
      osc.stop(now + p.d + 0.02);
    }
  }

  private spawnGlassShimmer(
    baseFreq: number,
    peakGain: number,
    duration: number,
    pan: number,
    reverbAmt: number
  ): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const ratios = [1, 1.5, 2.02];
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = baseFreq * r;
      const g = ctx.createGain();
      const amp = peakGain / (idx + 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.06 + idx * 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration * (1 - idx * 0.15));
      osc.connect(g);
      this.routeFoley(g, reverbAmt, pan);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    });
  }

  /* ==========================================================================
     CONTINUOUS MOTION-LINKED AUDIO BUS (CALLED SMOOTHLY EVERY FRAME)
     ========================================================================== */

  public setSpatialBalance(pan: number): void {
    if (!this.enabled || !this.ctx || !this.ambientPanner) return;
    const clamped = Math.max(-0.45, Math.min(0.45, pan));
    this.ambientPanner.pan.setTargetAtTime(clamped, this.ctx.currentTime, 0.18);
  }

  /**
   * Real-time continuous physical sound for EVERY spatial motion:
   * - Camera dolly / pan / arrival / POI glide -> silky air-movement bed
   * - Reveal bottle drag rotation -> weighted crystal turntable friction + precision angular detents
   * - Desktop cursor sweep -> whisper-light linen parallax presence
   * - Collection / About smooth scroll -> archival cotton-paper glide bed + soft scroll notches
   */
  public updateMotionAudio(m: MotionAudioMetrics): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Camera dolly / pan / parallax air bed
    if (this.camAirGain && this.camAirFilter && this.camAirPanner) {
      // Subtract micro idle noise floor so resting stillness stays completely quiet
      const activeCamSpeed = Math.max(0, m.camSpeed - 0.045);
      const targetCamGain = Math.min(0.11, activeCamSpeed * 0.095);
      const targetCamCut = 260 + Math.min(820, activeCamSpeed * 640);
      this.camAirGain.gain.setTargetAtTime(targetCamGain, now, 0.09);
      this.camAirFilter.frequency.setTargetAtTime(targetCamCut, now, 0.1);
      this.camAirPanner.pan.setTargetAtTime(
        Math.max(-0.55, Math.min(0.55, m.camPanX * 0.25)),
        now,
        0.12
      );
    }

    // 2. Reveal 3D bottle turntable orbit friction + angular precision detents
    if (this.orbitGain && this.orbitFilter && this.orbitPanner) {
      const activeOrbit = m.isReveal ? Math.max(0, m.orbitVel - 0.03) : 0;
      const targetOrbitGain = m.orbitDragging
        ? Math.min(0.14, activeOrbit * 0.068)
        : Math.min(0.055, activeOrbit * 0.032);
      const targetOrbitCut = 380 + Math.min(1150, activeOrbit * 380);
      this.orbitGain.gain.setTargetAtTime(targetOrbitGain, now, 0.055);
      this.orbitFilter.frequency.setTargetAtTime(targetOrbitCut, now, 0.065);
      this.orbitPanner.pan.setTargetAtTime(
        Math.max(-0.45, Math.min(0.45, Math.sign(m.orbitAngleDelta) * Math.min(0.4, activeOrbit * 0.15))),
        now,
        0.08
      );

      if (m.isReveal && m.orbitDragging) {
        this.orbitAngleAccum += Math.abs(m.orbitAngleDelta);
        if (this.orbitAngleAccum >= 0.24) {
          this.orbitAngleAccum = 0;
          const perfNow = performance.now();
          if (perfNow - this.lastOrbitDetentAt > 58) {
            this.lastOrbitDetentAt = perfNow;
            this.playOrbitMicroDetent(m.orbitAngleDelta >= 0 ? 1 : -1);
          }
        }
      } else {
        this.orbitAngleAccum *= 0.85;
      }
    }

    // 3. Cursor parallax micro-silk air response
    if (this.pointerGain && this.pointerFilter && this.pointerPanner) {
      const pSpeed = Math.max(0, m.pointerVel - 0.18);
      const targetPtrGain = Math.min(0.022, pSpeed * 0.0085);
      const targetPtrCut = 1250 + Math.min(1400, pSpeed * 420);
      this.pointerGain.gain.setTargetAtTime(targetPtrGain, now, 0.07);
      this.pointerFilter.frequency.setTargetAtTime(targetPtrCut, now, 0.08);
      this.pointerPanner.pan.setTargetAtTime(
        Math.max(-0.5, Math.min(0.5, m.pointerX * 0.45)),
        now,
        0.08
      );
    }

    // 4. Overlay editorial smooth-scroll cotton-paper glide
    if (this.scrollGain && this.scrollFilter) {
      const sSpeed = Math.max(0, Math.abs(m.scrollVel) - 0.6);
      const targetScrollGain = Math.min(0.045, sSpeed * 0.0014);
      const targetScrollCut = 960 + Math.min(1600, sSpeed * 32);
      this.scrollGain.gain.setTargetAtTime(targetScrollGain, now, 0.06);
      this.scrollFilter.frequency.setTargetAtTime(targetScrollCut, now, 0.07);

      if (sSpeed > 4) {
        this.scrollAccum += sSpeed;
        if (this.scrollAccum > 260) {
          this.scrollAccum = 0;
          const perfNow = performance.now();
          if (perfNow - this.lastScrollTickAt > 95) {
            this.lastScrollTickAt = perfNow;
            this.playPaperBrush(m.scrollVel > 0 ? 1 : -1);
          }
        }
      } else {
        this.scrollAccum *= 0.85;
      }
    }
  }

  private playOrbitMicroDetent(dir: 1 | -1): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f0 = dir > 0 ? 1040 : 920;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, now + 0.026);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.015, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(g);
    this.routeFoley(g, 0.18, dir * 0.22);
    osc.start(now);
    osc.stop(now + 0.04);
    this.recordFoley('orbit-detent', 0.25);
  }

  private playPaperBrush(dir: 1 | -1): void {
    if (!this.ctx || !this.whiteNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(dir > 0 ? 1680 : 1380, now);
    bp.Q.value = 1.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.022, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    src.connect(bp).connect(g);
    this.routeFoley(g, 0.14, 0);
    src.start(now, Math.random() * 1.2, 0.07);
    this.recordFoley('scroll-paper', 0.2);
  }

  /* ==========================================================================
     BESPOKE LUXURY TACTILE FOLEY PALETTE
     ========================================================================== */

  /**
   * Activation / deactivation chord when toggling Sound ON / OFF.
   */
  public playToggleSound(on: boolean): void {
    if (!this.ctx || !this.foleyBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = on ? [329.63, 493.88, 659.25] : [493.88, 329.63];

    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const start = now + idx * (on ? 0.055 : 0.045);
      const dur = on ? 0.95 : 0.34;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(on ? 0.032 / (idx * 0.4 + 1) : 0.024, start + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g);
      this.routeFoley(g, on ? 0.48 : 0.2, (idx - 1) * 0.18);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    });
    this.recordFoley(on ? 'sound-on' : 'sound-off', on ? 0.8 : 0.3);
  }

  /**
   * Refined, throttled hover foley differentiated by material/control role.
   */
  public playHover(kind: HoverFoleyKind, screenX?: number, railWorldId?: WorldId): void {
    if (!this.enabled || !this.ctx || !this.whiteNoiseBuffer) return;
    const perfNow = performance.now();

    if (kind === 'bottle') {
      if (perfNow - this.lastBottleHoverAt < 260) return;
      this.lastBottleHoverAt = perfNow;
      // Crystal apothecary glass rim halo shimmer
      this.spawnGlassShimmer(1318.5, 0.019, 0.56, this.screenXToPan(screenX), 0.52);
      this.recordFoley('hover-bottle', 0.5);
      return;
    }

    if (kind === 'rail' && railWorldId) {
      if (this.lastRailHoverTarget === railWorldId && perfNow - this.lastHoverAt < 220) return;
      this.lastRailHoverTarget = railWorldId;
    } else {
      this.lastRailHoverTarget = null;
    }

    if (perfNow - this.lastHoverAt < 48) return;
    this.lastHoverAt = perfNow;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = this.screenXToPan(screenX);

    if (kind === 'rail') {
      // Architectural glass marimba note tuned to the hovered world's musical root!
      const root = WORLD_ROOT_FREQ[railWorldId ?? 'memory-room'] * 2;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(root, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.022, now + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(g);
      this.routeFoley(g, 0.36, pan);
      osc.start(now);
      osc.stop(now + 0.24);
      this.recordFoley(`hover-rail-${railWorldId ?? 'room'}`, 0.35);
      return;
    }

    if (kind === 'poi') {
      // Luminous museum glass focus ping
      this.spawnGlassShimmer(1174.66, 0.017, 0.32, pan, 0.42);
      this.recordFoley('hover-poi', 0.4);
      return;
    }

    if (kind === 'magnetic') {
      // Warm velvet magnetic pull resonance + crisp subtle tick
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.024, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(g);
      this.routeFoley(g, 0.35, pan);
      osc.start(now);
      osc.stop(now + 0.26);
      this.recordFoley('hover-magnetic', 0.45);
      return;
    }

    if (kind === 'nav' || kind === 'card') {
      // Feather-light cotton cardstock brush
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'nav' ? 2350 : 1280;
      bp.Q.value = kind === 'nav' ? 2.2 : 1.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(kind === 'nav' ? 0.024 : 0.02, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
      src.connect(bp).connect(g);
      this.routeFoley(g, 0.16, pan);
      src.start(now, Math.random() * 1.2, 0.06);
      this.recordFoley(`hover-${kind}`, 0.2);
      return;
    }

    // 'button' & 'preset': crisp damped architectural micro-detent
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startF = kind === 'preset' ? 1120 : 840;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.62, now + 0.032);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.016, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    osc.connect(g);
    this.routeFoley(g, 0.18, pan);
    osc.start(now);
    osc.stop(now + 0.05);
    this.recordFoley(`hover-${kind}`, 0.25);
  }

  /**
   * Semantic click foley tailored to every button & stepper type.
   */
  public playClick(kind: ClickFoleyKind, screenX?: number): void {
    if (!this.enabled || !this.ctx || !this.whiteNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = this.screenXToPan(screenX);

    if (kind === 'primary') {
      // Weighted travertine stone press + refined crystal harmonic confirmation
      const body = ctx.createOscillator();
      body.type = 'sine';
      body.frequency.setValueAtTime(165, now);
      body.frequency.exponentialRampToValueAtTime(72, now + 0.085);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.065, now);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      body.connect(bg);
      this.routeFoley(bg, 0.22, pan);
      body.start(now);
      body.stop(now + 0.13);

      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(784, now);
      chime.frequency.exponentialRampToValueAtTime(1046.5, now + 0.09);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.024, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      chime.connect(cg);
      this.routeFoley(cg, 0.42, pan);
      chime.start(now);
      chime.stop(now + 0.24);
      this.recordFoley('click-primary', 0.65);
      return;
    }

    if (kind === 'volume-30' || kind === 'volume-100') {
      // Physical apothecary bottle weight resonance: lighter bright glass (30ml) vs heavier weighted base (100ml)
      const isHeavy = kind === 'volume-100';
      const baseF = isHeavy ? 640 : 1080;
      this.spawnGlassShimmer(baseF, isHeavy ? 0.028 : 0.022, isHeavy ? 0.38 : 0.28, pan, 0.36);

      if (isHeavy) {
        const thud = ctx.createOscillator();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(190, now);
        thud.frequency.exponentialRampToValueAtTime(88, now + 0.075);
        const tg = ctx.createGain();
        tg.gain.setValueAtTime(0.055, now);
        tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
        thud.connect(tg);
        this.routeFoley(tg, 0.18, pan);
        thud.start(now);
        thud.stop(now + 0.11);
      }
      this.recordFoley(kind, 0.55);
      return;
    }

    if (kind === 'stepper-up' || kind === 'stepper-down') {
      const up = kind === 'stepper-up';
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(up ? 680 : 580, now);
      osc.frequency.exponentialRampToValueAtTime(up ? 960 : 410, now + 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.03, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc.connect(g);
      this.routeFoley(g, 0.22, pan);
      osc.start(now);
      osc.stop(now + 0.075);
      this.recordFoley(kind, 0.4);
      return;
    }

    if (kind === 'remove' || kind === 'close') {
      // Soft descending linen-brush / closure latch
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'close' ? 480 : 390, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.085);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.028, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(g);
      this.routeFoley(g, 0.24, pan);
      osc.start(now);
      osc.stop(now + 0.12);

      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.09);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.026, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      src.connect(bp).connect(ng);
      this.routeFoley(ng, 0.15, pan);
      src.start(now, Math.random() * 1.1, 0.11);
      this.recordFoley(`click-${kind}`, 0.4);
      return;
    }

    // 'secondary' & 'toggle-lite': crisp brushed-metal / stone click
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const f = kind === 'toggle-lite' ? 740 : 620;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.58, now + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.028, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
    osc.connect(g);
    this.routeFoley(g, 0.22, pan);
    osc.start(now);
    osc.stop(now + 0.08);
    this.recordFoley(`click-${kind}`, 0.35);
  }

  /**
   * SIGNATURE HERO FOLEY: Authentic Maison Margiela Replica Perfume Atomizer Spray!
   * 1. Brushed stainless actuator pump mechanical click (0ms)
   * 2. Fine pressurized mist burst (`psssht`, 14ms–310ms)
   * 3. Warm luxury crystal approval resonance blooming into gallery reverb
   */
  public playAtomizerSpray(screenX?: number): void {
    if (!this.enabled || !this.ctx || !this.whiteNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = this.screenXToPan(screenX);

    // 1. Metallic stainless pump actuator press click
    const pump = ctx.createOscillator();
    pump.type = 'triangle';
    pump.frequency.setValueAtTime(2450, now);
    pump.frequency.exponentialRampToValueAtTime(680, now + 0.018);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.052, now);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
    pump.connect(pg);
    this.routeFoley(pg, 0.15, pan);
    pump.start(now);
    pump.stop(now + 0.03);

    // 2. Pressurized fine perfume atomizer mist ("psssshht")
    const mist = ctx.createBufferSource();
    mist.buffer = this.whiteNoiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now + 0.012);
    hp.frequency.exponentialRampToValueAtTime(3400, now + 0.26);

    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 5400;
    peak.Q.value = 1.1;
    peak.gain.value = 5.5;

    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, now + 0.012);
    mg.gain.linearRampToValueAtTime(0.16, now + 0.036);
    mg.gain.exponentialRampToValueAtTime(0.045, now + 0.14);
    mg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    mist.connect(hp).connect(peak).connect(mg);
    this.routeFoley(mg, 0.36, pan);
    mist.start(now + 0.012, Math.random() * 0.8, 0.36);

    // 3. Subtle luxury crystal glass confirmation bloom
    this.spawnGlassShimmer(880, 0.026, 0.85, pan, 0.55);
    this.recordFoley('atomizer-spray', 1.0);
  }

  /**
   * Tactile linen / boutique drawer slide foley (Shopping Bag drawer & Mobile Menu).
   */
  public playDrawerSlide(open: boolean): void {
    if (!this.enabled || !this.ctx || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.5;
    bp.frequency.setValueAtTime(open ? 280 : 820, now);
    bp.frequency.exponentialRampToValueAtTime(open ? 880 : 240, now + 0.28);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    src.connect(bp).connect(g);
    this.routeFoley(g, 0.25, open ? 0.32 : 0.18);
    src.start(now, Math.random() * 1.5, 0.36);

    // Cushioned wooden/velvet stop detent
    const stopOsc = ctx.createOscillator();
    stopOsc.type = 'sine';
    const stopAt = now + 0.22;
    stopOsc.frequency.setValueAtTime(open ? 240 : 180, stopAt);
    stopOsc.frequency.exponentialRampToValueAtTime(95, stopAt + 0.065);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.032, stopAt);
    sg.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.08);
    stopOsc.connect(sg);
    this.routeFoley(sg, 0.2, 0.25);
    stopOsc.start(stopAt);
    stopOsc.stop(stopAt + 0.09);

    this.recordFoley(open ? 'drawer-open' : 'drawer-close', 0.6);
  }

  /**
   * Editorial gallery curtain shift for Collection & About overlays.
   */
  public playOverlayShift(open: boolean): void {
    if (!this.enabled || !this.ctx || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(open ? 240 : 720, now);
    bp.frequency.exponentialRampToValueAtTime(open ? 780 : 220, now + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.095, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    src.connect(bp).connect(g);
    this.routeFoley(g, 0.38, 0);
    src.start(now, Math.random() * 1.5, 0.5);

    this.spawnGlassShimmer(open ? 440 : 329.63, 0.018, 0.65, 0, 0.48);
    this.recordFoley(open ? 'overlay-open' : 'overlay-close', 0.65);
  }

  /**
   * Bespoke macro camera preset foley inside THE REVEAL.
   */
  public playCameraPreset(preset: RevealPresetId): void {
    if (!this.enabled || !this.ctx || !this.whiteNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (preset === 'silhouette') {
      // Wide architectural lens breath + serene crystal fifth
      this.spawnGlassShimmer(523.25, 0.022, 0.72, 0, 0.5);
    } else if (preset === 'label') {
      // Tactile woven cotton paper brush + crisp optical focus lock
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100, now);
      bp.frequency.exponentialRampToValueAtTime(1200, now + 0.12);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.055, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      src.connect(bp).connect(ng);
      this.routeFoley(ng, 0.2, 0);
      src.start(now, Math.random() * 0.8, 0.16);
      this.playClick('secondary');
    } else if (preset === 'neck') {
      // Braided cotton cord & brushed chrome mechanical precision focus
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.026, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(g);
      this.routeFoley(g, 0.32, 0.12);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (preset === 'liquid') {
      // Warm amber fluid crystal resonance
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(293.66, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.34);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      osc.connect(g);
      this.routeFoley(g, 0.45, -0.14);
      osc.start(now);
      osc.stop(now + 0.6);
    }

    // Subtle motorized cinema-lens glide whoosh shared across all 4 presets
    if (this.pinkNoiseBuffer) {
      const air = ctx.createBufferSource();
      air.buffer = this.pinkNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, now);
      bp.frequency.exponentialRampToValueAtTime(760, now + 0.38);
      bp.frequency.exponentialRampToValueAtTime(280, now + 0.78);
      const ag = ctx.createGain();
      ag.gain.setValueAtTime(0.0001, now);
      ag.gain.linearRampToValueAtTime(0.065, now + 0.25);
      ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      air.connect(bp).connect(ag);
      this.routeFoley(ag, 0.25, 0);
      air.start(now, Math.random() * 1.5, 0.85);
    }
    this.recordFoley(`preset-${preset}`, 0.6);
  }

  /**
   * Precision optical lens focus-ring click when zooming the bottle in Reveal mode.
   */
  public playZoomTick(direction: 'in' | 'out'): void {
    if (!this.enabled || !this.ctx) return;
    const perfNow = performance.now();
    if (perfNow - this.lastZoomTickAt < 56) return;
    this.lastZoomTickAt = perfNow;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const fStart = direction === 'in' ? 1160 : 880;
    const fEnd = direction === 'in' ? 1420 : 640;
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(fEnd, now + 0.03);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(g);
    this.routeFoley(g, 0.22, direction === 'in' ? 0.08 : -0.08);
    osc.start(now);
    osc.stop(now + 0.055);
    this.recordFoley(`zoom-${direction}`, 0.35);
  }

  /**
   * Soft tactile glass touch onset / release when grabbing the 3D bottle in Reveal.
   */
  public playRevealDrag(start: boolean): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(start ? 520 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(start ? 660 : 300, now + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(start ? 0.018 : 0.013, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g);
    this.routeFoley(g, 0.24, 0);
    osc.start(now);
    osc.stop(now + 0.075);
    this.recordFoley(start ? 'drag-start' : 'drag-end', 0.3);
  }

  /**
   * Tailored optical glide + object-specific acoustic cue when focusing/leaving a 3D Spatial POI!
   */
  public playPoiGlide(entering: boolean, poiId?: string, screenX?: number): void {
    if (!this.enabled || !this.ctx || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = this.screenXToPan(screenX);

    // 1. Directional optical camera glide whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(entering ? 260 : 680, now);
    bp.frequency.exponentialRampToValueAtTime(entering ? 760 : 240, now + 0.62);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    src.connect(bp).connect(g);
    this.routeFoley(g, 0.32, pan);
    src.start(now, Math.random() * 1.5, 0.78);

    if (!entering) {
      this.spawnGlassShimmer(440, 0.014, 0.42, 0, 0.35);
      this.recordFoley('poi-reset', 0.45);
      return;
    }

    // 2. Material-specific micro-foley for each discoverable 3D artifact!
    switch (poiId) {
      case 'jc-tumbler':
        this.spawnCrystalIceClink(pan, 1.35);
        break;
      case 'fp-hearth':
        this.spawnFireplaceCrackle(true);
        window.setTimeout(() => {
          if (this.enabled && this.ctx) this.spawnFireplaceCrackle(false);
        }, 120);
        break;
      case 'ls-espresso':
        // Warm hand-thrown bisque porcelain cup resonance
        this.spawnGlassShimmer(1520, 0.022, 0.36, pan, 0.38);
        break;
      case 'sd-pebbles':
      case 'mr-plinth': {
        // Hollow honed travertine / limestone mineral tap
        const stone = ctx.createOscillator();
        stone.type = 'sine';
        stone.frequency.setValueAtTime(poiId === 'sd-pebbles' ? 820 : 340, now + 0.08);
        stone.frequency.exponentialRampToValueAtTime(poiId === 'sd-pebbles' ? 540 : 180, now + 0.18);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.042, now + 0.08);
        sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        stone.connect(sg);
        this.routeFoley(sg, 0.42, pan);
        stone.start(now + 0.08);
        stone.stop(now + 0.25);
        break;
      }
      case 'ls-linen':
      case 'fp-window': {
        // Sheer linen billow / alpine frost gust
        if (this.whiteNoiseBuffer) {
          const gust = ctx.createBufferSource();
          gust.buffer = this.whiteNoiseBuffer;
          const gb = ctx.createBiquadFilter();
          gb.type = 'bandpass';
          gb.frequency.setValueAtTime(poiId === 'ls-linen' ? 2100 : 1350, now + 0.05);
          gb.Q.value = 1.6;
          const gg = ctx.createGain();
          gg.gain.setValueAtTime(0.0001, now + 0.05);
          gg.gain.linearRampToValueAtTime(0.045, now + 0.24);
          gg.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
          gust.connect(gb).connect(gg);
          this.routeFoley(gg, 0.36, pan);
          gust.start(now + 0.05, Math.random() * 0.8, 0.7);
        }
        break;
      }
      default:
        this.spawnGlassShimmer(880, 0.02, 0.52, pan, 0.48);
        break;
    }

    this.recordFoley(`poi-focus-${poiId ?? 'detail'}`, 0.7);
  }

  /**
   * Synchronized cross-world transition morphing swell bridging `fromWorld` -> `toWorld`.
   */
  public playTransitionSwell(fromWorld: WorldId, toWorld: WorldId): void {
    if (!this.enabled || !this.ctx || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Stereo-sweeping atmospheric wind/veil morph
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.pinkNoiseBuffer;
    whoosh.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.45;
    filter.frequency.setValueAtTime(190, now);
    filter.frequency.exponentialRampToValueAtTime(980, now + 0.92);
    filter.frequency.exponentialRampToValueAtTime(240, now + 2.05);

    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.38, now);
    pan.pan.linearRampToValueAtTime(0.38, now + 1.9);

    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.linearRampToValueAtTime(0.24, now + 0.86);
    wg.gain.exponentialRampToValueAtTime(0.0001, now + 2.08);

    whoosh.connect(filter).connect(wg).connect(pan);
    this.routeFoley(pan, 0.42, 0);
    whoosh.start(now);
    whoosh.stop(now + 2.15);

    // 2. Outgoing -> Incoming harmonic morph interval
    const fromRoot = WORLD_ROOT_FREQ[fromWorld];
    const toRoot = WORLD_ROOT_FREQ[toWorld];

    const glide = ctx.createOscillator();
    glide.type = 'sine';
    glide.frequency.setValueAtTime(fromRoot, now + 0.15);
    glide.frequency.exponentialRampToValueAtTime(toRoot, now + 1.15);
    const gg = ctx.createGain();
    gg.gain.setValueAtTime(0.0001, now + 0.15);
    gg.gain.linearRampToValueAtTime(0.036, now + 0.85);
    gg.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
    glide.connect(gg);
    this.routeFoley(gg, 0.56, 0);
    glide.start(now + 0.15);
    glide.stop(now + 2.45);

    // 3. Incoming world arrival crystal fifth harmonic + elemental materialization accent at midpoint
    const arriveAt = now + 0.85;
    [toRoot * 2, toRoot * 3].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, arriveAt);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, arriveAt);
      cg.gain.linearRampToValueAtTime(idx === 0 ? 0.032 : 0.015, arriveAt + 0.28);
      cg.gain.exponentialRampToValueAtTime(0.0001, arriveAt + 1.85);
      osc.connect(cg);
      this.routeFoley(cg, 0.58, idx === 0 ? -0.18 : 0.18);
      osc.start(arriveAt);
      osc.stop(arriveAt + 1.95);
    });

    // Elemental texture arriving at the exact visual transition seam (~900ms)
    window.setTimeout(() => {
      if (!this.enabled || !this.ctx) return;
      if (toWorld === 'fireplace') {
        this.spawnFireplaceCrackle(true);
        window.setTimeout(() => {
          if (this.enabled && this.ctx) this.spawnFireplaceCrackle(false);
        }, 160);
      } else if (toWorld === 'sailing-day' && this.whiteNoiseBuffer) {
        const t = this.ctx.currentTime;
        const spray = this.ctx.createBufferSource();
        spray.buffer = this.whiteNoiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1400, t);
        bp.frequency.exponentialRampToValueAtTime(2600, t + 0.55);
        bp.Q.value = 1.2;
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.0001, t);
        sg.gain.linearRampToValueAtTime(0.048, t + 0.2);
        sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
        spray.connect(bp).connect(sg);
        this.routeFoley(sg, 0.45, 0.15);
        spray.start(t, Math.random() * 0.8, 0.9);
      } else if (toWorld === 'jazz-club') {
        this.spawnJazzBassPluck(87.31); // Midnight F2 upright bass welcome note
      } else if (toWorld === 'lazy-sunday' && this.whiteNoiseBuffer) {
        const t = this.ctx.currentTime;
        const linen = this.ctx.createBufferSource();
        linen.buffer = this.whiteNoiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2200, t);
        bp.Q.value = 1.8;
        const lg = this.ctx.createGain();
        lg.gain.setValueAtTime(0.0001, t);
        lg.gain.linearRampToValueAtTime(0.036, t + 0.25);
        lg.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
        linen.connect(bp).connect(lg);
        this.routeFoley(lg, 0.42, 0.22);
        linen.start(t, Math.random() * 0.8, 1.0);
      } else if (toWorld === 'memory-room') {
        this.spawnGlassShimmer(440, 0.018, 1.2, 0, 0.62);
      }
    }, 880);

    this.recordFoley(`transition-${fromWorld}-to-${toWorld}`, 1.0);
  }

  /**
   * Synchronized commercial presentation audio for THE REVEAL 4.8s film & exit.
   */
  public playRevealFilmSync(stage: 'start' | 'interactive' | 'exit'): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (stage === 'interactive') {
      // Delicate twin-crystal arrival chime when HUD unveils at t=3.35s
      this.spawnGlassShimmer(659.25, 0.019, 0.9, 0.14, 0.52);
      this.recordFoley('reveal-interactive-chime', 0.55);
      return;
    }

    if (stage === 'exit') {
      // Gentle warm de-focus exhale returning to the surrounding architectural room
      if (this.pinkNoiseBuffer) {
        const air = ctx.createBufferSource();
        air.buffer = this.pinkNoiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(620, now);
        bp.frequency.exponentialRampToValueAtTime(210, now + 0.85);
        const ag = ctx.createGain();
        ag.gain.setValueAtTime(0.0001, now);
        ag.gain.linearRampToValueAtTime(0.09, now + 0.22);
        ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        air.connect(bp).connect(ag);
        this.routeFoley(ag, 0.35, 0);
        air.start(now, Math.random() * 1.2, 0.95);
      }
      this.spawnGlassShimmer(329.63, 0.018, 0.72, 0, 0.45);
      this.recordFoley('reveal-exit', 0.55);
      return;
    }

    // stage === 'start': 4.8s velvet luxury commercial chord + gliding spotlight shimmer
    const intervals = [110, 164.81, 220, 329.63, 493.88, 659.25];
    intervals.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(280, now);
      lp.frequency.linearRampToValueAtTime(1680, now + 1.9);
      lp.frequency.linearRampToValueAtTime(420, now + 4.5);

      const g = ctx.createGain();
      const peak = idx === 0 ? 0.048 : 0.024 / (idx * 0.65 + 0.5);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.95 + idx * 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 4.75);

      osc.connect(lp).connect(g);
      this.routeFoley(g, 0.52, (idx - 2.5) * 0.12);
      osc.start(now);
      osc.stop(now + 4.85);
    });

    // Subtle rising studio spotlight air crane sweep
    if (this.pinkNoiseBuffer) {
      const crane = ctx.createBufferSource();
      crane.buffer = this.pinkNoiseBuffer;
      crane.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(220, now);
      bp.frequency.exponentialRampToValueAtTime(840, now + 2.1);
      bp.frequency.exponentialRampToValueAtTime(290, now + 3.9);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(0.085, now + 1.4);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 4.0);
      crane.connect(bp).connect(cg);
      this.routeFoley(cg, 0.35, 0);
      crane.start(now, 0, 4.1);
    }

    this.recordFoley('reveal-film-start', 1.0);
  }

  /**
   * Backward-compatible alias for Reveal film start.
   */
  public playRevealChord(): void {
    this.playRevealFilmSync('start');
  }

  /**
   * Directional subtle chime for keyboard navigation (Arrow keys / Esc).
   */
  public playKeyboardStep(dir: -1 | 1): void {
    if (!this.enabled || !this.ctx) return;
    this.playClick(dir > 0 ? 'stepper-up' : 'stepper-down', dir > 0 ? window.innerWidth * 0.7 : window.innerWidth * 0.3);
  }

  /**
   * Live audio diagnostics & signal metering (zero console noise, strictly opt-in read).
   */
  public getDiagnostics(): AudioDiagnostics {
    let rms = 0;
    let peak = 0;
    if (this.analyser && this.analyserData && this.ctx && this.ctx.state === 'running') {
      this.analyser.getFloatTimeDomainData(this.analyserData);
      let sumSq = 0;
      for (let i = 0; i < this.analyserData.length; i++) {
        const v = Math.abs(this.analyserData[i]);
        if (v > peak) peak = v;
        sumSq += v * v;
      }
      rms = Math.sqrt(sumSq / this.analyserData.length);
    }

    return {
      enabled: this.enabled,
      contextState: this.ctx ? this.ctx.state : 'uninitialized',
      currentWorld: this.currentWorld,
      hasCompressor: Boolean(this.compressor),
      hasReverb: Boolean(this.convolver),
      hasMotionBus: Boolean(this.camAirGain && this.orbitGain && this.pointerGain && this.scrollGain),
      foleyEventsTriggered: this.foleyEventsTriggered,
      lastFoleyName: this.lastFoleyName,
      motionCamGain: this.camAirGain ? Number(this.camAirGain.gain.value.toFixed(5)) : 0,
      motionOrbitGain: this.orbitGain ? Number(this.orbitGain.gain.value.toFixed(5)) : 0,
      motionScrollGain: this.scrollGain ? Number(this.scrollGain.gain.value.toFixed(5)) : 0,
      liveRms: Number(rms.toFixed(5)),
      livePeak: Number(peak.toFixed(5)),
    };
  }

  public dispose(): void {
    this.enabled = false;
    if (this.ambientDetailTimer) window.clearInterval(this.ambientDetailTimer);
    this.motionSources.forEach((s) => {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    });
    this.motionSources = [];
    this.layers.forEach((l) => l.stop());
    this.layers.clear();
    void this.ctx?.close();
  }
}
