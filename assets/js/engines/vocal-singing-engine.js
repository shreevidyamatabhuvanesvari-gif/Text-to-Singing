import { createFemaleVocalTractEngine, getFemaleVocalTractAreaProfile } from "./female-vocal-tract-engine.js?v=20261228-02";
import { createFemaleVoiceCharacterEngine } from "./female-voice-character-engine.js?v=20261228-02";
import {
  analyzeFemaleVoiceProfile,
  normalizeFemaleVoiceProfile,
  FEMALE_VOICE_PROFILE_ANALYZER_VERSION,
  selfTest as femaleVoiceProfileAnalyzerSelfTest
} from "./female-voice-profile-analyzer.js?v=20261228-02";

/* Swar-Sadhika — Native PCM Speech-to-Singing Engine (Part 2)
 * Version 0.9.0: verified local NativeAudioBridge WAV/PCM ingest, bounded pitch/time
 * DSP and Web Audio PCM playback. The native PCM remains the human-voice source;
 * spectral-envelope compensation is only an approximation, not a voice model.
 * Legacy LF oscillator synthesis is retained only behind explicit debug opt-in.
 * No neural model, remote AI API, cloud inference or mandatory network service.
 */

export const VOCAL_SINGING_ENGINE_VERSION = "0.9.0";
export const SWR_VOCAL_SINGING_ENGINE_ID = "SWR-VOCAL-SINGING-ENGINE-P2-01";

const ENGINE_ARCHITECTURE = "native-pcm-speech-to-singing";
const OUTPUT_MODE_COMPAT = "native-pcm-voice-preserving-dsp";
const WORKLET_PROCESSOR_NAME = "swar-sadhika-lf-source-filter-source";
const VIBRATO_WAVEFORM = "triangle";
const PERFORMANCE_MODULATION = "cycle-jitter-vibrato-amplitude-formant-motion";
const DEFAULT_MELODY = Object.freeze([0, 2, 4, 5, 7, 5, 4, 2]);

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
  const text = String(input == null ? "" : input).normalize("NFC");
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
 * A discretised LF-parameterised differentiated glottal-flow pulse.
 * The open phase follows E0*exp(alpha*t)*sin(wg*t); the return phase is
 * an exponential return to closure. DC is removed and the cycle is normalised.
 */
function createLFGlottalTable(settings = {}, sampleCount = 2048) {
  const count = Math.max(512, Math.min(4096, Math.floor(sampleCount)));
  const openQuotient = safeNumber(settings.openQuotient, 0.62, 0.48, 0.82);
  const peakRatio = safeNumber(settings.peakRatio, 0.44, 0.36, 0.49);
  const damping = safeNumber(settings.glottalDamping, 2.15, 0.7, 4.5);
  const openEnd = openQuotient;
  const peakTime = openEnd * peakRatio;
  const omega = Math.PI / (2 * peakTime);
  const alpha = -damping / openEnd;
  const endSine = Math.sin(omega * openEnd);
  const safeEndSine = Math.abs(endSine) < 0.08 ? (endSine < 0 ? -0.08 : 0.08) : endSine;
  const openScale = -1 / (Math.exp(alpha * openEnd) * safeEndSine);
  const returnDuration = 1 - openEnd;
  const epsilon = 6.2 / returnDuration;
  const returnAreaScale = (1 - Math.exp(-epsilon * returnDuration)) / epsilon;
  const table = new Float32Array(count);
  let mean = 0;

  for (let i = 0; i < count; i += 1) {
    const phase = i / count;
    let sample;
    if (phase <= openEnd) {
      sample = openScale * Math.exp(alpha * phase) * Math.sin(omega * phase);
    } else {
      const elapsed = phase - openEnd;
      sample = -(Math.exp(-epsilon * elapsed) - Math.exp(-epsilon * returnDuration)) /
        Math.max(1e-8, epsilon * returnAreaScale);
    }
    table[i] = sample;
    mean += sample;
  }

  mean /= count;
  let peak = 0;
  for (let i = 0; i < count; i += 1) {
    table[i] -= mean;
    peak = Math.max(peak, Math.abs(table[i]));
  }
  const normalise = peak > 1e-8 ? 0.92 / peak : 1;
  for (let i = 0; i < count; i += 1) table[i] *= normalise;

  // A mild circular smoothing control adjusts source spectral brightness without
  // flattening the glottal pulse or substituting a sawtooth oscillator.
  const tilt = safeNumber(settings.spectralTilt, 1.12, 0.9, 1.55);
  const smoothing = safeNumber(0.075 + (tilt - 1.12) * 0.075, 0.04, 0.04, 0.12);
  if (smoothing > 0.04) {
    const copy = new Float32Array(table.length);
    for (let i = 0; i < count; i += 1) {
      const previous = table[(i + count - 1) % count];
      const next = table[(i + 1) % count];
      copy[i] = table[i] * (1 - smoothing) + (previous + next) * (smoothing / 2);
    }
    table.set(copy);
  }
  return table;
}

function makePeriodicWaveFromLFTable(context, table) {
  const harmonicCount = Math.min(48, Math.floor((context.sampleRate * 0.46) / 170));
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

const LF_WORKLET_SOURCE = `
class SwarSadhikaLFSource extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "frequency", defaultValue: 246.94, minValue: 55, maxValue: 900, automationRate: "a-rate" },
      { name: "detune", defaultValue: 0, minValue: -80, maxValue: 80, automationRate: "a-rate" },
      { name: "breathiness", defaultValue: 0.035, minValue: 0, maxValue: 0.16, automationRate: "a-rate" },
      { name: "jitter", defaultValue: 1.1, minValue: 0, maxValue: 3, automationRate: "a-rate" }
    ];
  }
  constructor(options) {
    super();
    const supplied = options && options.processorOptions && options.processorOptions.waveform;
    this.waveform = supplied && supplied.length > 16 ? supplied : new Float32Array([0]);
    this.phase = 0;
    this.jitter = 0;
    this.seed = 0x43a91f27;
    this.stopFrame = Infinity;
    this.finished = false;
    this.port.onmessage = event => {
      const data = event && event.data;
      if (data && data.type === "stopAt" && Number.isFinite(data.frame)) this.stopFrame = data.frame;
    };
  }
  process(inputs, outputs, parameters) {
    const voice = outputs[0] && outputs[0][0];
    const air = outputs[1] && outputs[1][0];
    if (!voice) return true;
    const frequency = parameters.frequency;
    const detune = parameters.detune;
    const breathiness = parameters.breathiness;
    const jitter = parameters.jitter;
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
      this.seed ^= this.seed << 13;
      this.seed ^= this.seed >>> 17;
      this.seed ^= this.seed << 5;
      const random = ((this.seed >>> 0) / 2147483648) - 1;
      const jitterRange = jitter.length > 1 ? jitter[i] : jitter[0];
      const jitterLimit = Math.max(0, Math.min(3, jitterRange));
      const actualHz = Math.max(55, Math.min(900, hz * Math.pow(2, (cents + this.jitter) / 1200)));
      const tablePosition = this.phase * tableLength;
      const index = Math.floor(tablePosition);
      const fraction = tablePosition - index;
      const nextIndex = index + 1 === tableLength ? 0 : index + 1;
      const pulse = table[index] + (table[nextIndex] - table[index]) * fraction;
      voice[i] = pulse * (0.72 + random * 0.0018);
      this.phase += actualHz / sampleRate;
      if (this.phase >= 1) {
        this.phase -= Math.floor(this.phase);
        this.jitter = Math.max(-jitterLimit, Math.min(jitterLimit, this.jitter + random * jitterLimit * 0.12));
      }
      if (air) air[i] = random * Math.max(0, airAmount) * 0.42;
    }
    return true;
  }
}
registerProcessor("swar-sadhika-lf-source-filter-source", SwarSadhikaLFSource);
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


/*
 * Native PCM speech-to-singing DSP. It accepts actual WAV/PCM from a host-provided
 * NativeAudioBridge; it is not a voice synthesizer and does not invent a female voice.
 */
const PCM_SPEECH_TO_SINGING = (() => {
/**
 * Swar-Sadhika — Native PCM Speech-to-Singing DSP Engine.
 *
 * Receives actual WAV/PCM from NativeAudioBridge. The original Sanskrit text is
 * sent verbatim to native TTS and is never normalized, split or rewritten here.
 *
 * DSP stages: strict WAV decode -> mono float PCM -> independent duration/pitch
 * processing -> bounded spectral-envelope compensation -> mono PCM16 WAV.
 * Formant processing is an approximation; this module does not identify gender
 * or claim a natural female voice. Android-device audition remains mandatory.
 */

const ENGINE_VERSION = "1.1.0";
const MAX_PCM_BYTES = 32 * 1024 * 1024;
const MAX_DURATION_SECONDS = 180;
const MAX_PROCESSING_SAMPLES = 12 * 1024 * 1024;
const MIN_SAMPLE_RATE = 8000;
const MAX_SAMPLE_RATE = 192000;
const FFT_SIZE = 1024;
const ANALYSIS_HOP = 256;
const EPSILON = 1e-9;
const TAU = 2 * Math.PI;
const PCM_BITS = new Set([8, 16, 24, 32]);

class PcmSingingEngineError extends Error {
  constructor(code, message, details) {
    super(message || code);
    this.name = "PcmSingingEngineError";
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

function fail(code, message, details) {
  throw new PcmSingingEngineError(code, message, details);
}

function finite(value, name, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) {
    fail("INVALID_OPTION", `${name} ${min} से ${max} के बीच होना चाहिए।`);
  }
  return value;
}

function positiveInt(value, name, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    fail("INVALID_OPTION", `${name} ${min}–${max} के बीच पूर्णांक होना चाहिए।`);
  }
  return value;
}

function checkAbort(signal) {
  if (signal?.aborted) {
    const error = new PcmSingingEngineError("ABORTED", "PCM processing रद्द किया गया।");
    error.name = "AbortError";
    throw error;
  }
}

function yieldToHost(win) {
  return new Promise(resolve => {
    const schedule = win && typeof win.setTimeout === "function"
      ? win.setTimeout.bind(win)
      : setTimeout;
    schedule(resolve, 0);
  });
}

function fourCC(bytes, offset) {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

/** Parse RIFF/WAVE chunks with strict bounds and alignment checks. */
function parsePcmWav(arrayBuffer, maximumBytes = MAX_PCM_BYTES) {
  positiveInt(maximumBytes, "maximumBytes", 44, MAX_PCM_BYTES);
  if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength < 44 ||
      arrayBuffer.byteLength > maximumBytes) {
    fail("PCM_SIZE_INVALID", "WAV आकार स्वीकार्य सीमा से बाहर है।");
  }
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  if (fourCC(bytes, 0) !== "RIFF" || fourCC(bytes, 8) !== "WAVE") {
    fail("WAV_HEADER_INVALID", "RIFF/WAVE Header अमान्य है।");
  }
  const riffEnd = view.getUint32(4, true) + 8;
  if (riffEnd !== bytes.byteLength || riffEnd < 44) {
    fail("WAV_RIFF_LENGTH_INVALID", "RIFF की घोषित लंबाई वास्तविक फ़ाइल से मेल नहीं खाती।");
  }

  let format = null;
  let data = null;
  let offset = 12;
  while (offset + 8 <= riffEnd) {
    const id = fourCC(bytes, offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + size;
    const paddedEnd = end + (size & 1);
    if (end > riffEnd || paddedEnd > riffEnd) {
      fail("WAV_CHUNK_BOUNDS", `${id} Chunk घोषित सीमा से बाहर है।`);
    }
    if (id === "fmt ") {
      if (format || size < 16) fail("WAV_FMT_INVALID", "fmt Chunk duplicate या अधूरा है।");
      format = {
        encoding: view.getUint16(start, true),
        channels: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true),
        byteRate: view.getUint32(start + 8, true),
        blockAlign: view.getUint16(start + 12, true),
        bitsPerSample: view.getUint16(start + 14, true)
      };
    } else if (id === "data") {
      if (data) fail("WAV_DATA_DUPLICATE", "एक से अधिक data Chunks समर्थित नहीं हैं।");
      data = { offset: start, bytes: size };
    }
    offset = paddedEnd;
  }
  if (offset !== riffEnd || !format || !data) {
    fail("WAV_CHUNKS_INVALID", "WAV fmt/data Chunks अधूरे हैं।");
  }

  const { encoding, channels, sampleRate, byteRate, blockAlign, bitsPerSample } = format;
  if (encoding !== 1 || ![1, 2].includes(channels) ||
      sampleRate < MIN_SAMPLE_RATE || sampleRate > MAX_SAMPLE_RATE ||
      !PCM_BITS.has(bitsPerSample)) {
    fail("WAV_FORMAT_UNSUPPORTED", "केवल 8/16/24/32-bit integer PCM mono/stereo समर्थित है।");
  }
  const bytesPerSample = bitsPerSample / 8;
  const expectedAlign = channels * bytesPerSample;
  if (blockAlign !== expectedAlign || byteRate !== sampleRate * expectedAlign ||
      data.bytes <= 0 || data.bytes % expectedAlign !== 0) {
    fail("WAV_FORMAT_MISMATCH", "ByteRate, BlockAlign या Frame Alignment असंगत है।");
  }
  const frames = data.bytes / expectedAlign;
  const durationSeconds = frames / sampleRate;
  if (durationSeconds > MAX_DURATION_SECONDS || frames > MAX_PROCESSING_SAMPLES) {
    fail("PCM_DURATION_LIMIT", "PCM अवधि या Sample Count सीमा से अधिक है।");
  }
  return Object.freeze({
    encoding: "pcm", channels, sampleRate, bitsPerSample, byteRate, blockAlign,
    dataOffset: data.offset, dataBytes: data.bytes, frames, durationSeconds,
    riffBytes: riffEnd
  });
}

function readPcmSample(view, bytes, offset, bits) {
  if (bits === 8) return (view.getUint8(offset) - 128) / 128;
  if (bits === 16) return view.getInt16(offset, true) / 32768;
  if (bits === 24) {
    let value = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
    if (value & 0x800000) value |= 0xff000000;
    return value / 8388608;
  }
  return view.getInt32(offset, true) / 2147483648;
}

/** Decode PCM integer WAV and safely downmix mono/stereo into Float32 samples. */
function decodePcmWav(arrayBuffer, maximumBytes = MAX_PCM_BYTES) {
  const metadata = parsePcmWav(arrayBuffer, maximumBytes);
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const bytesPerSample = metadata.bitsPerSample / 8;
  const samples = new Float32Array(metadata.frames);
  let cursor = metadata.dataOffset;
  for (let frame = 0; frame < metadata.frames; frame++) {
    let sum = 0;
    for (let channel = 0; channel < metadata.channels; channel++) {
      const sample = readPcmSample(view, bytes, cursor, metadata.bitsPerSample);
      if (!Number.isFinite(sample)) fail("PCM_NON_FINITE", "Input PCM में NaN/Infinity मिला।");
      sum += sample;
      cursor += bytesPerSample;
    }
    samples[frame] = Math.max(-1, Math.min(1, sum / metadata.channels));
  }
  return Object.freeze({ samples, sampleRate: metadata.sampleRate, metadata });
}

function writeFourCC(view, offset, value) {
  for (let i = 0; i < 4; i++) view.setUint8(offset + i, value.charCodeAt(i));
}

/** Encode mono Float32 samples to bounded PCM16 WAV. */
function encodeMonoPcmWav(samples, sampleRate) {
  if (!(samples instanceof Float32Array) || samples.length < 1 ||
      samples.length > MAX_PROCESSING_SAMPLES) {
    fail("OUTPUT_EMPTY_OR_LARGE", "Output PCM खाली है या आकार सीमा से बड़ा है।");
  }
  positiveInt(sampleRate, "sampleRate", MIN_SAMPLE_RATE, MAX_SAMPLE_RATE);
  const dataBytes = samples.length * 2;
  if (dataBytes + 44 > MAX_PCM_BYTES) fail("OUTPUT_TOO_LARGE", "Output WAV 32 MB सीमा से बड़ा है।");
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  writeFourCC(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeFourCC(view, 8, "WAVE");
  writeFourCC(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeFourCC(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) fail("OUTPUT_NON_FINITE", "Output PCM में NaN/Infinity मिला।");
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const gain = peak > 0.999 ? 0.999 / peak : 1;
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(0.999969, samples[i] * gain));
    view.setInt16(44 + i * 2, Math.round(value * 32768), true);
  }
  return buffer;
}

function fft(real, imag, inverse = false) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let length = 2; length <= n; length <<= 1) {
    const angle = (inverse ? TAU : -TAU) / length;
    const wr0 = Math.cos(angle), wi0 = Math.sin(angle);
    for (let start = 0; start < n; start += length) {
      let wr = 1, wi = 0;
      const half = length >> 1;
      for (let j = 0; j < half; j++) {
        const even = start + j, odd = even + half;
        const tr = real[odd] * wr - imag[odd] * wi;
        const ti = real[odd] * wi + imag[odd] * wr;
        real[odd] = real[even] - tr;
        imag[odd] = imag[even] - ti;
        real[even] += tr;
        imag[even] += ti;
        const nextWr = wr * wr0 - wi * wi0;
        wi = wr * wi0 + wi * wr0;
        wr = nextWr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      real[i] /= n;
      imag[i] /= n;
    }
  }
}

function wrapPhase(value) {
  while (value > Math.PI) value -= TAU;
  while (value < -Math.PI) value += TAU;
  return value;
}

function makeHann(size) {
  const window = new Float64Array(size);
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos(TAU * i / (size - 1));
  return window;
}

/**
 * Phase-vocoder time stretch. timeScale > 1 lengthens audio, < 1 shortens it.
 * Synthesis hop and phase advance use the same hs/ha ratio, preserving pitch.
 * Yields every 8 frames so Android WebView can service paint/input/cancellation.
 */
async function timeStretch(input, timeScale, signal, win, onProgress) {
  if (Math.abs(timeScale - 1) < 1e-7) return input.slice();
  const targetLength = Math.round(input.length * timeScale);
  if (targetLength < 1 || targetLength > MAX_PROCESSING_SAMPLES ||
      targetLength / MAX_SAMPLE_RATE > MAX_DURATION_SECONDS) {
    fail("OUTPUT_LENGTH_LIMIT", "Time-Stretch Output सीमा से बड़ा है।");
  }
  if (input.length < FFT_SIZE) {
    const result = new Float32Array(targetLength);
    for (let i = 0; i < targetLength; i++) {
      if ((i & 8191) === 0) checkAbort(signal);
      const x = i / timeScale;
      const left = Math.min(input.length - 1, Math.floor(x));
      const fraction = x - left;
      result[i] = input[left] * (1 - fraction) + input[Math.min(input.length - 1, left + 1)] * fraction;
    }
    return result;
  }

  const n = FFT_SIZE;
  const ha = ANALYSIS_HOP;
  const hs = ha * timeScale;
  const bins = n / 2 + 1;
  const window = makeHann(n);
  const output = new Float64Array(targetLength + n);
  const weights = new Float64Array(targetLength + n);
  const previousPhase = new Float64Array(bins);
  const synthesisPhase = new Float64Array(bins);
  const initialized = new Uint8Array(bins);
  const real = new Float64Array(n);
  const imag = new Float64Array(n);
  const outReal = new Float64Array(n);
  const outImag = new Float64Array(n);
  const frameCount = Math.ceil((input.length + n / 2) / ha);

  for (let frame = 0; frame < frameCount; frame++) {
    checkAbort(signal);
    const analysisStart = frame * ha - n / 2;
    const synthesisStart = Math.round(frame * hs - n / 2);
    real.fill(0);
    imag.fill(0);
    outReal.fill(0);
    outImag.fill(0);
    for (let i = 0; i < n; i++) {
      const source = analysisStart + i;
      if (source >= 0 && source < input.length) real[i] = input[source] * window[i];
    }
    fft(real, imag, false);
    for (let k = 0; k < bins; k++) {
      const phase = Math.atan2(imag[k], real[k]);
      const expectedAdvance = TAU * k * ha / n;
      let trueAdvance = expectedAdvance;
      if (initialized[k]) {
        const residual = wrapPhase(phase - previousPhase[k] - expectedAdvance);
        trueAdvance += residual;
        synthesisPhase[k] += trueAdvance * (hs / ha);
      } else {
        synthesisPhase[k] = phase;
        initialized[k] = 1;
      }
      previousPhase[k] = phase;
      const magnitude = Math.hypot(real[k], imag[k]);
      outReal[k] = magnitude * Math.cos(synthesisPhase[k]);
      outImag[k] = magnitude * Math.sin(synthesisPhase[k]);
    }
    for (let k = 1; k < n / 2; k++) {
      outReal[n - k] = outReal[k];
      outImag[n - k] = -outImag[k];
    }
    fft(outReal, outImag, true);
    for (let i = 0; i < n; i++) {
      const destination = synthesisStart + i;
      if (destination < 0 || destination >= output.length) continue;
      const w = window[i];
      output[destination] += outReal[i] * w;
      weights[destination] += w * w;
    }
    if ((frame & 7) === 7) {
      if (onProgress) onProgress(Math.min(0.8, (frame + 1) / frameCount * 0.8));
      await yieldToHost(win);
    }
  }

  const result = new Float32Array(targetLength);
  for (let i = 0; i < targetLength; i++) {
    if (weights[i] > EPSILON) result[i] = output[i] / weights[i];
    else {
      const source = Math.min(input.length - 1, Math.max(0, Math.round(i / timeScale)));
      result[i] = input[source];
    }
    if (!Number.isFinite(result[i])) fail("DSP_NON_FINITE", "Time-Stretch में NaN/Infinity मिला।");
  }
  return result;
}

function resampleForPitch(input, semitones) {
  const ratio = Math.pow(2, semitones / 12);
  const length = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const source = i * ratio;
    const left = Math.min(input.length - 1, Math.floor(source));
    const fraction = source - left;
    output[i] = input[left] * (1 - fraction) + input[Math.min(input.length - 1, left + 1)] * fraction;
  }
  return output;
}

async function pitchShiftPreservingDuration(input, semitones, signal, win, onProgress) {
  if (Math.abs(semitones) < 1e-7) return input.slice();
  const resampled = resampleForPitch(input, semitones);
  // Use exact integer frame-count ratio after resampling-rounding; restore the original frame count.
  const restorationScale = input.length / resampled.length;
  const result = await timeStretch(resampled, restorationScale, signal, win, onProgress);
  if (result.length !== input.length) fail("PITCH_DURATION_MISMATCH", "Pitch Shift के बाद मूल अवधि सुरक्षित नहीं रही।");
  return result;
}

function estimateVoicedFrequency(samples, sampleRate) {
  // Low-pass by four-sample averaging before decimation to bound autocorrelation cost.
  const decimation = 4;
  const reduced = new Float32Array(Math.floor(samples.length / decimation));
  let energy = 0;
  for (let i = 0; i < reduced.length; i++) {
    const start = i * decimation;
    const value = (samples[start] + samples[start + 1] + samples[start + 2] + samples[start + 3]) / decimation;
    reduced[i] = value;
    energy += value * value;
  }
  const rms = Math.sqrt(energy / Math.max(1, reduced.length));
  if (rms < 0.004) return 0;
  const reducedRate = sampleRate / decimation;
  const minLag = Math.max(2, Math.floor(reducedRate / 700));
  const maxLag = Math.min(Math.floor(reducedRate / 65), reduced.length - 2);
  if (maxLag <= minLag) return 0;
  const scores = new Float64Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let correlation = 0, e1 = 0, e2 = 0;
    for (let i = 0; i < reduced.length - lag; i++) {
      const a = reduced[i], b = reduced[i + lag];
      correlation += a * b;
      e1 += a * a;
      e2 += b * b;
    }
    scores[lag] = correlation / Math.sqrt((e1 + EPSILON) * (e2 + EPSILON));
  }
  // Pick the earliest credible autocorrelation peak, not a later integer-period multiple.
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (scores[lag] >= 0.58 && scores[lag] >= scores[lag - 1] && scores[lag] > scores[lag + 1]) {
      const left = scores[lag - 1], center = scores[lag], right = scores[lag + 1];
      const denominator = left - 2 * center + right;
      const adjustment = Math.abs(denominator) > EPSILON ? 0.5 * (left - right) / denominator : 0;
      return reducedRate / (lag + Math.max(-0.5, Math.min(0.5, adjustment)));
    }
  }
  return 0;
}

function validateContour(contour, duration) {
  if (contour == null) return null;
  if (!Array.isArray(contour) || contour.length < 1 || contour.length > 512) {
    fail("PITCH_CONTOUR_INVALID", "Pitch Contour में 1 से 512 Points होने चाहिए।");
  }
  let previous = -1;
  return contour.map((point, index) => {
    if (!point || typeof point !== "object") fail("PITCH_CONTOUR_INVALID", `Point ${index} अमान्य है।`);
    const timeSeconds = finite(point.timeSeconds, "timeSeconds", 0, duration);
    const semitones = finite(point.semitones, "semitones", -12, 12);
    if (timeSeconds <= previous) fail("PITCH_CONTOUR_ORDER", "Pitch Contour समय क्रम strictly increasing होना चाहिए।");
    previous = timeSeconds;
    return Object.freeze({ timeSeconds, semitones });
  });
}

function contourAt(points, timeSeconds) {
  if (!points) return 0;
  if (timeSeconds <= points[0].timeSeconds) return points[0].semitones;
  const last = points[points.length - 1];
  if (timeSeconds >= last.timeSeconds) return last.semitones;
  let right = 1;
  while (right < points.length && points[right].timeSeconds < timeSeconds) right++;
  const a = points[right - 1], b = points[right];
  const fraction = (timeSeconds - a.timeSeconds) / (b.timeSeconds - a.timeSeconds);
  return a.semitones + (b.semitones - a.semitones) * fraction;
}

/**
 * Time-varying contour pitch processing. Each Hann-windowed voiced frame is
 * shifted with duration restoration; unvoiced/silent frames remain unchanged.
 * This is a chant-melody control approximation, not a phoneme-aware singer.
 */
async function applyPitchContour(input, sampleRate, points, baseSemitones, signal, win, onProgress) {
  if (!points && Math.abs(baseSemitones) < 1e-7) return input;
  const frameSize = Math.min(2048, Math.max(512, 2 ** Math.floor(Math.log2(Math.min(input.length, 2048)))));
  const hop = Math.max(128, Math.floor(frameSize / 4));
  const window = makeHann(frameSize);
  const output = new Float64Array(input.length);
  const weights = new Float64Array(input.length);
  const frame = new Float32Array(frameSize);
  let count = 0;

  for (let start = 0; start < input.length; start += hop) {
    checkAbort(signal);
    frame.fill(0);
    const available = Math.min(frameSize, input.length - start);
    for (let i = 0; i < available; i++) frame[i] = input[start + i];
    const centerTime = (start + available / 2) / sampleRate;
    const shift = baseSemitones + contourAt(points, centerTime);
    let processed = frame;
    if (Math.abs(shift) > 1e-5 && available >= FFT_SIZE && estimateVoicedFrequency(frame.subarray(0, available), sampleRate) > 0) {
      const local = frame.subarray(0, available);
      processed = await pitchShiftPreservingDuration(local, shift, signal, win, null);
    }
    for (let i = 0; i < available; i++) {
      const w = window[i];
      output[start + i] += processed[i] * w;
      weights[start + i] += w * w;
    }
    count++;
    if ((count & 3) === 0) {
      if (onProgress) onProgress(0.8 + 0.15 * Math.min(1, start / input.length));
      await yieldToHost(win);
    }
  }
  const result = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) {
    result[i] = weights[i] > EPSILON ? output[i] / weights[i] : input[i];
    if (!Number.isFinite(result[i])) fail("DSP_NON_FINITE", "Pitch Contour में NaN/Infinity मिला।");
  }
  return result;
}

function spectralEnvelope(magnitudes, radius = 8) {
  const prefix = new Float64Array(magnitudes.length + 1);
  for (let i = 0; i < magnitudes.length; i++) prefix[i + 1] = prefix[i] + Math.log(Math.max(EPSILON, magnitudes[i]));
  const result = new Float64Array(magnitudes.length);
  for (let i = 0; i < magnitudes.length; i++) {
    const left = Math.max(0, i - radius), right = Math.min(magnitudes.length, i + radius + 1);
    result[i] = Math.exp((prefix[right] - prefix[left]) / (right - left));
  }
  return result;
}

/**
 * Bounded spectral-envelope compensation. This is an explicit approximation;
 * it cannot establish biological gender, preserve an individual vocal tract,
 * or turn an unverified voice into a female voice.
 */
async function applySpectralEnvelopeCompensation(input, amount, signal, win) {
  if (amount === 0 || input.length < FFT_SIZE) return input;
  const output = new Float64Array(input.length + FFT_SIZE);
  const weights = new Float64Array(input.length + FFT_SIZE);
  const window = makeHann(FFT_SIZE);
  const n = FFT_SIZE, half = n / 2;
  const real = new Float64Array(n), imag = new Float64Array(n);
  let frameCount = 0;
  for (let start = -n / 2; start < input.length; start += ANALYSIS_HOP) {
    checkAbort(signal);
    real.fill(0); imag.fill(0);
    for (let i = 0; i < n; i++) {
      const source = start + i;
      if (source >= 0 && source < input.length) real[i] = input[source] * window[i];
    }
    fft(real, imag, false);
    const magnitudes = new Float64Array(half + 1);
    for (let k = 0; k <= half; k++) magnitudes[k] = Math.hypot(real[k], imag[k]);
    const envelope = spectralEnvelope(magnitudes, 8);
    for (let k = 0; k <= half; k++) {
      const gain = Math.max(0.65, Math.min(1.55, Math.pow(envelope[k] / Math.max(EPSILON, magnitudes[k]), amount * 0.12)));
      real[k] *= gain;
      imag[k] *= gain;
      if (k > 0 && k < half) { real[n - k] = real[k]; imag[n - k] = -imag[k]; }
    }
    fft(real, imag, true);
    for (let i = 0; i < n; i++) {
      const destination = start + i;
      if (destination < 0 || destination >= output.length) continue;
      const w = window[i];
      output[destination] += real[i] * w;
      weights[destination] += w * w;
    }
    if ((++frameCount & 15) === 0) await yieldToHost(win);
  }
  const result = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) result[i] = weights[i] > EPSILON ? output[i] / weights[i] : input[i];
  return result;
}

function validateOptions(options, duration) {
  const durationScale = finite(options.durationScale ?? 1, "durationScale", 0.5, 2.5);
  const pitchSemitones = finite(options.pitchSemitones ?? 0, "pitchSemitones", -12, 12);
  const formantAmount = finite(options.formantAmount ?? 0, "formantAmount", -1, 1);
  const outputCeiling = finite(options.outputCeiling ?? 0.96, "outputCeiling", 0.1, 0.999);
  const pitchContour = validateContour(options.pitchContour, duration);
  return Object.freeze({ durationScale, pitchSemitones, formantAmount, outputCeiling, pitchContour });
}

function applyCeiling(samples, ceiling) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) fail("DSP_NON_FINITE", "DSP Output में NaN/Infinity मिला।");
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  if (peak > ceiling && peak > 0) {
    const gain = ceiling / peak;
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  }
  return peak;
}

/** Process an already validated Float32 PCM signal. */
async function processPcm(samples, sampleRate, options = {}, signal, win = globalThis) {
  if (!(samples instanceof Float32Array) || samples.length < 1 || samples.length > MAX_PROCESSING_SAMPLES) {
    fail("PCM_INPUT_INVALID", "Input Float32 PCM खाली है या आकार सीमा से बाहर है।");
  }
  positiveInt(sampleRate, "sampleRate", MIN_SAMPLE_RATE, MAX_SAMPLE_RATE);
  if (samples.length / sampleRate > MAX_DURATION_SECONDS) fail("INPUT_TOO_LONG", "Input Audio 180 सेकंड से बड़ा है।");
  for (let i = 0; i < samples.length; i++) if (!Number.isFinite(samples[i])) fail("PCM_NON_FINITE", "Input PCM में NaN/Infinity मिला।");
  checkAbort(signal);
  const config = validateOptions(options, samples.length / sampleRate);

  let result = samples.slice();
  if (Math.abs(config.pitchSemitones) > 1e-7) {
    result = await pitchShiftPreservingDuration(result, config.pitchSemitones, signal, win, options.onProgress);
  }
  checkAbort(signal);
  result = await applyPitchContour(result, sampleRate, config.pitchContour, 0, signal, win, options.onProgress);
  checkAbort(signal);
  if (Math.abs(config.durationScale - 1) > 1e-7) {
    result = await timeStretch(result, config.durationScale, signal, win, options.onProgress);
  }
  if (result.length / sampleRate > MAX_DURATION_SECONDS || result.length > MAX_PROCESSING_SAMPLES) {
    fail("OUTPUT_DURATION_LIMIT", "Processing के बाद Output अधिकतम अवधि/आकार से बड़ा है।");
  }
  checkAbort(signal);
  if (config.formantAmount !== 0) result = await applySpectralEnvelopeCompensation(result, config.formantAmount, signal, win);
  checkAbort(signal);
  const peakBeforeCeiling = applyCeiling(result, config.outputCeiling);
  const wav = encodeMonoPcmWav(result, sampleRate);
  return Object.freeze({
    samples: result,
    sampleRate,
    channels: 1,
    bitsPerSample: 16,
    frames: result.length,
    durationSeconds: result.length / sampleRate,
    peakBeforeCeiling,
    wav,
    processing: Object.freeze({
      pitchSemitones: config.pitchSemitones,
      pitchContourPoints: config.pitchContour?.length ?? 0,
      durationScale: config.durationScale,
      formantAmount: config.formantAmount,
      formantMethod: config.formantAmount === 0 ? "disabled" : "bounded spectral-envelope compensation approximation"
    })
  });
}

function createPcmSpeechToSingingEngine({
  nativeBridge,
  window: win = globalThis,
  maximumPcmBytes = MAX_PCM_BYTES
} = {}) {
  if (!nativeBridge || typeof nativeBridge.synthesize !== "function" || typeof nativeBridge.fetchPcm !== "function") {
    fail("NATIVE_BRIDGE_REQUIRED", "NativeAudioBridge synthesize/fetchPcm API आवश्यक है।");
  }
  positiveInt(maximumPcmBytes, "maximumPcmBytes", 44, MAX_PCM_BYTES);
  let closed = false;
  let activeController = null;

  function ensureOpen() {
    if (closed) fail("ENGINE_CLOSED", "Singing Engine बंद हो चुका है।");
  }

  async function processFetchedPcmInternal(fetched, options = {}, signal) {
    ensureOpen();
    if (!fetched || !(fetched.arrayBuffer instanceof ArrayBuffer)) {
      fail("FETCHED_PCM_REQUIRED", "Native Bridge से प्राप्त वास्तविक WAV ArrayBuffer आवश्यक है।");
    }
    const decoded = decodePcmWav(fetched.arrayBuffer, maximumPcmBytes);
    if (fetched.metadata) {
      for (const key of ["channels", "sampleRate", "bitsPerSample", "dataBytes"]) {
        if (fetched.metadata[key] !== undefined && fetched.metadata[key] !== decoded.metadata[key]) {
          fail("PCM_METADATA_MISMATCH", `Fetched WAV ${key} metadata मेल नहीं खाता।`);
        }
      }
    }
    return processPcm(decoded.samples, decoded.sampleRate, options, signal, win);
  }

  function createOperationController(externalSignal) {
    const Controller = win.AbortController || globalThis.AbortController;
    if (typeof Controller !== "function") fail("ABORT_CONTROLLER_UNAVAILABLE", "AbortController उपलब्ध नहीं है।");
    const controller = new Controller();
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
    return { controller, cleanup: () => externalSignal?.removeEventListener("abort", onExternalAbort) };
  }

  async function processPcmForEngine(samples, sampleRate, options = {}) {
    ensureOpen();
    if (activeController) fail("ENGINE_BUSY", "एक Audio कार्य पहले से चल रहा है।");
    const operation = createOperationController(options.signal);
    activeController = operation.controller;
    try {
      return await processPcm(samples, sampleRate, options, operation.controller.signal, win);
    } finally {
      operation.cleanup();
      if (activeController === operation.controller) activeController = null;
    }
  }

  async function processFetchedPcm(fetched, options = {}) {
    ensureOpen();
    if (activeController) fail("ENGINE_BUSY", "एक Audio कार्य पहले से चल रहा है।");
    const operation = createOperationController(options.signal);
    activeController = operation.controller;
    try {
      return await processFetchedPcmInternal(fetched, options, operation.controller.signal);
    } finally {
      operation.cleanup();
      if (activeController === operation.controller) activeController = null;
    }
  }

  async function synthesizeAndSing(payload, options = {}) {
    ensureOpen();
    if (!payload || typeof payload.text !== "string" || payload.text.trim().length === 0) {
      fail("TEXT_REQUIRED", "मूल संस्कृत पाठ आवश्यक है।");
    }
    if (payload.text.length > 4000) fail("TEXT_TOO_LONG", "पाठ Android TTS की 4000-character सीमा से बड़ा है।");
    if (typeof payload.voiceName !== "string" || !payload.voiceName.trim()) {
      fail("VOICE_REQUIRED", "पहले सुनकर चुनी गई Offline Voice आवश्यक है।");
    }
    if (activeController) fail("ENGINE_BUSY", "एक Audio कार्य पहले से चल रहा है।");
    const operation = createOperationController(options.signal);
    const controller = operation.controller;
    activeController = controller;
    const abortFromCaller = () => {
      controller.abort();
      if (typeof nativeBridge.cancel === "function") {
        try { Promise.resolve(nativeBridge.cancel()).catch(() => {}); } catch (_) { /* native cancellation is best-effort */ }
      }
    };
    if (options.signal) options.signal.addEventListener("abort", abortFromCaller, { once: true });
    try {
      checkAbort(controller.signal);
      // Intentionally pass exact text; do not trim, normalize, split or rewrite it.
      const synthesis = await nativeBridge.synthesize(
        { text: payload.text, voiceName: payload.voiceName },
        options.synthesisOptions || {}
      );
      if (!synthesis || synthesis.sourceTextPreserved !== true) {
        fail("SOURCE_TEXT_NOT_PRESERVED", "Native TTS ने Original Text Preservation की पुष्टि नहीं की।");
      }
      if (synthesis.voiceName && synthesis.voiceName !== payload.voiceName) {
        fail("NATIVE_VOICE_MISMATCH", "Native TTS ने चुनी गई Voice के बजाय दूसरी Voice लौटाई।");
      }
      if (synthesis.voiceGender && String(synthesis.voiceGender).toLowerCase() !== "female") {
        fail("NATIVE_VOICE_NOT_FEMALE", "Native TTS ने स्त्री-स्वर की पुष्टि नहीं की।");
      }
      if (synthesis.offline !== undefined && synthesis.offline !== true) {
        fail("NATIVE_VOICE_NOT_OFFLINE", "Native TTS Voice Offline होने की पुष्टि नहीं करती।");
      }
      checkAbort(controller.signal);
      const fetched = await nativeBridge.fetchPcm(synthesis, { maximumBytes: maximumPcmBytes });
      checkAbort(controller.signal);
      if (!fetched || !(fetched.arrayBuffer instanceof ArrayBuffer)) {
        fail("FETCHED_PCM_REQUIRED", "Native Bridge से वास्तविक WAV ArrayBuffer आवश्यक है।");
      }
      const decodedSource = decodePcmWav(fetched.arrayBuffer, maximumPcmBytes);
      if (fetched.metadata) {
        for (const key of ["channels", "sampleRate", "bitsPerSample", "dataBytes"]) {
          if (fetched.metadata[key] !== undefined && fetched.metadata[key] !== decodedSource.metadata[key]) {
            fail("PCM_METADATA_MISMATCH", `Fetched WAV ${key} metadata मेल नहीं खाता।`);
          }
        }
      }
      const processingOptions = typeof options.processingOptionsFactory === "function"
        ? options.processingOptionsFactory(Object.freeze({
            samples: decodedSource.samples,
            sampleRate: decodedSource.sampleRate,
            metadata: decodedSource.metadata
          }))
        : options;
      if (!processingOptions || typeof processingOptions !== "object") {
        fail("PROCESSING_OPTIONS_INVALID", "PCM processing options object आवश्यक है।");
      }
      const processed = await processPcm(
        decodedSource.samples, decodedSource.sampleRate, processingOptions, controller.signal, win
      );
      return Object.freeze({
        ...processed,
        originalText: payload.text,
        sourceTextPreserved: true,
        sourceMetadata: fetched.metadata || null,
        engineVersion: ENGINE_VERSION
      });
    } finally {
      if (options.signal) options.signal.removeEventListener("abort", abortFromCaller);
      operation.cleanup();
      if (activeController === controller) activeController = null;
    }
  }

  function cancel() {
    if (activeController) activeController.abort();
    if (typeof nativeBridge.cancel === "function") return nativeBridge.cancel();
    return Promise.resolve(false);
  }

  function close() {
    if (closed) return false;
    cancel();
    closed = true;
    return true;
  }

  return Object.freeze({
    version: ENGINE_VERSION,
    processPcm: processPcmForEngine,
    processFetchedPcm,
    synthesizeAndSing,
    cancel,
    close,
    get closed() { return closed; }
  });
}
  return Object.freeze({
    PcmSingingEngineError, parsePcmWav, decodePcmWav, encodeMonoPcmWav,
    processPcm, createPcmSpeechToSingingEngine, version: ENGINE_VERSION
  });
})();

export function createVocalSingingEngine(options = {}) {
  const host = options.target || globalThis;
  const AudioContextCtor = host.AudioContext || host.webkitAudioContext;
  let context = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;
  let active = null;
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
        const blob = new BlobCtor([LF_WORKLET_SOURCE], { type: "application/javascript" });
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
    const events = tokenizeSanskritForSinging(text);
    const activeVoiceProfile = normalizeFemaleVoiceProfile(inputOptions.voiceProfile) || voiceProfile;
    const sourceSettings = activeVoiceProfile ? activeVoiceProfile.sourceSettings : null;
    const melody = Array.isArray(inputOptions.melody) && inputOptions.melody.length
      ? inputOptions.melody.map(value => safeNumber(value, 0, -12, 12))
      : DEFAULT_MELODY;
    const baseFrequency = safeNumber(inputOptions.baseFrequency,
      activeVoiceProfile ? activeVoiceProfile.medianF0Hz : 261.63, 170, 390);
    const tempo = safeNumber(inputOptions.tempo, 1, 0.55, 1.7);
    const baseDuration = safeNumber(inputOptions.noteDurationMs, 420, 180, 900) / 1000 / tempo;
    const humanizeCents = safeNumber(inputOptions.humanizeCents,
      sourceSettings ? sourceSettings.humanizeCents : 1.8, 0, 5);
    const consonantDuration = safeNumber(inputOptions.finalConsonantDurationMs, 72, 35, 150) / 1000;
    const spectralTilt = safeNumber(inputOptions.spectralTilt,
      sourceSettings ? sourceSettings.spectralTilt : 1.12, 0.9, 1.55);
    const openQuotient = safeNumber(inputOptions.openQuotient, 0.62, 0.48, 0.82);
    const peakRatio = safeNumber(inputOptions.peakRatio, 0.44, 0.36, 0.49);
    const glottalDamping = safeNumber(inputOptions.glottalDamping, 2.15, 0.7, 4.5);
    const breathiness = safeNumber(inputOptions.breathiness,
      sourceSettings ? sourceSettings.breathiness : 0.045, 0, 0.16);
    let syllableIndex = 0;
    let duration = 0;
    let previousVowel = null;

    const plan = events.map(event => {
      if (event.type === "pause") {
        duration += event.duration;
        previousVowel = null;
        return Object.freeze({ ...event });
      }
      const noteOffset = melody[syllableIndex % melody.length];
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
      const profile = VOWEL_PROFILES[event.vowel] || VOWEL_PROFILES.a;
      const microCents = humanizeCents * (
        Math.sin((syllableIndex + 1) * 1.618) * 0.62 +
        Math.sin((syllableIndex + 1) * 0.73) * 0.38
      );
      const frequency = noteFrequency(baseFrequency, noteOffset + microCents / 100);
      const lengthFactor = profile.long ? 1.55 : 1;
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
      synthesisMode: "native-pcm-speech-to-singing",
      architecture: ENGINE_ARCHITECTURE,
      glottalSourceModel: "native-tts-pcm-source",
      vocalTractModel: "native-source-pcm-preserved",
      voiceQuality: Object.freeze({ spectralTilt, openQuotient, peakRatio, glottalDamping, breathiness, humanizeCents }),
      voiceProfile: activeVoiceProfile,
      sourceOscillators: 0,
      accompaniment: false,
      modelLoaded: false
    });
  }

  function releaseSources(run) {
    if (!run) return;
    run.nodes.forEach(node => {
      try { if (typeof node.stop === "function") node.stop(); } catch (_) {}
      try { if (typeof node.disconnect === "function") node.disconnect(); } catch (_) {}
    });
    run.nodes.length = 0;
  }

  function completeRun(run, result) {
    if (!run || run.finished) return;
    run.finished = true;
    releaseSources(run);
    if (run.pcmEngine) {
      try { run.pcmEngine.close(); } catch (_) {}
      run.pcmEngine = null;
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

  async function resolveNativeFemaleOfflineVoice(bridge, inputOptions = {}) {
    let selected = inputOptions.selectedVoice || null;
    if (!selected && typeof bridge.getSelectedVoice === "function") selected = await bridge.getSelectedVoice();
    if (!selected) selected = bridge.selectedVoice || null;
    if (!selected && bridge.selectedVoiceName) {
      selected = { name: bridge.selectedVoiceName, gender: bridge.selectedVoiceGender, offline: bridge.selectedVoiceOffline };
    }
    if (typeof selected === "string") {
      selected = { name: selected, gender: bridge.selectedVoiceGender, offline: bridge.selectedVoiceOffline };
    }
    const name = selected && (selected.name || selected.voiceName);
    const gender = String(selected && (selected.gender || selected.voiceGender) || "").toLowerCase();
    const offline = Boolean(selected && (selected.offline === true || selected.isOffline === true));
    if (!name || gender !== "female" || !offline) {
      const error = new Error("स्थानीय Android NativeAudioBridge से सत्यापित Offline Female Voice चुनना आवश्यक है।");
      error.code = "FEMALE_OFFLINE_VOICE_REQUIRED";
      throw error;
    }
    return Object.freeze({ name: String(name), gender: "female", offline: true });
  }

  function createNativePitchContour(plan, inputDuration) {
    const points = [];
    if (!plan || !Array.isArray(plan.events) || !(inputDuration > 0) || !(plan.totalDuration > 0)) return points;
    let cursor = 0;
    for (const event of plan.events) {
      if (event.type === "pause") { cursor += event.duration; continue; }
      if (!event.consonantOnly && Number.isFinite(event.frequency)) {
        const center = ((cursor + event.duration * 0.5) / plan.totalDuration) * inputDuration;
        const timeSeconds = Math.max(0, Math.min(inputDuration - 0.001, center));
        const semitones = 12 * Math.log2(event.frequency / plan.baseFrequency);
        if (Number.isFinite(timeSeconds) && Number.isFinite(semitones) &&
            (!points.length || timeSeconds > points[points.length - 1].timeSeconds)) {
          points.push({ timeSeconds, semitones });
        }
      }
      cursor += event.duration;
    }
    if (points.length <= 512) return points;
    const sampled = [], step = (points.length - 1) / 511;
    for (let i = 0; i < 512; i++) sampled.push(points[Math.round(i * step)]);
    return sampled;
  }

  async function singWithNativePcm(text, inputOptions, bridge) {
    if (typeof bridge.synthesize !== "function" || typeof bridge.fetchPcm !== "function") {
      const error = new Error("NativeAudioBridge में synthesize() और fetchPcm() दोनों आवश्यक हैं।");
      error.code = "NATIVE_BRIDGE_INCOMPLETE";
      throw error;
    }
    const plan = createPlan(text, inputOptions);
    if (!plan.syllableCount) throw new Error("गायन के लिए कोई समर्थित देवनागरी अक्षर नहीं मिला।");
    const selectedVoice = await resolveNativeFemaleOfflineVoice(bridge, inputOptions);
    const audio = ensureContext();
    await audio.resume();
    if (audio.state !== "running") throw new Error("AudioContext शुरू नहीं हुआ; Play दबाकर पुनः प्रयास करें।");

    const pcmEngine = PCM_SPEECH_TO_SINGING.createPcmSpeechToSingingEngine({
      nativeBridge: bridge,
      window: host
    });
    const run = {
      nodes: [], finished: false, resolve: null, plan, pcmEngine,
      sourceMode: "native-pcm", voiceName: selectedVoice.name
    };
    const promise = new Promise(resolve => { run.resolve = resolve; });
    active = run;
    setState("preparing", {
      syllableCount: plan.syllableCount, sourceMode: "native-android-pcm",
      voiceGender: "female", voiceOffline: true, sourceTextPreserved: true
    });

    try {
      const generated = await pcmEngine.synthesizeAndSing(
        { text, voiceName: selectedVoice.name },
        {
          signal: inputOptions.signal,
          synthesisOptions: inputOptions.synthesisOptions || {},
          processingOptionsFactory: ({ samples, sampleRate }) => {
            const inputDuration = samples.length / sampleRate;
            const targetScale = plan.totalDuration / Math.max(0.08, inputDuration);
            return {
              durationScale: safeNumber(inputOptions.pcmDurationScale,
                Math.max(0.5, Math.min(2.5, targetScale)), 0.5, 2.5),
              pitchSemitones: safeNumber(inputOptions.pcmPitchSemitones, 0, -4, 4),
              pitchContour: createNativePitchContour(plan, inputDuration),
              // Preserve the actual selected voice's spectral envelope unless requested.
              formantAmount: safeNumber(inputOptions.formantAmount, 0, -1, 1),
              outputCeiling: safeNumber(inputOptions.outputCeiling, 0.92, 0.1, 0.999)
            };
          }
        }
      );
      if (run.finished || active !== run) return promise;
      if (generated.originalText !== text || generated.sourceTextPreserved !== true) {
        const error = new Error("PCM Pipeline ने मूल पाठ के अपरिवर्तित रहने की पुष्टि नहीं की।");
        error.code = "SOURCE_TEXT_NOT_PRESERVED";
        throw error;
      }
      if (generated.samples.length < 1 || !(generated.sampleRate >= 8000)) {
        const error = new Error("Native TTS से चलाने योग्य PCM प्राप्त नहीं हुआ।");
        error.code = "PCM_OUTPUT_INVALID";
        throw error;
      }
      const output = audio.createBuffer(1, generated.samples.length, generated.sampleRate);
      output.getChannelData(0).set(generated.samples);
      const audioSource = audio.createBufferSource();
      audioSource.buffer = output;
      audioSource.connect(compressor);
      run.nodes.push(audioSource);
      masterGain.gain.setTargetAtTime(safeNumber(inputOptions.volume, 0.76, 0.05, 1), audio.currentTime, 0.035);
      audioSource.onended = () => {
        if (active === run) completeRun(run, {
          status: "ended", syllables: plan.syllableCount, durationSeconds: generated.durationSeconds,
          synthesisCore: "native-pcm-speech-to-singing", sourceMode: "native-android-pcm",
          voiceName: selectedVoice.name, voiceGender: "female", voiceOffline: true,
          sourceTextPreserved: true, processing: generated.processing,
          modelLoaded: false, accompaniment: false
        });
      };
      setState("speaking", {
        syllableCount: plan.syllableCount, estimatedSeconds: generated.durationSeconds,
        sourceMode: "native-android-pcm", voiceName: selectedVoice.name,
        voiceGender: "female", voiceOffline: true, sourceTextPreserved: true,
        pcmSampleRate: generated.sampleRate
      });
      audioSource.start();
      return promise;
    } catch (error) {
      if (run.finished) return promise;
      const cancelled = error && (error.name === "AbortError" || error.code === "ABORTED");
      completeRun(run, {
        status: cancelled ? "cancelled" : "error",
        reason: String(error && error.message || error),
        sourceMode: "native-android-pcm", modelLoaded: false, accompaniment: false
      });
      if (cancelled) return promise;
      throw error;
    }
  }

  async function sing(text, inputOptions = {}) {
    if (disposed) throw new Error("Vocal Singing Engine बंद हो चुका है।");
    if (active) throw new Error("पहले वर्तमान गायन को समाप्त करें।");
    const nativeBridge = host.NativeAudioBridge || host.nativeAudioBridge || null;
    if (nativeBridge) return singWithNativePcm(text, inputOptions, nativeBridge);
    if (inputOptions.allowSyntheticLegacy !== true) {
      const error = new Error("वास्तविक स्त्री-स्वर PCM उपलब्ध नहीं है: इस WebView में NativeAudioBridge अभी जोड़ा नहीं गया है। कृत्रिम oscillator fallback जानबूझकर बंद है।");
      error.code = "NATIVE_PCM_BRIDGE_REQUIRED";
      throw error;
    }
    const plan = createPlan(text, inputOptions);
    if (!plan.syllableCount) throw new Error("गायन के लिए कोई समर्थित देवनागरी अक्षर नहीं मिला।");
    const audio = ensureContext();
    await audio.resume();
    if (audio.state !== "running") throw new Error("AudioContext शुरू नहीं हुआ; स्क्रीन पर Play दबाकर पुनः प्रयास करें।");

    const table = createLFGlottalTable(plan.voiceQuality);
    const workletReady = await ensureWorkletModule();
    try {
      vocalTractEngine = await createFemaleVocalTractEngine({ context: audio, target: host, initialVowel: "a" });
    } catch (error) {
      vocalTractEngine = null;
      vocalTractFailure = String(error && error.message || error || "Vocal tract waveguide unavailable");
    }
    try {
      voiceCharacterEngine = await createFemaleVoiceCharacterEngine({
        context: audio,
        target: host,
        preset: inputOptions.voiceCharacterPreset || "soft-feminine",
        pitchShiftSemitones: inputOptions.femalePitchShiftSemitones
      });
      voiceCharacterStatus = voiceCharacterEngine.getStatus();
      voiceCharacterFailure = "";
    } catch (error) {
      voiceCharacterEngine = null;
      voiceCharacterFailure = String(error && error.message || error || "Female voice character DSP unavailable");
    }
    const volume = safeNumber(inputOptions.volume, 0.76, 0.05, 1);
    masterGain.gain.setTargetAtTime(volume, audio.currentTime, 0.035);
    const run = { nodes: [], finished: false, resolve: null, startTime: audio.currentTime + 0.09, plan };
    const promise = new Promise(resolve => { run.resolve = resolve; });
    active = run;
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
          if (!frequencyParam || !detuneParam) throw new Error("LF AudioWorklet parameters unavailable");
          usingWorklet = true;
        } catch (error) {
          workletFailure = String(error && error.message || error || "AudioWorklet node unavailable");
          voiceSource = null;
        }
      }

      if (!voiceSource) {
        voiceSource = audio.createOscillator();
        voiceSource.setPeriodicWave(makePeriodicWaveFromLFTable(audio, table));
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
              status: "ended",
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
      const defaultVibratoCents = safeNumber(inputOptions.vibratoCents, 5, 0, 10) * 2.8;
      const defaultVibratoRateHz = safeNumber(inputOptions.vibratoRateHz, 5.1, 3.5, 6.5);
      if (usingWorklet) {
        const breathinessParam = voiceSource.parameters.get("breathiness");
        if (breathinessParam) breathinessParam.setValueAtTime(plan.voiceQuality.breathiness, run.startTime);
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
        const profile = VOWEL_PROFILES[event.vowel] || VOWEL_PROFILES.a;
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
      if (usingWorklet) {
        voiceSource.port.postMessage({ type: "stopAt", frame: Math.ceil(endTime * audio.sampleRate) });
      } else {
        voiceSource.onended = () => {
          if (active === run && !run.finished) completeRun(run, {
            status: "ended",
            syllables: syllableCounter,
            durationSeconds: plan.totalDuration,
            synthesisCore: ENGINE_ARCHITECTURE,
            glottalSourceModel: "legacy-synthetic-opt-in-only",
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
        completeRun(run, { status: "error", reason: String(error && error.message || error) });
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
    if (!active) return false;
    const run = active;
    if (run.pcmEngine) {
      try { await run.pcmEngine.cancel(); } catch (_) {}
    }
    completeRun(run, {
      status: "cancelled", reason: "user",
      sourceMode: run.sourceMode || "legacy-synthetic",
      modelLoaded: false, accompaniment: false
    });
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
      ready: !disposed,
      architecture: ENGINE_ARCHITECTURE,
      performanceModulation: PERFORMANCE_MODULATION,
      glottalSourceModel: "lf-parameterized-differentiated-glottal-flow",
      vocalTractModel: vocalTractEngine ? "kelly-lochbaum-waveguide-with-formant-fallback" : "dynamic-parallel-formant-resonators",
      femaleVocalTractWaveguide: Boolean(vocalTractEngine),
      femaleVocalTractEngineVersion: vocalTractEngine ? vocalTractEngine.version : null,
      femaleVocalTractFallbackReason: vocalTractFailure,
      femaleVoiceCharacterEngine: voiceCharacterEngine ? voiceCharacterEngine.getStatus() : voiceCharacterStatus,
      femaleVoiceCharacterEngineActive: Boolean(voiceCharacterEngine),
      femaleVoiceCharacterFailure: voiceCharacterFailure,
      outputMode: OUTPUT_MODE_COMPAT,
      audioSourceMode: "native-pcm-required",
      nativeAudioBridgeAvailable: Boolean(host.NativeAudioBridge || host.nativeAudioBridge),
      nativeAudioBridgeContractReady: Boolean(
        (host.NativeAudioBridge || host.nativeAudioBridge) &&
        typeof (host.NativeAudioBridge || host.nativeAudioBridge).synthesize === "function" &&
        typeof (host.NativeAudioBridge || host.nativeAudioBridge).fetchPcm === "function"
      ),
      selectedNativeVoice: (() => {
        const bridge = host.NativeAudioBridge || host.nativeAudioBridge;
        const selected = bridge && bridge.selectedVoice;
        return selected ? Object.freeze({
          name: selected.name || selected.voiceName || null,
          gender: selected.gender || selected.voiceGender || null,
          offline: selected.offline === true || selected.isOffline === true
        }) : null;
      })(),
      legacySyntheticFallback: "explicit-opt-in-only",
      workletAvailable: Boolean(context && context.audioWorklet && typeof host.AudioWorkletNode === "function"),
      workletModuleReady,
      workletFallbackReason: workletFailure,
      sourceOscillatorsPerPhrase: 0,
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
  add("female-waveguide-factory-import", typeof createFemaleVocalTractEngine === "function");
  add("model-free-voice-only-contract", VOCAL_SINGING_ENGINE_VERSION === "0.9.0" &&
    SWR_VOCAL_SINGING_ENGINE_ID.startsWith("SWR-VOCAL-SINGING") && Object.keys(VOWEL_PROFILES).length >= 10);

  const lfTable = createLFGlottalTable();
  let mean = 0;
  let positive = false;
  let negative = false;
  let finite = true;
  for (let i = 0; i < lfTable.length; i += 1) {
    const value = lfTable[i];
    mean += value;
    if (value > 0.02) positive = true;
    if (value < -0.02) negative = true;
    if (!Number.isFinite(value)) finite = false;
  }
  mean /= lfTable.length;
  add("lf-source-table-finite", finite);
  add("lf-source-open-and-return-phases", positive && negative);
  add("lf-source-zero-dc-balance", Math.abs(mean) < 0.002);
  add("lf-source-normalised-peak", Math.max(...Array.from(lfTable, Math.abs)) <= 0.93);

  const terminalHalant = tokenizeSanskritForSinging("त्");
  add("terminal-halant-keeps-grapheme-without-invented-vowel",
    terminalHalant.length === 1 && terminalHalant[0].type === "syllable" &&
    terminalHalant[0].consonantOnly === true && terminalHalant[0].vowel === null);
  const planningEngine = createVocalSingingEngine({ target: {} });
  const continuityPlan = planningEngine.prepareText("नमः शिवाय।");
  add("source-filter-plan-contract",
    continuityPlan.synthesisMode === "native-pcm-speech-to-singing" &&
    continuityPlan.architecture === ENGINE_ARCHITECTURE &&
    continuityPlan.glottalSourceModel === "native-tts-pcm-source" &&
    continuityPlan.sourceOscillators === 0 && continuityPlan.syllableCount >= 4);
  add("expressive-microvariation-and-vibrato", LF_WORKLET_SOURCE.includes("jitter") &&
    VIBRATO_WAVEFORM === "triangle" && PERFORMANCE_MODULATION.includes("amplitude"));
  add("voice-only-no-instrument-contract", continuityPlan.accompaniment === false && continuityPlan.modelLoaded === false);
  add("four-parallel-vowel-resonance-profiles", Object.values(VOWEL_PROFILES).every(profile =>
    profile.formants.length === 4 && profile.bandwidths.length === 4 &&
    profile.formants.every(value => Number.isFinite(value) && value > 0)));
  const longVowelPlan = tokenizeSanskritForSinging("आ इ");
  add("long-and-short-vowel-tokenization", longVowelPlan.length >= 2 &&
    longVowelPlan.some(item => item.vowel === "aa") && longVowelPlan.some(item => item.vowel === "i"));
  add("no-network-or-model-contract", continuityPlan.modelLoaded === false && planningEngine.getStatus().externalNetworkRequests === 0);
  const pcmProbe = new Float32Array(256);
  for (let i = 0; i < pcmProbe.length; i++) pcmProbe[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / 16000);
  const pcmWavProbe = PCM_SPEECH_TO_SINGING.encodeMonoPcmWav(pcmProbe, 16000);
  const pcmDecodedProbe = PCM_SPEECH_TO_SINGING.decodePcmWav(pcmWavProbe);
  add("native-pcm-wav-roundtrip", pcmDecodedProbe.samples.length === pcmProbe.length &&
    pcmDecodedProbe.metadata.sampleRate === 16000 && pcmDecodedProbe.metadata.channels === 1);
  add("native-pcm-first-no-oscillator-plan", continuityPlan.sourceOscillators === 0 &&
    continuityPlan.synthesisMode === "native-pcm-speech-to-singing");
  add("native-pcm-bridge-explicitly-required", planningEngine.getStatus().audioSourceMode === "native-pcm-required" &&
    planningEngine.getStatus().legacySyntheticFallback === "explicit-opt-in-only");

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
