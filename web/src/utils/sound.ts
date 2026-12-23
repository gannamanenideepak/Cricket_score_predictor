// Procedural Web Audio API Stadium Sound Engine (no external files, default OFF)
// 3 Crowd Levels for Uppal Stadium (SRH Home Ground):
//   1. Medium: Continuous buzzing/noisy stadium crowd murmur
//   2. High (4 / 6): Huge stadium roar, vocal formant shout, clapping & stadium horns
//   3. Wicket: Wooden stump rattle + shocked gasp + pin-drop silence & low murmur

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let crowdCheerBuffer: AudioBuffer | null = null;
let crowdCheerLoading: Promise<AudioBuffer | null> | null = null;
let srhThemeBuffer: AudioBuffer | null = null;
let srhThemeLoading: Promise<AudioBuffer | null> | null = null;

let bgAudio: HTMLAudioElement | null = null;
let bgMediaSource: MediaElementAudioSourceNode | null = null;
let bgEnabled = false;
let bgPausedForBall = false;
let bgResumeTimer: number | null = null;
let bgUnlockBound = false;

let ambientSrc: AudioBufferSourceNode | null = null;
let ambientLfo: OscillatorNode | null = null;
let ambientGain: GainNode | null = null;

const BG_MUSIC_VOLUME = 0.16;
const CROWD_BED_GAIN = 0.095;

function createStadiumImpulse(ctx: AudioContext, durationSec = 2.2): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const preDelaySamples = Math.floor(rate * 0.042); // 42ms open-air stadium bowl pre-delay
  const impulse = ctx.createBuffer(2, length, rate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      const decay = Math.pow(1 - t, 2.6);
      data[i] = (Math.random() * 2 - 1) * decay * 0.65;
    }
  }
  return impulse;
}

function attachStadiumPaChain(ctx: AudioContext, audio: HTMLAudioElement): void {
  if (bgMediaSource || ctx.state !== "running") return;
  try {
    bgMediaSource = ctx.createMediaElementSource(audio);
    audio.volume = 1.0;

    // 1. Stadium PA Horn Speaker EQ (rolls off sub-bass & ear-level highs, bumps midrange horn)
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 240;

    const hornPresence = ctx.createBiquadFilter();
    hornPresence.type = "peaking";
    hornPresence.frequency.value = 1400;
    hornPresence.Q.value = 1.1;
    hornPresence.gain.value = 3.5;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 3400;

    bgMediaSource.connect(hp);
    hp.connect(hornPresence);
    hornPresence.connect(lp);

    // 2. Wet-Heavy Distance Mix: quiet dry + loud open-air Convolver Reverb + 140ms opposite-stand slapback
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.06;
    lp.connect(dryGain);
    dryGain.connect(ctx.destination);

    const convolver = ctx.createConvolver();
    convolver.buffer = createStadiumImpulse(ctx, 2.2);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.16;
    lp.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(ctx.destination);

    const slapDelay = ctx.createDelay(0.5);
    slapDelay.delayTime.value = 0.14;
    const slapGain = ctx.createGain();
    slapGain.gain.value = 0.065;
    lp.connect(slapDelay);
    slapDelay.connect(slapGain);
    slapGain.connect(ctx.destination);
  } catch {
    audio.volume = BG_MUSIC_VOLUME;
  }
}

function ensureBgAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!bgAudio) {
    bgAudio = new Audio("/sounds/srh-song.mp3");
    bgAudio.loop = true;
    bgAudio.volume = BG_MUSIC_VOLUME;
    bgAudio.preload = "auto";
    bgAudio.addEventListener("error", () => {
      if (bgAudio && !bgAudio.src.endsWith("/sounds/srh-theme.m4a")) {
        bgAudio.src = "/sounds/srh-theme.m4a";
        if (bgEnabled && !bgPausedForBall) {
          bgAudio.play().catch(() => {});
        }
      }
    });
  }
  if (audioCtx && audioCtx.state === "running") {
    attachStadiumPaChain(audioCtx, bgAudio);
  }
  return bgAudio;
}

function startCrowdBed(ctx: AudioContext): void {
  if (ambientSrc) return;
  const src = ctx.createBufferSource();
  src.buffer = getPinkNoiseBuffer(ctx);
  src.loop = true;

  const lowHum = ctx.createBiquadFilter();
  lowHum.type = "bandpass";
  lowHum.frequency.value = 310;
  lowHum.Q.value = 1.2;

  const midBuzz = ctx.createBiquadFilter();
  midBuzz.type = "bandpass";
  midBuzz.frequency.value = 820;
  midBuzz.Q.value = 1.5;

  const airLowpass = ctx.createBiquadFilter();
  airLowpass.type = "lowpass";
  airLowpass.frequency.value = 1850;

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
  masterGain.gain.linearRampToValueAtTime(CROWD_BED_GAIN, ctx.currentTime + 0.6);

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.28;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.012;
  lfo.connect(lfoDepth);
  lfoDepth.connect(masterGain.gain);

  src.connect(lowHum);
  src.connect(midBuzz);
  lowHum.connect(airLowpass);
  midBuzz.connect(airLowpass);
  airLowpass.connect(masterGain);
  masterGain.connect(ctx.destination);

  src.start();
  lfo.start();
  ambientSrc = src;
  ambientLfo = lfo;
  ambientGain = masterGain;
}

function stopCrowdBed(): void {
  if (ambientSrc) {
    try {
      ambientSrc.stop();
    } catch {
      // ignore
    }
    ambientSrc.disconnect();
    ambientSrc = null;
  }
  if (ambientLfo) {
    try {
      ambientLfo.stop();
    } catch {
      // ignore
    }
    ambientLfo.disconnect();
    ambientLfo = null;
  }
  if (ambientGain) {
    ambientGain.disconnect();
    ambientGain = null;
  }
}

function bindGestureUnlock(): void {
  if (bgUnlockBound || typeof window === "undefined") return;
  bgUnlockBound = true;
  const events = ["pointerup", "touchend", "click", "keydown"] as const;
  const cleanup = () => {
    events.forEach((ev) => window.removeEventListener(ev, unlock, true));
    bgUnlockBound = false;
  };
  const unlock = () => {
    if (!bgEnabled) {
      cleanup();
      return;
    }
    const ctx = getCtx();
    const ctxPromise = ctx
      ? ctx.resume().then(() => {
          if (bgEnabled) {
            startCrowdBed(ctx);
            if (bgAudio) attachStadiumPaChain(ctx, bgAudio);
          }
        })
      : Promise.resolve();

    const audio = !bgPausedForBall ? ensureBgAudio() : null;
    const playPromise = audio ? audio.play() : Promise.resolve();

    Promise.all([ctxPromise, playPromise])
      .then(() => {
        const ctxRunning = !ctx || ctx.state === "running";
        const audioPlaying = !audio || !audio.paused;
        if (ctxRunning && audioPlaying) {
          cleanup();
        }
      })
      .catch(() => {
        // Keep listeners attached until a valid user activation succeeds
      });
  };
  events.forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
}

function tryStartBgAudio(): void {
  if (!bgEnabled || bgPausedForBall) return;
  const audio = ensureBgAudio();
  if (!audio) return;
  if (audioCtx && audioCtx.state === "suspended") {
    bindGestureUnlock();
  }
  const p = audio.play();
  if (p && typeof p.catch === "function") {
    p.catch(() => {
      bindGestureUnlock();
    });
  }
}

function loadCrowdCheerBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (crowdCheerBuffer) return Promise.resolve(crowdCheerBuffer);
  if (crowdCheerLoading) return crowdCheerLoading;
  crowdCheerLoading = fetch("/sounds/crowd-cheer.mp3")
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
    .then((decoded) => {
      if (decoded) crowdCheerBuffer = decoded;
      return decoded;
    })
    .catch(() => null);
  return crowdCheerLoading;
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Generates a 4-second seamless pink-noise buffer (warm, natural crowd/voice spectrum).
 */
function getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, pink));
  }

  noiseBuffer = buffer;
  return buffer;
}

/**
 * Level 1 (Medium): Continuous buzzing & noisy stadium crowd atmosphere.
 */
function loadSrhThemeBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (srhThemeBuffer) return Promise.resolve(srhThemeBuffer);
  if (srhThemeLoading) return srhThemeLoading;
  srhThemeLoading = fetch("/sounds/srh-theme.m4a")
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
    .then((decoded) => {
      if (decoded) srhThemeBuffer = decoded;
      return decoded;
    })
    .catch(() => null);
  return srhThemeLoading;
}

export function setAmbientCrowd(enabled: boolean): void {
  bgEnabled = enabled;
  if (bgResumeTimer !== null) {
    window.clearTimeout(bgResumeTimer);
    bgResumeTimer = null;
  }
  if (!enabled) {
    if (bgAudio) {
      bgAudio.pause();
    }
    stopCrowdBed();
    return;
  }

  bgPausedForBall = false;
  const ctx = getCtx();
  if (ctx) {
    void loadCrowdCheerBuffer(ctx);
    void loadSrhThemeBuffer(ctx);
    startCrowdBed(ctx);
    if (ctx.state === "suspended") {
      bindGestureUnlock();
    }
  }
  tryStartBgAudio();
}

export function pauseBgMusic(): void {
  bgPausedForBall = true;
  if (bgResumeTimer !== null) {
    window.clearTimeout(bgResumeTimer);
    bgResumeTimer = null;
  }
  if (bgAudio && !bgAudio.paused) {
    bgAudio.pause();
  }
}

export function resumeBgMusicAfterDelay(enabled: boolean, delayMs = 2000): void {
  if (bgResumeTimer !== null) {
    window.clearTimeout(bgResumeTimer);
    bgResumeTimer = null;
  }
  if (!enabled) return;
  bgResumeTimer = window.setTimeout(() => {
    bgResumeTimer = null;
    bgPausedForBall = false;
    if (bgEnabled) {
      tryStartBgAudio();
    }
  }, delayMs);
}

/**
 * Mechanical wooden/metal scoreboard plate clack.
 */
export function playCardFlip(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = getPinkNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(950, now);
  filter.Q.value = 3.2;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now, Math.random() * 2, 0.05);
}

/**
 * Crisp leather-on-willow bat crack.
 */
export function playBatCrack(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Woody impact thud
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(340, now);
  osc.frequency.exponentialRampToValueAtTime(85, now + 0.065);
  oscGain.gain.setValueAtTime(0.24, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);

  // Sharp wooden snap transient
  const snap = ctx.createBufferSource();
  snap.buffer = getPinkNoiseBuffer(ctx);
  const snapFilter = ctx.createBiquadFilter();
  snapFilter.type = "bandpass";
  snapFilter.frequency.setValueAtTime(1650, now);
  snapFilter.Q.value = 2.0;
  const snapGain = ctx.createGain();
  snapGain.gain.setValueAtTime(0.28, now);
  snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
  snap.connect(snapFilter);
  snapFilter.connect(snapGain);
  snapGain.connect(ctx.destination);
  snap.start(now, Math.random() * 2, 0.04);
}

let activeEventGain: GainNode | null = null;
let activeEventStops: Array<() => void> = [];

/**
 * Stops/fades any currently playing one-shot crowd cheer or wicket audio tails
 * so consecutive deliveries (e.g. Auto-Play) never overlap.
 */
export function stopActiveEventSounds(): void {
  const ctx = audioCtx;
  if (ctx && activeEventGain) {
    const now = ctx.currentTime;
    try {
      activeEventGain.gain.cancelScheduledValues(now);
      activeEventGain.gain.setValueAtTime(activeEventGain.gain.value, now);
      activeEventGain.gain.linearRampToValueAtTime(0.0001, now + 0.06);
    } catch {
      // Ignore already-disconnected gain nodes
    }
    const stops = activeEventStops;
    activeEventStops = [];
    activeEventGain = null;
    setTimeout(() => {
      stops.forEach((fn) => {
        try {
          fn();
        } catch {
          // Ignore already-stopped nodes
        }
      });
    }, 80);
  } else {
    activeEventStops = [];
    activeEventGain = null;
  }
}

export function preloadSuperOverAudio(): void {
  const ctx = getCtx();
  if (!ctx) return;
  void loadCrowdCheerBuffer(ctx);
  void loadSrhThemeBuffer(ctx);
}

/**
 * Level 2 (High): Huge Uppal Stadium crowd roar & cheers on a 4 or 6!
 */
export function playCrowdCheer(
  enabled: boolean,
  intensity: "4" | "6" = "6",
  withSrhTheme = intensity === "6"
): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  stopActiveEventSounds();
  const eventBus = ctx.createGain();
  eventBus.gain.setValueAtTime(1, ctx.currentTime);
  eventBus.connect(ctx.destination);
  activeEventGain = eventBus;
  const stops: Array<() => void> = [];
  activeEventStops = stops;

  const now = ctx.currentTime;
  const isSix = intensity === "6";

  // Play SRH theme in parallel ONLY on a 6 or 50/100 milestone, with smooth 1.0s fade-out
  if (withSrhTheme) {
    if (srhThemeBuffer) {
      const srhDur = Math.min(4.5, srhThemeBuffer.duration);
      const fadeOutStart = Math.max(0.15, srhDur - 1.0);
      const srhSrc = ctx.createBufferSource();
      srhSrc.buffer = srhThemeBuffer;

      const srhGain = ctx.createGain();
      srhGain.gain.setValueAtTime(0.001, now);
      srhGain.gain.linearRampToValueAtTime(1.15, now + 0.08);
      srhGain.gain.setValueAtTime(1.15, now + fadeOutStart);
      srhGain.gain.linearRampToValueAtTime(0.0001, now + srhDur);

      srhSrc.connect(srhGain);
      srhGain.connect(eventBus);
      srhSrc.start(now, 0, srhDur);
      stops.push(() => srhSrc.stop());
    } else {
      void loadSrhThemeBuffer(ctx);
    }
  }

  // Use the real uploaded stadium crowd roar MP3 when decoded:
  //   - Six / Milestone: 4.5s at max volume (1.0) with 1.0s smooth fade-out
  //   - Four: shorter 2.8s at 0.62 volume with 1.0s smooth fade-out
  if (crowdCheerBuffer) {
    const clipDuration = isSix || withSrhTheme ? 4.5 : 2.8;
    const clipOffset = Math.min(isSix ? 1.5 : 2.0, Math.max(0, crowdCheerBuffer.duration - clipDuration));
    const maxVol = withSrhTheme ? 0.35 : isSix ? 0.45 : 0.32;
    const fadeStart = Math.max(0.2, clipDuration - 1.0);

    const realSrc = ctx.createBufferSource();
    realSrc.buffer = crowdCheerBuffer;

    const realGain = ctx.createGain();
    realGain.gain.setValueAtTime(0.001, now);
    realGain.gain.linearRampToValueAtTime(maxVol, now + 0.08);
    realGain.gain.setValueAtTime(maxVol, now + fadeStart);
    realGain.gain.linearRampToValueAtTime(0.0001, now + clipDuration);

    realSrc.connect(realGain);
    realGain.connect(eventBus);
    realSrc.start(now, clipOffset, clipDuration);
    stops.push(() => realSrc.stop());
    return;
  }

  // Trigger preload if not decoded yet and use procedural fallback for this hit
  void loadCrowdCheerBuffer(ctx);

  const duration = isSix ? 3.5 : 2.3;
  const peakGain = isSix ? 0.42 : 0.28;

  // 1. Massive vocal-formant crowd roar ("OOOOH -> YEAAAH!")
  const roarSrc = ctx.createBufferSource();
  roarSrc.buffer = getPinkNoiseBuffer(ctx);
  roarSrc.loop = true;

  const formant1 = ctx.createBiquadFilter();
  formant1.type = "bandpass";
  formant1.frequency.setValueAtTime(420, now);
  formant1.frequency.exponentialRampToValueAtTime(isSix ? 1050 : 880, now + 0.45);
  formant1.frequency.exponentialRampToValueAtTime(520, now + duration);
  formant1.Q.value = 1.1;

  const formant2 = ctx.createBiquadFilter();
  formant2.type = "bandpass";
  formant2.frequency.setValueAtTime(1100, now);
  formant2.frequency.exponentialRampToValueAtTime(isSix ? 1950 : 1600, now + 0.35);
  formant2.Q.value = 1.6;

  const roarGain = ctx.createGain();
  roarGain.gain.setValueAtTime(0.001, now);
  roarGain.gain.linearRampToValueAtTime(peakGain, now + 0.22);
  if (isSix) {
    // Second celebratory wave swell for a huge 6
    roarGain.gain.linearRampToValueAtTime(peakGain * 0.72, now + 1.0);
    roarGain.gain.linearRampToValueAtTime(peakGain * 0.92, now + 1.45);
  }
  roarGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  roarSrc.connect(formant1);
  roarSrc.connect(formant2);
  formant1.connect(roarGain);
  formant2.connect(roarGain);
  roarGain.connect(eventBus);

  roarSrc.start(now, Math.random() * 1.5);
  roarSrc.stop(now + duration + 0.05);
  stops.push(() => roarSrc.stop());

  // 2. Staggered crowd clapping transients
  const clapCount = isSix ? 16 : 9;
  for (let i = 0; i < clapCount; i++) {
    const t = now + 0.18 + i * (isSix ? 0.16 : 0.18) + (Math.random() - 0.5) * 0.06;
    const clap = ctx.createBufferSource();
    clap.buffer = getPinkNoiseBuffer(ctx);
    const cf = ctx.createBiquadFilter();
    cf.type = "bandpass";
    cf.frequency.value = 1900 + Math.random() * 700;
    cf.Q.value = 1.8;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.09, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    clap.connect(cf);
    cf.connect(cg);
    cg.connect(eventBus);
    clap.start(t, Math.random() * 2, 0.038);
    stops.push(() => clap.stop());
  }

  // 3. Distant stadium horn swell on a Six
  if (isSix) {
    [261.63, 392.0].forEach((freq) => {
      const horn = ctx.createOscillator();
      horn.type = "sawtooth";
      horn.frequency.setValueAtTime(freq, now + 0.15);
      const hf = ctx.createBiquadFilter();
      hf.type = "lowpass";
      hf.frequency.value = 620;
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.001, now + 0.15);
      hg.gain.linearRampToValueAtTime(0.022, now + 0.45);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      horn.connect(hf);
      hf.connect(hg);
      hg.connect(eventBus);
      horn.start(now + 0.15);
      horn.stop(now + 1.55);
      stops.push(() => horn.stop());
    });
  }
}

/**
 * Level 3 (Wicket): Stump rattle + shocked crowd gasp + pin-drop silence & low murmur.
 */
export function playWicketStumps(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  stopActiveEventSounds();
  const eventBus = ctx.createGain();
  eventBus.gain.setValueAtTime(1, ctx.currentTime);
  eventBus.connect(ctx.destination);
  activeEventGain = eventBus;
  const stops: Array<() => void> = [];
  activeEventStops = stops;

  const now = ctx.currentTime;

  // 1. Realistic wooden stump clatter (3 rapid knocks)
  [0, 0.042, 0.092].forEach((offset, i) => {
    const t = now + offset;
    const knock = ctx.createBufferSource();
    knock.buffer = getPinkNoiseBuffer(ctx);
    const kf = ctx.createBiquadFilter();
    kf.type = "bandpass";
    kf.frequency.setValueAtTime(1250 - i * 220, t);
    kf.Q.value = 3.5;
    const kg = ctx.createGain();
    kg.gain.setValueAtTime(0.26 - i * 0.05, t);
    kg.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    knock.connect(kf);
    kf.connect(kg);
    kg.connect(eventBus);
    knock.start(t, Math.random() * 2, 0.06);
    stops.push(() => knock.stop());
  });

  // 2. Brief shocked crowd gasp ("Ooooh...")
  const gaspSrc = ctx.createBufferSource();
  gaspSrc.buffer = getPinkNoiseBuffer(ctx);
  const gaspFilter = ctx.createBiquadFilter();
  gaspFilter.type = "bandpass";
  gaspFilter.frequency.setValueAtTime(760, now + 0.05);
  gaspFilter.frequency.exponentialRampToValueAtTime(280, now + 0.55);
  gaspFilter.Q.value = 2.2;
  const gaspGain = ctx.createGain();
  gaspGain.gain.setValueAtTime(0.001, now + 0.05);
  gaspGain.gain.linearRampToValueAtTime(0.16, now + 0.14);
  gaspGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
  gaspSrc.connect(gaspFilter);
  gaspFilter.connect(gaspGain);
  gaspGain.connect(eventBus);
  gaspSrc.start(now + 0.05, Math.random() * 1.5, 0.62);
  stops.push(() => gaspSrc.stop());

  // 3. Pin-drop stunned murmur
  {
    const murmur = ctx.createBufferSource();
    murmur.buffer = getPinkNoiseBuffer(ctx);
    const mf = ctx.createBiquadFilter();
    mf.type = "lowpass";
    mf.frequency.value = 240;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.001, now + 0.5);
    mg.gain.linearRampToValueAtTime(0.016, now + 1.4);
    mg.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
    murmur.connect(mf);
    mf.connect(mg);
    mg.connect(eventBus);
    murmur.start(now + 0.5, 0, 2.55);
    stops.push(() => murmur.stop());
  }
}
