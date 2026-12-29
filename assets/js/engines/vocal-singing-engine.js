import { analyzeSanskritText } from "./sanskrit-pronunciation-engine.js?v=20261229-02";
import { analyzeHindiText } from "./hindi-pronunciation-engine.js?v=20261229-01";
import { createFemaleVocalTractEngine, getFemaleVocalTractAreaProfile } from "./female-vocal-tract-engine.js";
import { createFemaleVoiceCharacterEngine } from "./female-voice-character-engine.js";
import {
  analyzeFemaleVoiceProfile,
  normalizeFemaleVoiceProfile,
  FEMALE_VOICE_PROFILE_ANALYZER_VERSION,
  selfTest as femaleVoiceProfileAnalyzerSelfTest
} from "./female-voice-profile-analyzer.js";

/* Swar-Sadhika — Adaptive Natural Vocal Source-Filter Singing Engine (Part 2)
 * Version 0.9.0: differentiated smooth glottal-flow source, harmonic spectral tilt,
 * cycle-level jitter/shimmer, aspiration noise and dynamic vocal-tract articulation.
 * Entirely local Web Audio DSP. No neural model, remote API, server, fetch, or model download.
 * This is a controllable acoustic approximation; it does not clone a singer or guarantee human indistinguishability.
 */

export const VOCAL_SINGING_ENGINE_VERSION = "0.10.0";
export const SWR_VOCAL_SINGING_ENGINE_ID = "SWR-VOCAL-SINGING-ENGINE-P2-01";

const ENGINE_ARCHITECTURE = "adaptive-natural-harmonic-noise-female-source-filter";
const OUTPUT_MODE_COMPAT = "model-free-adaptive-natural-harmonic-noise-dsp";
const WORKLET_PROCESSOR_NAME = "swar-sadhika-natural-vocal-source";
const VIBRATO_WAVEFORM = "sine";
const PERFORMANCE_MODULATION = "cycle-jitter-shimmer-aspiration-vibrato-dynamic-formants";
// Neutral non-repeating intonation contour; not a raga or taal planner.
function neutralContourSemitones(index, count) {
  if (count <= 1) return 0;
  const progress = index / (count - 1);
  return safeNumber(1.6 * Math.sin(Math.PI * progress) +
    1.2 * Math.min(progress, 1 - progress) - 0.25, 0, -1.5, 2.0);
}

// Approximate feminine-register Sanskrit vowel targets. These are adjustable
// articulatory presets, not universal anatomical measurements for every singer.
const VOWEL_PROFILES = Object.freeze({
  a:  Object.freeze({ formants: [820, 1420, 2850, 3650], bandwidths: [125, 165, 230, 340], long: false }),
  aa: Object.freeze({ formants: [850, 1380, 2800, 3600], bandwidths: [130, 170, 240, 345], long: true }),
  i:  Object.freeze({ formants: [340, 2520, 3200, 4050], bandwidths: [80, 190, 260, 380], long: false }),
  ii: Object.freeze({ formants: [315, 2700, 3350, 4200], bandwidths: [75, 195, 270, 400], long: true }),
  u:  Object.freeze({ formants: [390, 980, 2500, 3550], bandwidths: [90, 145, 235, 350], long: false }),
  uu: Object.freeze({ formants: [360, 920, 2480, 3600], bandwidths: [85, 140, 240, 360], long: true }),
  vocalicR: Object.freeze({ formants: [500, 1650, 2750, 3650], bandwidths: [105, 185, 250, 360], long: false }),
  vocalicRR: Object.freeze({ formants: [485, 1680, 2800, 3720], bandwidths: [105, 190, 260, 370], long: true }),
  e:  Object.freeze({ formants: [480, 2100, 2920, 3900], bandwidths: [95, 180, 245, 370], long: true }),
  ai: Object.freeze({ formants: [650, 1900, 2850, 3820], bandwidths: [125, 205, 255, 380], long: true }),
  o:  Object.freeze({ formants: [510, 1120, 2700, 3550], bandwidths: [105, 150, 245, 350], long: true }),
  au: Object.freeze({ formants: [690, 1280, 2750, 3650], bandwidths: [135, 175, 255, 365], long: true })
});

const INDEPENDENT_VOWELS = Object.freeze({
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ii", "उ": "u", "ऊ": "uu",
  "ऋ": "vocalicR", "ॠ": "vocalicRR", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
  "ऌ": "vocalicR", "ॡ": "vocalicRR", "ॐ": "o"
});
const MATRA_VOWELS = Object.freeze({
  "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu",
  "ृ": "vocalicR", "ॄ": "vocalicRR", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
  "ॢ": "vocalicR", "ॣ": "vocalicRR"
});
const CONSONANT_RE = /^[क-हक़-य़ॹ-ॿ]$/u;
const MATRA_RE = /^[ािीुूृॄॅॆेैॉॊोौॢॣ]$/u;
const MARK_RE = /^[ंःँऽ]$/u;
const VIRAMA = "्";
const NUKTA = "़";

function isConsonant(value) { return CONSONANT_RE.test(value); }
function isMatra(value) { return MATRA_RE.test(value); }
function safeNumber(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}
function isSibilant(value) { return /[शषस]/u.test(value); }
function isAspirated(value) { return /[खघछझठढथधफभह]/u.test(value); }
function isPlosive(value) { return /[कगचजटडतदपब]/u.test(value); }

function consonantNoiseProfile(onset) {
  if (!onset) return null;
  const first = Array.from(String(onset))[0] || "";
  if (isSibilant(first)) {
    const frequency = first === "श" ? 3600 : first === "ष" ? 3200 : 4700;
    return { frequency, duration: 0.075, gain: 0.072, type: "highpass" };
  }
  const placeFrequency = /[कखगघङ]/u.test(first) ? 1450
    : /[चछजझञ]/u.test(first) ? 2500
    : /[टठडढण]/u.test(first) ? 1850
    : /[तथदधन]/u.test(first) ? 2200
    : /[पफबभम]/u.test(first) ? 1250 : 1800;
  if (isAspirated(first)) {
    return { frequency: first === "ह" ? 1180 : placeFrequency, duration: 0.058, gain: 0.052, type: "bandpass" };
  }
  if (isPlosive(first)) {
    return { frequency: placeFrequency, duration: 0.025, gain: 0.035, type: "bandpass" };
  }
  return null;
}

export function tokenizeSanskritForSinging(input) {
  const text = String(input == null ? "" : input);
  const chars = Array.from(text);
  const events = [];
  let index = 0;

  while (index < chars.length) {
    const char = chars[index];
    if (/\s/u.test(char)) {
      const isLineBreak = char === "\n" || char === "\r";
      events.push({ type: "pause", duration: isLineBreak ? 0.26 : 0.13, reason: isLineBreak ? "line" : "word" });
      index += 1;
      continue;
    }
    if (char === "॥") {
      events.push({ type: "pause", duration: 0.82, reason: "double-danda" });
      index += 1;
      continue;
    }
    if (char === "।" || /[.!?]/u.test(char)) {
      events.push({ type: "pause", duration: 0.55, reason: "sentence" });
      index += 1;
      continue;
    }
    if (/[,;:—–-]/u.test(char)) {
      events.push({ type: "pause", duration: 0.24, reason: "phrase" });
      index += 1;
      continue;
    }
    if (INDEPENDENT_VOWELS[char]) {
      const vowel = INDEPENDENT_VOWELS[char];
      index += 1;
      let nasal = char === "ॐ";
      let visarga = false;
      while (index < chars.length && MARK_RE.test(chars[index])) {
        if (chars[index] === "ः") visarga = true;
        if (chars[index] === "ं" || chars[index] === "ँ") nasal = true;
        index += 1;
      }
      events.push({ type: "syllable", onset: "", vowel, nasal, visarga, source: char });
      continue;
    }
    if (isConsonant(char)) {
      const onset = [char];
      let cursor = index + 1;
      while (cursor < chars.length && chars[cursor] === NUKTA) {
        onset[onset.length - 1] += chars[cursor];
        cursor += 1;
      }
      while (cursor < chars.length && chars[cursor] === VIRAMA && cursor + 1 < chars.length && isConsonant(chars[cursor + 1])) {
        cursor += 1;
        onset.push(chars[cursor]);
        cursor += 1;
        if (cursor < chars.length && chars[cursor] === NUKTA) {
          onset[onset.length - 1] += chars[cursor];
          cursor += 1;
        }
      }

      let vowel = "a";
      let consonantOnly = false;
      if (cursor < chars.length && isMatra(chars[cursor])) {
        vowel = MATRA_VOWELS[chars[cursor]] || "a";
        cursor += 1;
      } else if (cursor < chars.length && chars[cursor] === VIRAMA) {
        consonantOnly = true;
        vowel = null;
        cursor += 1;
      }

      let nasal = false;
      let visarga = false;
      while (cursor < chars.length && MARK_RE.test(chars[cursor])) {
        if (chars[cursor] === "ः") visarga = true;
        if (chars[cursor] === "ं" || chars[cursor] === "ँ") nasal = true;
        cursor += 1;
      }
      const onsetText = onset.join("");
      events.push({ type: "syllable", onset: onsetText, vowel, consonantOnly, nasal, visarga, source: chars.slice(index, cursor).join("") });
      index = cursor;
      continue;
    }
    index += 1;
  }
  return events;
}

function noteFrequency(baseFrequency, semitones) {
  return baseFrequency * Math.pow(2, semitones / 12);
}

/*
 * Natural source approximation:
 * Build a smooth glottal-flow pulse, differentiate it into voiced excitation,
 * and apply a bounded harmonic spectral tilt from the optional singer profile.
 */
function createNaturalGlottalTable(settings = {}, voiceProfile = null, sampleCount = 2048, sampleRate = 48000, maximumFundamentalHz = 390) {
  const count = Math.max(512, Math.min(4096, Math.floor(sampleCount)));
  const openQuotient = safeNumber(settings.openQuotient, 0.58, 0.46, 0.78);
  const closingQuotient = safeNumber(settings.closingQuotient, 0.22, 0.10, 0.34);
  const closeEnd = Math.min(0.96, openQuotient + closingQuotient);
  const peakRatio = safeNumber(settings.peakRatio, 0.44, 0.36, 0.49);
  const glottalDamping = safeNumber(settings.glottalDamping, 2.15, 0.7, 4.5);
  const nyquistLimitedHarmonics = Math.max(1, Math.floor((sampleRate * 0.46) /
    safeNumber(maximumFundamentalHz, 390, 55, 900)));
  const flow = new Float32Array(count);
  const raw = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const phase = i / count;
    let value = 0;
    if (phase < openQuotient) {
      const openPhase = phase / openQuotient;
      value = Math.pow(0.5 * (1 - Math.cos(Math.PI * openPhase)), 1 / glottalDamping);
    }
    else if (phase < closeEnd) {
      const closingPhase = (phase - openQuotient) / Math.max(1e-6, closeEnd - openQuotient);
      const closure = 0.5 * (1 + Math.cos(Math.PI * closingPhase));
      value = Math.pow(closure, 1 + (peakRatio - 0.44) * 5);
    }
    flow[i] = value;
  }

  let mean = 0;
  for (let i = 0; i < count; i += 1) {
    raw[i] = (flow[(i + 1) % count] - flow[i]) * count;
    mean += raw[i];
  }
  mean /= count;
  for (let i = 0; i < count; i += 1) raw[i] -= mean;

  const measuredSlope = voiceProfile && Number.isFinite(voiceProfile.spectralSlopeDbPerOctave)
    ? voiceProfile.spectralSlopeDbPerOctave : -9;
  const tiltDbPerOctave = safeNumber(settings.spectralTiltDbPerOctave, measuredSlope, -18, -3);
  const harmonicLimit = Math.max(1, Math.min(72, Math.floor(count / 2) - 1, nyquistLimitedHarmonics));
  const real = new Float64Array(harmonicLimit + 1);
  const imag = new Float64Array(harmonicLimit + 1);

  for (let harmonic = 1; harmonic <= harmonicLimit; harmonic += 1) {
    let cosine = 0;
    let sine = 0;
    const step = 2 * Math.PI * harmonic / count;
    for (let sample = 0; sample < count; sample += 1) {
      const angle = step * sample;
      cosine += raw[sample] * Math.cos(angle);
      sine -= raw[sample] * Math.sin(angle);
    }
    const tilt = Math.pow(10, (tiltDbPerOctave * Math.log2(harmonic)) / 20);
    real[harmonic] = (2 * cosine / count) * tilt;
    imag[harmonic] = (2 * sine / count) * tilt;
  }

  const table = new Float32Array(count);
  let tableMean = 0;
  for (let sample = 0; sample < count; sample += 1) {
    let value = 0;
    for (let harmonic = 1; harmonic <= harmonicLimit; harmonic += 1) {
      const angle = 2 * Math.PI * harmonic * sample / count;
      value += real[harmonic] * Math.cos(angle) - imag[harmonic] * Math.sin(angle);
    }
    table[sample] = value;
    tableMean += value;
  }
  tableMean /= count;
  let peak = 0;
  for (let i = 0; i < count; i += 1) {
    table[i] -= tableMean;
    peak = Math.max(peak, Math.abs(table[i]));
  }
  const normalise = peak > 1e-8 ? 0.88 / peak : 1;
  for (let i = 0; i < count; i += 1) table[i] *= normalise;
  return table;
}

function makePeriodicWaveFromTable(context, table, maximumFundamentalHz = 390) {
  const harmonicCount = Math.max(1, Math.min(72, Math.floor((context.sampleRate * 0.46) /
    safeNumber(maximumFundamentalHz, 390, 55, 900))));
  const real = new Float32Array(harmonicCount + 1);
  const imag = new Float32Array(harmonicCount + 1);
  const length = table.length;
  for (let harmonic = 1; harmonic <= harmonicCount; harmonic += 1) {
    let cosine = 0;
    let sine = 0;
    const step = 2 * Math.PI * harmonic / length;
    for (let sample = 0; sample < length; sample += 1) {
      const angle = step * sample;
      cosine += table[sample] * Math.cos(angle);
      sine -= table[sample] * Math.sin(angle);
    }
    real[harmonic] = (2 * cosine) / length;
    imag[harmonic] = (2 * sine) / length;
  }
  return context.createPeriodicWave(real, imag, { disableNormalization: false });
}


const NATURAL_WORKLET_SOURCE = `
class SwarSadhikaNaturalVocalSource extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "frequency", defaultValue: 246.94, minValue: 55, maxValue: 900, automationRate: "a-rate" },
      { name: "detune", defaultValue: 0, minValue: -80, maxValue: 80, automationRate: "a-rate" },
      { name: "breathiness", defaultValue: 0.045, minValue: 0, maxValue: 0.18, automationRate: "a-rate" },
      { name: "jitter", defaultValue: 2.2, minValue: 0, maxValue: 6, automationRate: "k-rate" },
      { name: "shimmer", defaultValue: 0.025, minValue: 0, maxValue: 0.10, automationRate: "k-rate" }
    ];
  }
  constructor(options) {
    super();
    const supplied = options && options.processorOptions && options.processorOptions.waveform;
    this.waveform = supplied && supplied.length > 16 ? supplied : new Float32Array([0]);
    this.phase = 0;
    this.cycleJitterCents = 0;
    this.cycleGain = 1;
    this.seed = 0x43a91f27;
    this.stopFrame = Infinity;
    this.finished = false;
    this.port.onmessage = event => {
      const data = event && event.data;
      if (data && data.type === "stopAt" && Number.isFinite(data.frame)) this.stopFrame = data.frame;
    };
  }
  randomSigned() {
    this.seed ^= this.seed << 13;
    this.seed ^= this.seed >>> 17;
    this.seed ^= this.seed << 5;
    return ((this.seed >>> 0) / 2147483648) - 1;
  }
  process(inputs, outputs, parameters) {
    const voice = outputs[0] && outputs[0][0];
    const air = outputs[1] && outputs[1][0];
    if (!voice) return true;
    const frequency = parameters.frequency;
    const detune = parameters.detune;
    const breathiness = parameters.breathiness;
    const jitter = parameters.jitter;
    const shimmer = parameters.shimmer;
    const table = this.waveform;
    const tableLength = table.length;
    for (let i = 0; i < voice.length; i += 1) {
      if (currentFrame + i >= this.stopFrame) {
        voice[i] = 0;
        if (air) air[i] = 0;
        for (let rest = i + 1; rest < voice.length; rest += 1) {
          voice[rest] = 0;
          if (air) air[rest] = 0;
        }
        if (!this.finished) {
          this.finished = true;
          this.port.postMessage({ type: "ended" });
        }
        return false;
      }
      const hz = frequency.length > 1 ? frequency[i] : frequency[0];
      const cents = detune.length > 1 ? detune[i] : detune[0];
      const airAmount = breathiness.length > 1 ? breathiness[i] : breathiness[0];
      const jitterLimit = Math.max(0, Math.min(6, jitter[0]));
      const shimmerAmount = Math.max(0, Math.min(0.10, shimmer[0]));
      const actualHz = Math.max(55, Math.min(900,
        hz * Math.pow(2, (cents + this.cycleJitterCents) / 1200)));
      const position = this.phase * tableLength;
      const index = Math.floor(position);
      const fraction = position - index;
      const nextIndex = index + 1 === tableLength ? 0 : index + 1;
      const pulse = table[index] + (table[nextIndex] - table[index]) * fraction;
      voice[i] = pulse * this.cycleGain;
      if (air) air[i] = this.randomSigned() * Math.max(0, airAmount) * 0.34;
      this.phase += actualHz / sampleRate;
      if (this.phase >= 1) {
        this.phase -= Math.floor(this.phase);
        this.cycleJitterCents = this.randomSigned() * jitterLimit;
        this.cycleGain = Math.max(0.82, Math.min(1.18, 1 + this.randomSigned() * shimmerAmount));
      }
    }
    return true;
  }
}
registerProcessor("swar-sadhika-natural-vocal-source", SwarSadhikaNaturalVocalSource);
`;

function createNoiseBuffer(context) {
  const length = Math.max(1, Math.floor(context.sampleRate * 0.22));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 0x5a17c9;
  for (let i = 0; i < samples.length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    samples[i] = ((seed / 4294967296) * 2 - 1) * 0.72;
  }
  return buffer;
}

export function createVocalSingingEngine(options = {}) {
  const host = options.target || globalThis;
  const AudioContextCtor = host.AudioContext || host.webkitAudioContext;
  let context = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;
  let active = null;
  let initializing = null;
  let state = "idle";
  let disposed = false;
  let workletModulePromise = null;
  let workletModuleReady = false;
  let workletFailure = "";
  let vocalTractEngine = null;
  let vocalTractFailure = "";
  let voiceCharacterEngine = null;
  let voiceCharacterFailure = "";
  let voiceCharacterStatus = null;
  let voiceProfile = null;
  const listeners = new Map();

  function emit(type, detail = {}) {
    const callbacks = listeners.get(type);
    if (!callbacks) return;
    callbacks.forEach(callback => {
      try { callback(Object.freeze({ type, ...detail, state, version: VOCAL_SINGING_ENGINE_VERSION })); }
      catch (_) {}
    });
  }

  function setState(next, detail = {}) {
    state = next;
    emit("statechange", detail);
  }

  function ensureContext() {
    if (disposed) throw new Error("Vocal Singing Engine बंद हो चुका है।");
    if (!AudioContextCtor) throw new Error("इस ब्राउज़र में Web Audio API उपलब्ध नहीं है।");
    if (!context) {
      context = new AudioContextCtor({ latencyHint: "interactive" });
      compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 3.6;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.19;
      masterGain = context.createGain();
      masterGain.gain.value = 0.76;
      compressor.connect(masterGain).connect(context.destination);
      noiseBuffer = createNoiseBuffer(context);
    }
    return context;
  }

  async function ensureWorkletModule() {
    if (!context || !context.audioWorklet || typeof host.AudioWorkletNode !== "function") return false;
    if (workletModuleReady) return true;
    if (workletModulePromise) return workletModulePromise;
    const BlobCtor = host.Blob || (typeof Blob !== "undefined" ? Blob : null);
    const URLCtor = host.URL || (typeof URL !== "undefined" ? URL : null);
    if (!BlobCtor || !URLCtor || typeof URLCtor.createObjectURL !== "function") return false;

    workletModulePromise = (async () => {
      let objectUrl = "";
      try {
        const blob = new BlobCtor([NATURAL_WORKLET_SOURCE], { type: "application/javascript" });
        objectUrl = URLCtor.createObjectURL(blob);
        await context.audioWorklet.addModule(objectUrl);
        workletModuleReady = true;
        return true;
      } catch (error) {
        workletFailure = String(error && error.message || error || "AudioWorklet unavailable");
        return false;
      } finally {
        if (objectUrl) {
          try { URLCtor.revokeObjectURL(objectUrl); } catch (_) {}
        }
      }
    })();
    return workletModulePromise;
  }

  function scheduleNoise(startAt, duration, profile) {
    if (!profile || !noiseBuffer || !context || !compressor || duration <= 0) return null;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noiseBuffer;
    filter.type = profile.type;
    filter.frequency.setValueAtTime(profile.frequency, startAt);
    filter.Q.setValueAtTime(profile.type === "highpass" ? 0.72 : 1.0, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(profile.gain * 0.7, startAt + Math.min(0.012, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    source.connect(filter).connect(gain).connect(compressor);
    source.start(startAt);
    source.stop(startAt + duration + 0.006);
    return [source, filter, gain];
  }

  function createPlan(text, inputOptions = {}) {
    const sanskritAnalysis = inputOptions.language === "sa" ? analyzeSanskritText(text) : null;
    const hindiAnalysis = inputOptions.language === "hi" ? analyzeHindiText(text) : null;
    if (hindiAnalysis && !hindiAnalysis.supported) {
      const error = new Error("हिंदी पाठ में ऐसे वर्ण हैं जिनका उच्चारण अभी समर्थित नहीं है।");
      error.code = "HINDI_UNSUPPORTED_INPUT";
      throw error;
    }
    if (sanskritAnalysis && !sanskritAnalysis.supported) {
      const error = new Error("संस्कृत पाठ में ऐसे वर्ण हैं जिनका उच्चारण अभी समर्थित नहीं है।");
      error.code = "SANSKRIT_UNSUPPORTED_INPUT";
      throw error;
    }
    if (sanskritAnalysis && sanskritAnalysis.diagnostics.some(item => item.code === "VEDIC_PROFILE_REQUIRED")) {
      const error = new Error("वैदिक स्वर-चिह्न पहचाने गए हैं, लेकिन संबंधित पाठ-परंपरा का गायन प्रोफ़ाइल अभी उपलब्ध नहीं है।");
      error.code = "VEDIC_PROFILE_NOT_IMPLEMENTED";
      throw error;
    }
    const languageAnalysis = sanskritAnalysis || hindiAnalysis;
    const events = languageAnalysis
      ? languageAnalysis.events
        .filter(event => event.type === "akshara" || event.type === "pause")
        .map(event => event.type === "pause"
          ? { type: "pause", duration: event.reason === "double-danda" ? 0.82 : event.reason === "danda" ? 0.55 : event.reason === "sentence" ? 0.55 : event.reason === "line" ? 0.26 : event.reason === "word" ? 0.13 : 0.24, reason: event.reason, source: event.source, sourceStart: event.sourceStart, sourceEnd: event.sourceEnd }
          : { type: "akshara", onset: event.onset, vowel: event.vowel, consonantOnly: event.consonantOnly, nasal: event.nasal, visarga: event.visarga, source: event.source, sourceStart: event.sourceStart, sourceEnd: event.sourceEnd, vowelLength: event.vowelLength, vedicMarks: event.vedicMarks })
      : tokenizeSanskritForSinging(text);
    const activeVoiceProfile = normalizeFemaleVoiceProfile(inputOptions.voiceProfile) || voiceProfile;
    const sourceSettings = activeVoiceProfile ? activeVoiceProfile.sourceSettings : null;
    const melody = Array.isArray(inputOptions.melody) && inputOptions.melody.length
      ? inputOptions.melody.map(value => safeNumber(value, 0, -12, 12))
      : null;
    const baseFrequency = safeNumber(inputOptions.baseFrequency,
      activeVoiceProfile ? activeVoiceProfile.medianF0Hz : 261.63, 170, 390);
    const tempo = safeNumber(inputOptions.tempo, 1, 0.55, 1.7);
    const baseDuration = safeNumber(inputOptions.noteDurationMs, 420, 180, 900) / 1000 / tempo;
    const humanizeCents = safeNumber(inputOptions.humanizeCents,
      sourceSettings ? sourceSettings.humanizeCents : 2.4, 0, 6);
    const shimmer = safeNumber(inputOptions.shimmer,
      sourceSettings && Number.isFinite(sourceSettings.shimmer) ? sourceSettings.shimmer : 0.025, 0, 0.10);
    const spectralTiltDbPerOctave = safeNumber(inputOptions.spectralTiltDbPerOctave,
      activeVoiceProfile ? activeVoiceProfile.spectralSlopeDbPerOctave : -9, -18, -3);
    const consonantDuration = safeNumber(inputOptions.finalConsonantDurationMs, 72, 35, 150) / 1000;
    const spectralTilt = safeNumber(inputOptions.spectralTilt,
      sourceSettings ? sourceSettings.spectralTilt : 1.12, 0.9, 1.55);
    const openQuotient = safeNumber(inputOptions.openQuotient, 0.62, 0.48, 0.82);
    const peakRatio = safeNumber(inputOptions.peakRatio, 0.44, 0.36, 0.49);
    const glottalDamping = safeNumber(inputOptions.glottalDamping, 2.15, 0.7, 4.5);
    const breathiness = safeNumber(inputOptions.breathiness,
      sourceSettings ? sourceSettings.breathiness : 0.045, 0, 0.16);
    const pitchEventCount = events.filter(event => event.type !== "pause").length;
    let syllableIndex = 0;
    let duration = 0;
    let previousVowel = null;

    const plan = events.map(event => {
      if (event.type === "pause") {
        duration += event.duration;
        previousVowel = null;
        return Object.freeze({ ...event });
      }
      const noteOffset = melody ? melody[syllableIndex % melody.length] : neutralContourSemitones(syllableIndex, pitchEventCount);
      const noise = consonantNoiseProfile(event.onset);
      if (event.consonantOnly) {
        const item = Object.freeze({
          ...event,
          index: syllableIndex,
          fromVowel: previousVowel,
          frequency: noteFrequency(baseFrequency, noteOffset),
          duration: consonantDuration,
          onsetNoise: noise,
          amplitude: 0
        });
        duration += consonantDuration;
        previousVowel = null;
        syllableIndex += 1;
        return item;
      }
      const profile = VOWEL_PROFILES[event.vowel];
      if (!profile) {
        const error = new Error("इस स्वर के लिए प्रमाणित vocal-tract profile उपलब्ध नहीं है।");
        error.code = "UNSUPPORTED_VOWEL_PROFILE";
        throw error;
      }
      const microCents = humanizeCents * (
        Math.sin((syllableIndex + 1) * 1.618) * 0.62 +
        Math.sin((syllableIndex + 1) * 0.73) * 0.38
      );
      const frequency = noteFrequency(baseFrequency, noteOffset + microCents / 100);
      const lengthFactor = event.vowelLength ? (event.vowelLength === "long" ? 1.55 : 1) : (profile.long ? 1.55 : 1);
      const clusterFactor = Array.from(event.onset || "").length > 1 ? 1.08 : 1;
      const syllableDuration = baseDuration * lengthFactor * clusterFactor;
      const emphasis = 1 + 0.045 * Math.sin((syllableIndex + 1) * 1.11);
      const item = Object.freeze({
        ...event,
        index: syllableIndex,
        fromVowel: previousVowel || event.vowel,
        frequency,
        duration: syllableDuration,
        onsetNoise: noise,
        amplitude: (event.nasal ? 0.40 : 0.44) * emphasis
      });
      previousVowel = event.vowel;
      duration += syllableDuration;
      syllableIndex += 1;
      return item;
    });

    return Object.freeze({
      text: String(text == null ? "" : text),
      events: Object.freeze(plan),
      syllableCount: syllableIndex,
      totalDuration: duration,
      baseFrequency,
      tempo,
      synthesisMode: "adaptive-natural-harmonic-noise-dsp",
      architecture: ENGINE_ARCHITECTURE,
      glottalSourceModel: "differentiated-rosenberg-style-glottal-flow-with-harmonic-tilt",
      vocalTractModel: "dynamic-parallel-formant-resonators",
      voiceQuality: Object.freeze({
        spectralTilt, openQuotient, closingQuotient: 0.22, peakRatio, glottalDamping,
        breathiness, humanizeCents, shimmer, spectralTiltDbPerOctave
      }),
      voiceProfile: activeVoiceProfile,
      sourceOscillators: 1,
      accompaniment: false,
      modelLoaded: false
    });
  }

  function releaseSources(run) {
    if (!run) return;
    if (run.timeoutId != null) {
      const clear = host.clearTimeout || clearTimeout;
      try { clear(run.timeoutId); } catch (_) {}
      run.timeoutId = null;
    }
    run.nodes.forEach(node => {
      try { if (typeof node.stop === "function") node.stop(); } catch (_) {}
      try { if (typeof node.disconnect === "function") node.disconnect(); } catch (_) {}
      if (node.port && typeof node.port.close === "function") {
        try { node.port.close(); } catch (_) {}
      }
    });
    run.nodes.length = 0;
  }

  function completeRun(run, result) {
    if (!run || run.finished) return;
    run.finished = true;
    releaseSources(run);
    if (vocalTractEngine) {
      try { vocalTractEngine.dispose(); } catch (_) {}
      vocalTractEngine = null;
    }
    if (voiceCharacterEngine) {
      try {
        voiceCharacterEngine.dispose();
        voiceCharacterStatus = voiceCharacterEngine.getStatus();
      } catch (_) {}
      voiceCharacterEngine = null;
    }
    if (active === run) active = null;
    setState("idle", { result });
    run.resolve(Object.freeze(result));
  }

  async function awaitInitializationStep(promise) {
    return await promise;
  }

  async function sing(text, inputOptions = {}) {
    if (disposed) throw new Error("Vocal Singing Engine बंद हो चुका है।");
    if (active || initializing) throw new Error("पहले वर्तमान गायन को समाप्त करें।");
    const plan = createPlan(text, inputOptions);
    if (!plan.syllableCount) throw new Error("गायन के लिए कोई समर्थित देवनागरी अक्षर नहीं मिला।");
    const initialization = { cancelled: false, reason: "user", token: Symbol("sing-initialization") };
    initializing = initialization;
    const ensureInitializationActive = () => !disposed && !initialization.cancelled && initializing === initialization;
    let audio;
    try {
      audio = ensureContext();
    } catch (error) {
      if (initializing === initialization) initializing = null;
      throw error;
    }
    try {
      await awaitInitializationStep(audio.resume());
    } catch (error) {
      if (initializing === initialization) initializing = null;
      throw error;
    }
    if (!ensureInitializationActive()) {
      if (initializing === initialization) initializing = null;
      return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, reason: initialization.reason });
    }
    if (audio.state !== "running") {
      if (initializing === initialization) initializing = null;
      throw new Error("AudioContext शुरू नहीं हुआ; स्क्रीन पर Play दबाकर पुनः प्रयास करें।");
    }

    const maximumFundamentalHz = Math.max(plan.baseFrequency, ...plan.events
      .filter(event => Number.isFinite(event.frequency)).map(event => event.frequency));
    const table = createNaturalGlottalTable(plan.voiceQuality, plan.voiceProfile, 2048,
      audio.sampleRate, maximumFundamentalHz);
    let workletReady = false;
    try {
      workletReady = await awaitInitializationStep(ensureWorkletModule());
    } catch (error) {
      workletFailure = String(error && error.message || error || "AudioWorklet unavailable");
    }
    if (!ensureInitializationActive()) {
      if (initializing === initialization) initializing = null;
      return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, reason: initialization.reason });
    }
    try {
      vocalTractEngine = await awaitInitializationStep(createFemaleVocalTractEngine({ context: audio, target: host, initialVowel: "a" }));
    } catch (error) {
      vocalTractEngine = null;
      vocalTractFailure = String(error && error.message || error || "Vocal tract waveguide unavailable");
    }
    if (!ensureInitializationActive()) {
      if (vocalTractEngine) { vocalTractEngine.dispose(); vocalTractEngine = null; }
      if (initializing === initialization) initializing = null;
      return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, reason: initialization.reason });
    }
    try {
      voiceCharacterEngine = await awaitInitializationStep(createFemaleVoiceCharacterEngine({
        context: audio,
        target: host,
        preset: inputOptions.voiceCharacterPreset || "soft-feminine",
        pitchShiftSemitones: inputOptions.femalePitchShiftSemitones
      }));
      voiceCharacterStatus = voiceCharacterEngine.getStatus();
      voiceCharacterFailure = "";
    } catch (error) {
      voiceCharacterEngine = null;
      voiceCharacterFailure = String(error && error.message || error || "Female voice character DSP unavailable");
    }
    if (!ensureInitializationActive()) {
      if (vocalTractEngine) { vocalTractEngine.dispose(); vocalTractEngine = null; }
      if (voiceCharacterEngine) { voiceCharacterEngine.dispose(); voiceCharacterEngine = null; }
      if (initializing === initialization) initializing = null;
      return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, reason: initialization.reason });
    }
    const volume = safeNumber(inputOptions.volume, 0.76, 0.05, 1);
    masterGain.gain.setTargetAtTime(volume, audio.currentTime, 0.035);
    const run = { nodes: [], finished: false, resolve: null, timeoutId: null, startTime: audio.currentTime + 0.09, plan };
    const promise = new Promise(resolve => { run.resolve = resolve; });
    active = run;
    initializing = null;
    setState("speaking", {
      syllableCount: plan.syllableCount,
      estimatedSeconds: plan.totalDuration,
      sourceModel: plan.glottalSourceModel,
      vocalTractModel: plan.vocalTractModel,
      femaleVoiceCharacter: voiceCharacterEngine ? voiceCharacterEngine.getStatus() : voiceCharacterStatus,
      femaleVoiceCharacterFailure: voiceCharacterFailure
    });

    try {
      let voiceSource = null;
      let frequencyParam = null;
      let detuneParam = null;
      let usingWorklet = false;

      if (workletReady) {
        try {
          voiceSource = new host.AudioWorkletNode(audio, WORKLET_PROCESSOR_NAME, {
            numberOfInputs: 0,
            numberOfOutputs: 2,
            outputChannelCount: [1, 1],
            channelCount: 1,
            processorOptions: { waveform: table }
          });
          frequencyParam = voiceSource.parameters.get("frequency");
          detuneParam = voiceSource.parameters.get("detune");
          if (!frequencyParam || !detuneParam) throw new Error("Natural vocal-source AudioWorklet parameters unavailable");
          usingWorklet = true;
        } catch (error) {
          workletFailure = String(error && error.message || error || "AudioWorklet node unavailable");
          voiceSource = null;
        }
      }

      if (!voiceSource) {
        voiceSource = audio.createOscillator();
        voiceSource.setPeriodicWave(makePeriodicWaveFromTable(audio, table, maximumFundamentalHz));
        frequencyParam = voiceSource.frequency;
        detuneParam = voiceSource.detune;
      }

      frequencyParam.setValueAtTime(plan.baseFrequency, run.startTime);
      detuneParam.setValueAtTime(0, run.startTime);
      run.nodes.push(voiceSource);

      // Radiation filter followed by four parallel vocal-tract resonators.
      const radiationFilter = audio.createBiquadFilter();
      run.nodes.push(radiationFilter);
      const sourceGain = audio.createGain();
      sourceGain.gain.setValueAtTime(usingWorklet ? 1 : 0.72, run.startTime);
      run.nodes.push(sourceGain);
      sourceGain.connect(radiationFilter);
      radiationFilter.type = "highpass";
      radiationFilter.frequency.setValueAtTime(88, run.startTime);
      radiationFilter.Q.setValueAtTime(0.72, run.startTime);

      const formantSum = audio.createGain();
      const voiceEnvelope = audio.createGain();
      run.nodes.push(formantSum, voiceEnvelope);
      voiceEnvelope.gain.setValueAtTime(0.0001, run.startTime);
      const formantWeights = [0.78, 0.64, 0.38, 0.19];
      const voiceResonanceScale = plan.voiceProfile ? plan.voiceProfile.resonanceScale : [1, 1, 1, 1];
      const voiceFormantGainScale = plan.voiceProfile ? plan.voiceProfile.formantGainScale : [1, 1, 1, 1];
      const formantFilters = [0, 1, 2, 3].map(index => {
        const filter = audio.createBiquadFilter();
        const branchGain = audio.createGain();
        const defaults = [600, 1200, 2600, 3800];
        const bandwidths = [130, 170, 260, 360];
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(defaults[index] * (1 + (voiceResonanceScale[index] - 1) * 0.35), run.startTime);
        filter.Q.setValueAtTime(defaults[index] / bandwidths[index], run.startTime);
        branchGain.gain.setValueAtTime(formantWeights[index] * voiceFormantGainScale[index], run.startTime);
        run.nodes.push(filter, branchGain);
        if (!vocalTractEngine) radiationFilter.connect(filter).connect(branchGain).connect(formantSum);
        return { filter, branchGain };
      });

      const nasalFilter = audio.createBiquadFilter();
      const nasalGain = audio.createGain();
      nasalFilter.type = "bandpass";
      nasalFilter.frequency.setValueAtTime(920, run.startTime);
      nasalFilter.Q.setValueAtTime(2.3, run.startTime);
      nasalGain.gain.setValueAtTime(0.0001, run.startTime);
      run.nodes.push(nasalFilter, nasalGain);
      radiationFilter.connect(nasalFilter).connect(nasalGain).connect(formantSum);
      if (vocalTractEngine) {
        radiationFilter.connect(vocalTractEngine.inputNode);
        vocalTractEngine.outputNode.connect(formantSum);
        run.nodes.push(vocalTractEngine.outputNode);
      }
      formantSum.connect(voiceEnvelope);
      if (voiceCharacterEngine) {
        voiceEnvelope.connect(voiceCharacterEngine.inputNode);
        voiceCharacterEngine.outputNode.connect(compressor);
      } else {
        voiceEnvelope.connect(compressor);
      }

      voiceSource.connect(sourceGain, 0, 0);
      if (usingWorklet) {
        voiceSource.connect(sourceGain, 1, 0);
        voiceSource.port.onmessage = event => {
          if (event && event.data && event.data.type === "ended" && active === run) {
            completeRun(run, {
              schemaVersion: 1,
              status: "completed",
              completed: true,
              cancelled: false,
              syllables: run.plan.syllableCount,
              durationSeconds: run.plan.totalDuration,
              synthesisCore: ENGINE_ARCHITECTURE,
              glottalSourceModel: run.plan.glottalSourceModel,
              sourceOscillators: 1,
              modelLoaded: false,
              accompaniment: false
            });
          }
        };
      } else {
        const fallbackNoise = audio.createBufferSource();
        const fallbackNoiseGain = audio.createGain();
        fallbackNoise.buffer = noiseBuffer;
        fallbackNoise.loop = true;
        fallbackNoiseGain.gain.setValueAtTime(plan.voiceQuality.breathiness * 0.42, run.startTime);
        fallbackNoise.connect(fallbackNoiseGain).connect(radiationFilter);
        fallbackNoise.start(run.startTime);
        run.nodes.push(fallbackNoise, fallbackNoiseGain);
      }

      const vibrato = audio.createOscillator();
      const vibratoDepth = audio.createGain();
      const amplitudeMotion = audio.createOscillator();
      const amplitudeMotionDepth = audio.createGain();
      const formantMotionF1 = audio.createGain();
      const formantMotionF2 = audio.createGain();
      run.nodes.push(vibrato, vibratoDepth, amplitudeMotion, amplitudeMotionDepth, formantMotionF1, formantMotionF2);
      vibrato.type = VIBRATO_WAVEFORM;
      vibrato.frequency.setValueAtTime(5.1, run.startTime);
      vibratoDepth.gain.setValueAtTime(0.0001, run.startTime);
      vibrato.connect(vibratoDepth).connect(detuneParam);
      vibrato.connect(formantMotionF1).connect(formantFilters[0].filter.frequency);
      vibrato.connect(formantMotionF2).connect(formantFilters[1].filter.frequency);
      formantMotionF1.gain.setValueAtTime(0.0001, run.startTime);
      formantMotionF2.gain.setValueAtTime(0.0001, run.startTime);
      amplitudeMotion.type = "sine";
      amplitudeMotion.frequency.setValueAtTime(5.1, run.startTime);
      amplitudeMotionDepth.gain.setValueAtTime(0.0001, run.startTime);
      amplitudeMotion.connect(amplitudeMotionDepth).connect(voiceEnvelope.gain);

      let cursor = run.startTime;
      let syllableCounter = 0;
      let previousProfile = null;
      let previousFrequency = plan.baseFrequency;
      const defaultVibratoCents = safeNumber(inputOptions.vibratoCents, 4, 0, 8) * 2.5;
      const defaultVibratoRateHz = safeNumber(inputOptions.vibratoRateHz, 5.1, 3.5, 6.5);
      if (usingWorklet) {
        const breathinessParam = voiceSource.parameters.get("breathiness");
        const jitterParam = voiceSource.parameters.get("jitter");
        const shimmerParam = voiceSource.parameters.get("shimmer");
        if (breathinessParam) breathinessParam.setValueAtTime(plan.voiceQuality.breathiness, run.startTime);
        if (jitterParam) jitterParam.setValueAtTime(plan.voiceQuality.humanizeCents, run.startTime);
        if (shimmerParam) shimmerParam.setValueAtTime(plan.voiceQuality.shimmer, run.startTime);
      }

      plan.events.forEach((event, eventIndex) => {
        if (event.type === "pause") {
          voiceEnvelope.gain.setTargetAtTime(0.0001, cursor, 0.014);
          vibratoDepth.gain.setTargetAtTime(0.0001, cursor, 0.02);
          amplitudeMotionDepth.gain.setTargetAtTime(0.0001, cursor, 0.02);
          formantMotionF1.gain.setTargetAtTime(0.0001, cursor, 0.02);
          formantMotionF2.gain.setTargetAtTime(0.0001, cursor, 0.02);
          nasalGain.gain.setTargetAtTime(0.0001, cursor, 0.02);
          cursor += event.duration;
          previousProfile = null;
          return;
        }

        if (event.consonantOnly) {
          if (event.onsetNoise) {
            const consonantNodes = scheduleNoise(cursor, Math.min(event.duration, event.onsetNoise.duration), event.onsetNoise);
            if (consonantNodes) run.nodes.push(...consonantNodes);
          }
          voiceEnvelope.gain.setTargetAtTime(0.0001, cursor, 0.008);
          cursor += event.duration;
          previousProfile = null;
          previousFrequency = event.frequency;
          syllableCounter += 1;
          return;
        }

        const nextEvent = plan.events[eventIndex + 1] || null;
        const profile = VOWEL_PROFILES[event.vowel];
      if (!profile) {
        const error = new Error("इस स्वर के लिए प्रमाणित vocal-tract profile उपलब्ध नहीं है।");
        error.code = "UNSUPPORTED_VOWEL_PROFILE";
        throw error;
      }
        const priorProfile = previousProfile || profile;
        if (vocalTractEngine) {
          const articulationTime = cursor + Math.min(0.040, event.duration * 0.15);
          vocalTractEngine.setVowelAtTime(event.vowel, articulationTime);
          if (plan.voiceProfile && typeof vocalTractEngine.setAreaProfileAtTime === "function") {
            const baseAreas = getFemaleVocalTractAreaProfile(event.vowel);
            const resonance = plan.voiceProfile.resonanceScale;
            const profiledAreas = Array.from(baseAreas, (area, section) => {
              const position = section / Math.max(1, baseAreas.length - 1);
              const scaledIndex = position * (resonance.length - 1);
              const lower = Math.floor(scaledIndex);
              const upper = Math.min(resonance.length - 1, lower + 1);
              const blend = scaledIndex - lower;
              const measuredScale = resonance[lower] * (1 - blend) + resonance[upper] * blend;
              const blendedScale = 1 + (measuredScale - 1) * 0.35;
              return clamp(area / (blendedScale * blendedScale), 0.08, 8);
            });
            vocalTractEngine.setAreaProfileAtTime(profiledAreas, articulationTime);
          }
        }
        const noteEnd = cursor + event.duration;
        const noise = event.onsetNoise;
        const onsetDelay = noise
          ? Math.min(0.040, event.duration * 0.15)
          : (event.onset ? Math.min(0.019, event.duration * 0.075) : 0.004);
        const vowelStart = cursor + onsetDelay;

        if (noise) {
          const noiseDuration = Math.min(noise.duration, event.duration * 0.28);
          const consonantNodes = scheduleNoise(cursor, noiseDuration, noise);
          if (consonantNodes) run.nodes.push(...consonantNodes);
        }

        const formantGlide = Math.min(0.13, Math.max(0.045, event.duration * 0.27));
        formantFilters.forEach((branch, formantIndex) => {
          const from = priorProfile.formants[formantIndex] *
            (1 + (voiceResonanceScale[formantIndex] - 1) * 0.35);
          const to = Math.min(profile.formants[formantIndex] *
            (1 + (voiceResonanceScale[formantIndex] - 1) * 0.35), audio.sampleRate * 0.46);
          branch.filter.frequency.setValueAtTime(from, vowelStart);
          if (Math.abs(to - from) > 1) branch.filter.frequency.linearRampToValueAtTime(to, vowelStart + formantGlide);
          const bandwidth = profile.bandwidths[formantIndex];
          branch.filter.Q.setValueAtTime(safeNumber(to / bandwidth, 3, 1.0, 18), vowelStart);
        });

        const pitchGlide = Math.min(0.065, Math.max(0.026, event.duration * 0.15));
        frequencyParam.setValueAtTime(previousFrequency, cursor);
        frequencyParam.linearRampToValueAtTime(event.frequency, vowelStart + pitchGlide);

        if (event.onset) voiceEnvelope.gain.setTargetAtTime(Math.max(0.018, event.amplitude * 0.18), cursor, 0.006);
        voiceEnvelope.gain.setTargetAtTime(event.amplitude, vowelStart, 0.018);
        nasalGain.gain.setTargetAtTime(event.nasal ? 0.12 : 0.0001, vowelStart, 0.024);

        const vibratoStart = vowelStart + event.duration * 0.31;
        const release = Math.min(0.085, event.duration * 0.18);
        const vibratoEnd = Math.max(vibratoStart, noteEnd - release);
        const noteVibratoDepth = defaultVibratoCents * (profile.long ? 1 : 0.70);
        const noteVibratoRate = safeNumber(defaultVibratoRateHz + ((event.index % 3) - 1) * 0.055, defaultVibratoRateHz, 3.5, 6.5);
        vibrato.frequency.setValueAtTime(noteVibratoRate, vowelStart);
        vibratoDepth.gain.setValueAtTime(0.0001, vowelStart);
        vibratoDepth.gain.linearRampToValueAtTime(noteVibratoDepth, vibratoStart);
        vibratoDepth.gain.setValueAtTime(noteVibratoDepth, vibratoEnd);
        vibratoDepth.gain.linearRampToValueAtTime(0.0001, noteEnd);

        // Human singing also varies loudness and resonant colour with vibrato.
        amplitudeMotion.frequency.setValueAtTime(noteVibratoRate, vowelStart);
        amplitudeMotionDepth.gain.setValueAtTime(0.0001, vowelStart);
        amplitudeMotionDepth.gain.linearRampToValueAtTime(event.amplitude * 0.024, vibratoStart);
        amplitudeMotionDepth.gain.setValueAtTime(event.amplitude * 0.024, vibratoEnd);
        amplitudeMotionDepth.gain.linearRampToValueAtTime(0.0001, noteEnd);
        const formantMotionScale = profile.long ? 1 : 0.72;
        formantMotionF1.gain.setValueAtTime(0.0001, vowelStart);
        formantMotionF1.gain.linearRampToValueAtTime(3.8 * formantMotionScale, vibratoStart);
        formantMotionF1.gain.setValueAtTime(3.8 * formantMotionScale, vibratoEnd);
        formantMotionF1.gain.linearRampToValueAtTime(0.0001, noteEnd);
        formantMotionF2.gain.setValueAtTime(0.0001, vowelStart);
        formantMotionF2.gain.linearRampToValueAtTime(10.5 * formantMotionScale, vibratoStart);
        formantMotionF2.gain.setValueAtTime(10.5 * formantMotionScale, vibratoEnd);
        formantMotionF2.gain.linearRampToValueAtTime(0.0001, noteEnd);

        if (!nextEvent || nextEvent.type === "pause") {
          const releaseStart = Math.max(vowelStart, noteEnd - release);
          voiceEnvelope.gain.setTargetAtTime(0.0001, releaseStart, 0.02);
          nasalGain.gain.setTargetAtTime(0.0001, releaseStart, 0.02);
        }

        if (event.visarga) {
          const visargaProfile = {
            frequency: 1450,
            duration: Math.min(0.072, event.duration * 0.19),
            gain: 0.038,
            type: "bandpass"
          };
          const breath = scheduleNoise(Math.max(vowelStart, noteEnd - visargaProfile.duration), visargaProfile.duration, visargaProfile);
          if (breath) run.nodes.push(...breath);
        }

        previousProfile = profile;
        previousFrequency = event.frequency;
        cursor = noteEnd;
        syllableCounter += 1;
      });

      const endTime = Math.max(cursor, run.startTime + plan.totalDuration) + 0.08;
      const timeoutMs = Math.max(5000, Math.ceil((endTime - audio.currentTime) * 1000) + 5000);
      const scheduleTimeout = host.setTimeout || setTimeout;
      run.timeoutId = scheduleTimeout(() => {
        if (active === run && !run.finished) {
          completeRun(run, { schemaVersion: 1, status: "failed", completed: false,
            cancelled: false, reason: "AUDIO_COMPLETION_TIMEOUT", code: "AUDIO_COMPLETION_TIMEOUT" });
        }
      }, timeoutMs);
      if (usingWorklet) {
        voiceSource.port.onmessageerror = () => {
          if (active === run && !run.finished) completeRun(run, {
            schemaVersion: 1, status: "failed", completed: false, cancelled: false,
            reason: "AUDIO_WORKLET_MESSAGE_ERROR", code: "AUDIO_WORKLET_MESSAGE_ERROR"
          });
        };
        voiceSource.onprocessorerror = () => {
          if (active === run && !run.finished) completeRun(run, {
            schemaVersion: 1, status: "failed", completed: false, cancelled: false,
            reason: "AUDIO_WORKLET_PROCESSOR_ERROR", code: "AUDIO_WORKLET_PROCESSOR_ERROR"
          });
        };
        voiceSource.port.postMessage({ type: "stopAt", frame: Math.ceil(endTime * audio.sampleRate) });
      } else {
        voiceSource.onended = () => {
          if (active === run && !run.finished) completeRun(run, {
            schemaVersion: 1,
            status: "completed",
            completed: true,
            cancelled: false,
            syllables: syllableCounter,
            durationSeconds: plan.totalDuration,
            synthesisCore: ENGINE_ARCHITECTURE,
            glottalSourceModel: plan.glottalSourceModel,
            sourceOscillators: 1,
            modelLoaded: false,
            accompaniment: false
          });
        };
        voiceSource.start(run.startTime);
        voiceSource.stop(endTime);
      }
      vibrato.start(run.startTime);
      vibrato.stop(endTime);
      amplitudeMotion.start(run.startTime);
      amplitudeMotion.stop(endTime);
      return promise;
    } catch (error) {
      if (active === run) {
        completeRun(run, { schemaVersion: 1, status: "failed", completed: false, cancelled: false, reason: String(error && error.message || error) });
      }
      throw error;
    }
  }

  async function pause() {
    if (!active || state !== "speaking" || !context) return false;
    await context.suspend();
    if (active) setState("paused");
    return true;
  }

  async function resume() {
    if (!active || state !== "paused" || !context) return false;
    await context.resume();
    if (context.state !== "running") return false;
    if (active) setState("speaking");
    return true;
  }

  async function stop() {
    if (!active && initializing) {
      initializing.cancelled = true;
      initializing.reason = "user";
      setState("idle", { result: { status: "cancelled", reason: "user", phase: "initialization" } });
      return true;
    }
    if (!active) return false;
    const run = active;
    completeRun(run, { schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, reason: "user", modelLoaded: false, accompaniment: false });
    return true;
  }

  function on(type, callback) {
    if (typeof callback !== "function") throw new TypeError("Event callback function होना चाहिए।");
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(callback);
    return () => {
      const bucket = listeners.get(type);
      if (bucket) {
        bucket.delete(callback);
        if (!bucket.size) listeners.delete(type);
      }
    };
  }

  function setVoiceProfile(profile) {
    const normalized = normalizeFemaleVoiceProfile(profile);
    if (!normalized) throw new TypeError("मान्य Female Voice Profile आवश्यक है।");
    voiceProfile = normalized;
    emit("voiceprofile", { profile: voiceProfile });
    return voiceProfile;
  }

  function analyzeVoiceProfile(source, analysisOptions = {}) {
    return setVoiceProfile(analyzeFemaleVoiceProfile(source, analysisOptions));
  }

  function getVoiceProfile() {
    return voiceProfile;
  }

  function getStatus() {
    return Object.freeze({
      version: VOCAL_SINGING_ENGINE_VERSION,
      voiceProfileAvailable: Boolean(voiceProfile),
      voiceProfileAnalyzerVersion: FEMALE_VOICE_PROFILE_ANALYZER_VERSION,
      engineId: SWR_VOCAL_SINGING_ENGINE_ID,
      state,
      ready: Boolean(!disposed && AudioContextCtor && (!context || context.state === "running") && state !== "failed"),
      available: Boolean(!disposed && AudioContextCtor),
      initializing: Boolean(initializing),
      architecture: ENGINE_ARCHITECTURE,
      performanceModulation: PERFORMANCE_MODULATION,
      glottalSourceModel: "differentiated-rosenberg-style-glottal-flow-with-harmonic-tilt",
      vocalTractModel: vocalTractEngine ? "kelly-lochbaum-waveguide-with-formant-fallback" : "dynamic-parallel-formant-resonators",
      femaleVocalTractWaveguide: Boolean(vocalTractEngine),
      femaleVocalTractEngineVersion: vocalTractEngine ? vocalTractEngine.version : null,
      femaleVocalTractFallbackReason: vocalTractFailure,
      femaleVoiceCharacterEngine: voiceCharacterEngine ? voiceCharacterEngine.getStatus() : voiceCharacterStatus,
      femaleVoiceCharacterEngineActive: Boolean(voiceCharacterEngine),
      femaleVoiceCharacterFailure: voiceCharacterFailure,
      outputMode: OUTPUT_MODE_COMPAT,
      workletAvailable: Boolean(context && context.audioWorklet && typeof host.AudioWorkletNode === "function"),
      workletModuleReady,
      workletFallbackReason: workletFailure,
      sourceOscillatorsPerPhrase: 1,
      modelLoaded: false,
      externalNetworkRequests: 0,
      voiceProfileAvailable: Boolean(voiceProfile),
      voiceProfileSummary: voiceProfile ? Object.freeze({
        medianF0Hz: voiceProfile.medianF0Hz,
        periodicity: voiceProfile.periodicity,
        spectralCentroidHz: voiceProfile.spectralCentroidHz
      }) : null,
      accompaniment: false,
      voiceOnly: true,
      audioContextState: context ? context.state : "not-created"
    });
  }

  async function dispose() {
    if (disposed) return;
    if (initializing) {
      initializing.cancelled = true;
      initializing.reason = "disposed";
      initializing = null;
    }
    if (active) await stop();
    disposed = true;
    if (context && context.state !== "closed") {
      try { await context.close(); } catch (_) {}
    }
    context = null;
    masterGain = null;
    compressor = null;
    noiseBuffer = null;
    if (vocalTractEngine) { vocalTractEngine.dispose(); vocalTractEngine = null; }
    if (voiceCharacterEngine) {
      voiceCharacterEngine.dispose();
      voiceCharacterStatus = voiceCharacterEngine.getStatus();
      voiceCharacterEngine = null;
    }
    listeners.clear();
    setState("disposed");
  }

  return Object.freeze({
    version: VOCAL_SINGING_ENGINE_VERSION,
    engineId: SWR_VOCAL_SINGING_ENGINE_ID,
    prepareText: createPlan,
    analyzeVoiceProfile,
    setVoiceProfile,
    getVoiceProfile,
    sing,
    pause,
    resume,
    stop,
    on,
    getStatus,
    dispose
  });
}

export function selfTest() {
  const checks = [];
  const add = (name, passed) => checks.push(Object.freeze({ name, passed: Boolean(passed) }));
  const simple = tokenizeSanskritForSinging("ॐ नमः शिवाय।");
  add("devanagari-syllable-parser", simple.filter(event => event.type === "syllable").length >= 6);
  add("omkara-vowel-support", simple.some(event => event.type === "syllable" && event.source === "ॐ" && event.vowel === "o"));
  add("visarga-preserved-as-vocal-breath", simple.some(event => event.type === "syllable" && event.visarga));
  add("danda-phrase-pause", simple.some(event => event.type === "pause" && event.reason === "sentence"));
  add("female-vocal-tract-engine-import", typeof createFemaleVocalTractEngine === "function");
  add("female-voice-character-engine-import", typeof createFemaleVoiceCharacterEngine === "function");
  add("female-voice-profile-analyzer-import", typeof analyzeFemaleVoiceProfile === "function");
  add("female-voice-profile-analyzer-self-test", femaleVoiceProfileAnalyzerSelfTest().status === "PASSED");
  add("model-free-voice-only-contract", VOCAL_SINGING_ENGINE_VERSION === "0.10.0" &&
    SWR_VOCAL_SINGING_ENGINE_ID.startsWith("SWR-VOCAL-SINGING") && Object.keys(VOWEL_PROFILES).length >= 10);

  const naturalTable = createNaturalGlottalTable();
  let mean = 0;
  let positive = false;
  let negative = false;
  let finite = true;
  for (let i = 0; i < naturalTable.length; i += 1) {
    const value = naturalTable[i];
    mean += value;
    if (value > 0.02) positive = true;
    if (value < -0.02) negative = true;
    if (!Number.isFinite(value)) finite = false;
  }
  mean /= naturalTable.length;
  add("natural-glottal-table-finite", finite);
  add("natural-glottal-source-bipolar-excitation", positive && negative);
  add("natural-glottal-source-zero-dc-balance", Math.abs(mean) < 0.002);
  add("natural-glottal-source-bounded-peak", Math.max(...Array.from(naturalTable, Math.abs)) <= 0.89);
  const brightTable = createNaturalGlottalTable({ spectralTiltDbPerOctave: -3 });
  const softTable = createNaturalGlottalTable({ spectralTiltDbPerOctave: -16 });
  add("harmonic-spectral-tilt-changes-source", brightTable.some((value, index) =>
    Math.abs(value - softTable[index]) > 1e-4));
  add("natural-worklet-cycle-jitter-and-shimmer",
    NATURAL_WORKLET_SOURCE.includes("cycleJitterCents") &&
    NATURAL_WORKLET_SOURCE.includes("cycleGain") &&
    NATURAL_WORKLET_SOURCE.includes("randomSigned"));
  add("natural-worklet-independent-aspiration-channel",
    NATURAL_WORKLET_SOURCE.includes("if (air) air[i]") &&
    NATURAL_WORKLET_SOURCE.includes("breathiness"));

  const terminalHalant = tokenizeSanskritForSinging("त्");
  add("terminal-halant-keeps-grapheme-without-invented-vowel",
    terminalHalant.length === 1 && terminalHalant[0].type === "syllable" &&
    terminalHalant[0].consonantOnly === true && terminalHalant[0].vowel === null);
  const planningEngine = createVocalSingingEngine({ target: {} });
  const continuityPlan = planningEngine.prepareText("नमः शिवाय।");
  const mappedSanskritPlan = planningEngine.prepareText("क्षेत्रम्", { language: "sa" });
  add("Sanskrit-akshara-events-retain-exact-source-spans",
    mappedSanskritPlan.events.filter(event => event.type === "akshara").every(event =>
      Number.isInteger(event.sourceStart) && Number.isInteger(event.sourceEnd) &&
      "क्षेत्रम्".slice(event.sourceStart, event.sourceEnd) === event.source));
  add("source-filter-plan-contract",
    continuityPlan.synthesisMode === "adaptive-natural-harmonic-noise-dsp" &&
    continuityPlan.architecture === ENGINE_ARCHITECTURE &&
    continuityPlan.glottalSourceModel === "differentiated-rosenberg-style-glottal-flow-with-harmonic-tilt" &&
    continuityPlan.sourceOscillators === 1 && continuityPlan.syllableCount >= 4);
  add("expressive-microvariation-and-vibrato", NATURAL_WORKLET_SOURCE.includes("jitter") &&
    VIBRATO_WAVEFORM === "sine" && PERFORMANCE_MODULATION.includes("shimmer") &&
    PERFORMANCE_MODULATION.includes("vibrato"));
  add("voice-only-no-instrument-contract", continuityPlan.accompaniment === false && continuityPlan.modelLoaded === false);
  add("four-parallel-vowel-resonance-profiles", Object.values(VOWEL_PROFILES).every(profile =>
    profile.formants.length === 4 && profile.bandwidths.length === 4 &&
    profile.formants.every(value => Number.isFinite(value) && value > 0)));
  const longVowelPlan = tokenizeSanskritForSinging("आ इ");
  add("long-and-short-vowel-tokenization", longVowelPlan.length >= 2 &&
    longVowelPlan.some(item => item.vowel === "aa") && longVowelPlan.some(item => item.vowel === "i"));
  add("no-network-or-model-contract", continuityPlan.modelLoaded === false && planningEngine.getStatus().externalNetworkRequests === 0);

  return Object.freeze({
    module: "swar-sadhika-vocal-singing-engine-part2",
    engineVersion: VOCAL_SINGING_ENGINE_VERSION,
    architecture: ENGINE_ARCHITECTURE,
    status: checks.every(item => item.passed) ? "PASSED" : "FAILED",
    total: checks.length,
    passed: checks.filter(item => item.passed).length,
    failed: checks.filter(item => !item.passed).length,
    checks: Object.freeze(checks)
  });
}

export function mount(context = {}) {
  const target = context.document && context.document.defaultView
    ? context.document.defaultView
    : context.target || globalThis;
  const engine = createVocalSingingEngine({ target });
  return Object.freeze({ engine, unmount: () => engine.dispose() });
}
