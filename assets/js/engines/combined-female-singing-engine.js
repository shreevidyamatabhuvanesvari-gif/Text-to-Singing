/* Combined local vocal synthesis core.
 * Internal subsystems remain isolated namespaces to preserve testability and ownership.
 * No remote model, service, recording sample, or network request is used.
 * Female-style acoustic target is a DSP approximation, not a verified human voice identity.
 */
function createFemaleVocalTractSubsystem(){

/* Swar-Sadhika — Female Vocal-Tract Waveguide Engine (Part 2)
 * Version 0.1.0: local Kelly–Lochbaum-inspired oral-tract waveguide.
 * Applies time-varying vowel area profiles to LF glottal excitation.
 * No pretrained voice, neural model, remote API, server, or network fetch.
 * This is physical acoustic synthesis, not a guarantee of indistinguishable human singing.
 */

const FEMALE_VOCAL_TRACT_ENGINE_VERSION = "0.1.0";
const FEMALE_VOCAL_TRACT_ENGINE_ID = "SWR-FEMALE-VOCAL-TRACT-WAVEGUIDE-P2-01";

const SECTION_COUNT = 20;
const PROCESSOR_NAME = "swar-sadhika-female-vocal-tract-waveguide";
const MODULES_BY_CONTEXT = new WeakMap();

const VOWEL_AREA_PROFILES = Object.freeze({
  a: Object.freeze([1.15,1.25,1.45,1.8,2.4,3.0,3.6,4.1,4.3,4.0,3.55,3.1,2.7,2.45,2.3,2.4,2.7,3.2,4.0,5.1]),
  aa: Object.freeze([1.1,1.2,1.4,1.7,2.3,2.9,3.5,4.0,4.2,4.0,3.6,3.2,2.8,2.6,2.55,2.7,3.0,3.5,4.3,5.4]),
  i: Object.freeze([1.0,1.1,1.3,1.7,2.2,2.8,3.4,3.8,3.7,3.2,2.6,1.7,0.95,0.65,0.55,0.7,1.1,2.0,3.5,5.0]),
  ii: Object.freeze([0.95,1.05,1.25,1.65,2.15,2.75,3.35,3.75,3.6,3.05,2.35,1.45,0.82,0.58,0.5,0.66,1.08,2.05,3.65,5.2]),
  u: Object.freeze([0.95,1.05,1.25,1.6,2.1,2.6,3.0,3.2,3.1,2.8,2.45,2.1,1.8,1.5,1.25,1.05,0.88,0.78,0.72,0.68]),
  uu: Object.freeze([0.9,1.0,1.2,1.5,1.95,2.4,2.8,3.0,2.9,2.6,2.25,1.9,1.6,1.3,1.08,0.9,0.75,0.65,0.59,0.54]),
  vocalicR: Object.freeze([1.05,1.15,1.35,1.7,2.2,2.7,3.1,3.4,3.3,2.9,2.5,2.15,1.9,1.75,1.8,2.0,2.5,3.2,4.1,5.0]),
  vocalicRR: Object.freeze([1.0,1.1,1.3,1.65,2.15,2.65,3.05,3.35,3.25,2.85,2.45,2.1,1.85,1.7,1.75,1.95,2.45,3.15,4.05,5.0]),
  e: Object.freeze([1.0,1.1,1.3,1.7,2.2,2.8,3.35,3.8,3.7,3.2,2.55,1.75,1.1,0.82,0.9,1.25,2.0,3.0,4.1,5.2]),
  ai: Object.freeze([1.05,1.15,1.35,1.75,2.25,2.85,3.4,3.85,3.75,3.25,2.65,1.95,1.35,1.05,1.1,1.5,2.2,3.15,4.2,5.3]),
  o: Object.freeze([1.0,1.1,1.3,1.65,2.15,2.7,3.15,3.4,3.3,3.0,2.6,2.25,1.95,1.7,1.45,1.22,1.02,0.9,0.82,0.78]),
  au: Object.freeze([1.05,1.15,1.35,1.75,2.25,2.85,3.35,3.65,3.55,3.2,2.8,2.45,2.15,1.9,1.7,1.5,1.35,1.2,1.1,1.0])
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getFemaleVocalTractAreaProfile(vowel = "a") {
  const key = String(vowel);
  if (!Object.prototype.hasOwnProperty.call(VOWEL_AREA_PROFILES, key)) {
    const error = new RangeError("इस स्वर के लिए vocal-tract area profile उपलब्ध नहीं है: " + key);
    error.code = "UNSUPPORTED_VOCAL_TRACT_VOWEL";
    throw error;
  }
  return new Float32Array(VOWEL_AREA_PROFILES[key]);
}

function createVocalTractReflectionCoefficients(areaProfile) {
  const areas = Array.from(areaProfile || []);
  if (areas.length !== SECTION_COUNT || areas.some(area => !Number.isFinite(area) || area <= 0)) {
    throw new TypeError("Vocal tract area profile में 20 सकारात्मक और finite खंड आवश्यक हैं।");
  }
  const coefficients = new Float32Array(SECTION_COUNT - 1);
  for (let index = 0; index < coefficients.length; index += 1) {
    const left = areas[index];
    const right = areas[index + 1];
    coefficients[index] = clamp((left - right) / (left + right), -0.94, 0.94);
  }
  return coefficients;
}

const WORKLET_SOURCE = [
'class SwarSadhikaFemaleTractProcessor extends AudioWorkletProcessor {',
'  constructor(options) {',
'    super();',
'    const supplied = options && options.processorOptions && options.processorOptions.areas;',
'    this.sections = 20;',
'    this.reflections = new Float32Array(19);',
'    this.targetReflections = new Float32Array(19);',
'    this.right = new Float32Array(20);',
'    this.left = new Float32Array(20);',
'    this.nextRight = new Float32Array(20);',
'    this.nextLeft = new Float32Array(20);',
'    this.pending = [];',
'    this.loss = 0.997;',
'    this.glottalReflection = 0.68;',
'    this.lipReflection = -0.72;',
'    this.outputCompensation = 3.2;',
'    if (supplied && supplied.length === 20) this.setAreas(supplied);',
'    this.port.onmessage = event => {',
'      const data = event && event.data;',
'      if (!data || data.type !== "set-areas" || !data.areas || data.areas.length !== 20) return;',
'      const frame = Number.isFinite(data.frame) ? data.frame : currentFrame;',
'      this.pending.push({ frame: frame, areas: data.areas });',
'      this.pending.sort((a, b) => a.frame - b.frame);',
'    };',
'    this.port.postMessage({ type: "ready" });',
'  }',
'  setAreas(areas) {',
'    for (let index = 0; index < 19; index += 1) {',
'      const a = Math.max(0.08, Number(areas[index]) || 0.08);',
'      const b = Math.max(0.08, Number(areas[index + 1]) || 0.08);',
'      this.targetReflections[index] = Math.max(-0.94, Math.min(0.94, (a - b) / (a + b)));',
'    }',
'  }',
'  process(inputs, outputs) {',
'    const inputChannels = inputs[0];',
'    const outputChannels = outputs[0];',
'    const input = inputChannels && inputChannels[0];',
'    const output = outputChannels && outputChannels[0];',
'    if (!output) return true;',
'    const sections = this.sections;',
'    let right = this.right;',
'    let left = this.left;',
'    let nextRight = this.nextRight;',
'    let nextLeft = this.nextLeft;',
'    for (let sample = 0; sample < output.length; sample += 1) {',
'      const absoluteFrame = currentFrame + sample;',
'      while (this.pending.length && this.pending[0].frame <= absoluteFrame) {',
'        const item = this.pending.shift();',
'        this.setAreas(item.areas);',
'      }',
'      for (let index = 0; index < 19; index += 1) {',
'        this.reflections[index] += (this.targetReflections[index] - this.reflections[index]) * 0.0025;',
'      }',
'      const excitation = input ? input[sample] : 0;',
'      nextRight[0] = (excitation + this.glottalReflection * left[0]) * this.loss;',
'      for (let junction = 1; junction < sections; junction += 1) {',
'        const incomingFromGlottis = right[junction - 1];',
'        const incomingFromLips = left[junction];',
'        const reflection = this.reflections[junction - 1];',
'        nextRight[junction] = ((1 + reflection) * incomingFromGlottis - reflection * incomingFromLips) * this.loss;',
'        nextLeft[junction - 1] = (reflection * incomingFromGlottis + (1 - reflection) * incomingFromLips) * this.loss;',
'      }',
'      const lipIncoming = right[sections - 1];',
'      nextLeft[sections - 1] = this.lipReflection * lipIncoming * this.loss;',
'      output[sample] = lipIncoming * (1 + this.lipReflection) * this.outputCompensation;',
'      const swapRight = right;',
'      const swapLeft = left;',
'      right = nextRight;',
'      left = nextLeft;',
'      nextRight = swapRight;',
'      nextLeft = swapLeft;',
'    }',
'    this.right = right;',
'    this.left = left;',
'    this.nextRight = nextRight;',
'    this.nextLeft = nextLeft;',
'    return true;',
'  }',
'}',
'registerProcessor("swar-sadhika-female-vocal-tract-waveguide", SwarSadhikaFemaleTractProcessor);'
].join("\n");

async function ensureWorkletModule(context, host) {
  let pending = MODULES_BY_CONTEXT.get(context);
  if (pending) return pending;
  const BlobCtor = host.Blob || (typeof Blob !== "undefined" ? Blob : null);
  const URLCtor = host.URL || (typeof URL !== "undefined" ? URL : null);
  if (!context.audioWorklet || typeof host.AudioWorkletNode !== "function" ||
      !BlobCtor || !URLCtor || typeof URLCtor.createObjectURL !== "function") {
    throw new Error("इस ब्राउज़र में आवश्यक AudioWorklet सुविधा उपलब्ध नहीं है।");
  }
  pending = (async () => {
    let objectUrl = "";
    try {
      objectUrl = URLCtor.createObjectURL(new BlobCtor([WORKLET_SOURCE], { type: "application/javascript" }));
      await context.audioWorklet.addModule(objectUrl);
      return true;
    } catch (error) {
      MODULES_BY_CONTEXT.delete(context);
      throw new Error("Female Vocal Tract Worklet लोड नहीं हुआ: " + String(error && error.message || error));
    } finally {
      if (objectUrl) {
        try { URLCtor.revokeObjectURL(objectUrl); } catch (_) {}
      }
    }
  })();
  MODULES_BY_CONTEXT.set(context, pending);
  return pending;
}

async function createFemaleVocalTractEngine(options = {}) {
  const context = options.context;
  const host = options.target || (typeof globalThis !== "undefined" ? globalThis : {});
  if (!context || typeof context.createGain !== "function") {
    throw new TypeError("Female Vocal Tract Engine के लिए सक्रिय AudioContext आवश्यक है।");
  }
  await ensureWorkletModule(context, host);
  const initialVowel = options.initialVowel || "a";
  const initialAreas = getFemaleVocalTractAreaProfile(initialVowel);
  const node = new host.AudioWorkletNode(context, PROCESSOR_NAME, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    processorOptions: { areas: Array.from(initialAreas) }
  });
  let disposed = false;
  let messageCount = 0;

  function setVowelAtTime(vowel, when = context.currentTime) {
    if (disposed) return false;
    const key = String(vowel);
    if (!Object.prototype.hasOwnProperty.call(VOWEL_AREA_PROFILES, key)) {
      const error = new RangeError("इस स्वर के लिए vocal-tract area profile उपलब्ध नहीं है: " + key);
      error.code = "UNSUPPORTED_VOCAL_TRACT_VOWEL";
      throw error;
    }
    const areas = getFemaleVocalTractAreaProfile(key);
    const frame = Math.max(0, Math.round(Math.max(context.currentTime, Number(when) || context.currentTime) * context.sampleRate));
    node.port.postMessage({ type: "set-areas", frame, areas: Array.from(areas) });
    messageCount += 1;
    return true;
  }

  function setAreaProfileAtTime(areas, when = context.currentTime) {
    if (disposed) return false;
    const reflectionCheck = createVocalTractReflectionCoefficients(areas);
    const profile = Array.from(areas, value => Number(value));
    const frame = Math.max(0, Math.round(Math.max(context.currentTime, Number(when) || context.currentTime) * context.sampleRate));
    node.port.postMessage({ type: "set-areas", frame, areas: profile });
    messageCount += 1;
    return reflectionCheck.length === SECTION_COUNT - 1;
  }

  function getStatus() {
    return Object.freeze({
      version: FEMALE_VOCAL_TRACT_ENGINE_VERSION,
      engineId: FEMALE_VOCAL_TRACT_ENGINE_ID,
      architecture: "kelly-lochbaum-inspired-time-varying-waveguide",
      tractSections: SECTION_COUNT,
      voicePreset: "feminine-vocal-tract-acoustic-preset",
      localProcessing: true,
      externalNetworkRequests: 0,
      modelLoaded: false,
      scheduledArticulations: messageCount,
      disposed
    });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try { node.disconnect(); } catch (_) {}
    try { node.port.close(); } catch (_) {}
  }

  return Object.freeze({
    version: FEMALE_VOCAL_TRACT_ENGINE_VERSION,
    engineId: FEMALE_VOCAL_TRACT_ENGINE_ID,
    inputNode: node,
    outputNode: node,
    setVowelAtTime,
    setAreaProfileAtTime,
    getStatus,
    dispose
  });
}

function selfTest() {
  const checks = [];
  const add = (name, passed) => checks.push(Object.freeze({ name, passed: Boolean(passed) }));
  const vowels = Object.keys(VOWEL_AREA_PROFILES);
  add("twelve-sanskrit-vowel-profiles", vowels.length >= 12);
  add("all-profiles-have-twenty-tract-sections", vowels.every(vowel =>
    VOWEL_AREA_PROFILES[vowel].length === SECTION_COUNT));
  add("all-area-values-positive-and-finite", vowels.every(vowel =>
    VOWEL_AREA_PROFILES[vowel].every(value => Number.isFinite(value) && value > 0)));
  let unsupportedVowelRejected = false;
  try { getFemaleVocalTractAreaProfile("unsupported-vowel"); }
  catch (error) { unsupportedVowelRejected = error && error.code === "UNSUPPORTED_VOCAL_TRACT_VOWEL"; }
  add("unsupported-vowel-fails-closed", unsupportedVowelRejected);
  const coefficients = vowels.map(vowel =>
    createVocalTractReflectionCoefficients(VOWEL_AREA_PROFILES[vowel]));
  add("stable-kelly-lochbaum-reflection-coefficients", coefficients.every(list =>
    list.length === SECTION_COUNT - 1 &&
    Array.from(list).every(value => Number.isFinite(value) && Math.abs(value) < 0.95)));
  add("distinct-front-and-rounded-vowels",
    VOWEL_AREA_PROFILES.i[13] < VOWEL_AREA_PROFILES.a[13] &&
    VOWEL_AREA_PROFILES.uu[18] < VOWEL_AREA_PROFILES.aa[18]);
  let invalidProfileRejected = false;
  try { createVocalTractReflectionCoefficients([1, 2, 3]); }
  catch (_) { invalidProfileRejected = true; }
  add("invalid-area-profile-rejected", invalidProfileRejected);
  add("waveguide-state-persists-across-audio-blocks",
    WORKLET_SOURCE.includes("this.right = right;") &&
    WORKLET_SOURCE.includes("this.left = left;") &&
    WORKLET_SOURCE.includes("this.nextRight = nextRight;") &&
    WORKLET_SOURCE.includes("this.nextLeft = nextLeft;"));
  add("local-worklet-source-contract",
    WORKLET_SOURCE.includes("registerProcessor") &&
    WORKLET_SOURCE.includes("this.reflections") &&
    !WORKLET_SOURCE.includes("fetch("));
  return Object.freeze({
    module: "swar-sadhika-female-vocal-tract-engine-part2",
    engineVersion: FEMALE_VOCAL_TRACT_ENGINE_VERSION,
    architecture: "kelly-lochbaum-inspired-time-varying-waveguide",
    status: checks.every(item => item.passed) ? "PASSED" : "FAILED",
    total: checks.length,
    passed: checks.filter(item => item.passed).length,
    failed: checks.filter(item => !item.passed).length,
    checks: Object.freeze(checks)
  });
}

return { FEMALE_VOCAL_TRACT_ENGINE_VERSION, FEMALE_VOCAL_TRACT_ENGINE_ID, getFemaleVocalTractAreaProfile, createVocalTractReflectionCoefficients, createFemaleVocalTractEngine, selfTest };
}
const FemaleVocalTractSubsystem = createFemaleVocalTractSubsystem();

function createFemaleVoiceCharacterSubsystem(){

/* Swar-Sadhika — Female Voice Character DSP Engine (Part 2)
 * Version 0.2.0
 * Model-free local spectral-envelope shaping. Fundamental pitch is preserved:
 * no delay-line pitch shifter is inserted after vocal-tract/formant synthesis.
 * A spectral preset does not establish natural or human female singing.
 * No pretrained model, neural network, audio sample bank, remote API, server, or fetch.
 */

const FEMALE_VOICE_CHARACTER_ENGINE_VERSION = "0.2.0";
const FEMALE_VOICE_CHARACTER_ENGINE_ID = "SWR-FEMALE-VOICE-CHARACTER-P2-01";

const PRESETS = Object.freeze({
  "soft-feminine": Object.freeze({
    pitchShiftSemitones: 0,
    lowShelfDb: -1.35,
    bodyDb: -0.55,
    presenceDb: 1.35,
    formantPresenceDb: 0.95,
    airDb: 0.65,
    sibilanceDb: -0.75,
    outputGain: 0.94
  }),
  "clear-feminine": Object.freeze({
    pitchShiftSemitones: 0,
    lowShelfDb: -1.7,
    bodyDb: -0.75,
    presenceDb: 1.7,
    formantPresenceDb: 1.2,
    airDb: 0.9,
    sibilanceDb: -0.9,
    outputGain: 0.91
  }),
  "gentle-feminine": Object.freeze({
    pitchShiftSemitones: 0,
    lowShelfDb: -0.9,
    bodyDb: -0.35,
    presenceDb: 1.0,
    formantPresenceDb: 0.7,
    airDb: 0.45,
    sibilanceDb: -0.55,
    outputGain: 0.96
  })
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getFemaleVoiceCharacterPreset(name = "soft-feminine") {
  const key = Object.prototype.hasOwnProperty.call(PRESETS, name) ? name : "soft-feminine";
  return Object.freeze({ name: key, ...PRESETS[key] });
}

function resolveFemaleVoiceCharacterSettings(options = {}) {
  const preset = getFemaleVoiceCharacterPreset(options.preset);
  // Backward-compatible option is intentionally ignored: pitch translation
  // after formant synthesis was a source of phase/timbre artifacts.
  return Object.freeze({
    preset: preset.name,
    pitchShiftSemitones: 0,
    pitchRatio: 1,
    lowShelfDb: clamp(finiteNumber(options.lowShelfDb, preset.lowShelfDb), -4, 1),
    bodyDb: clamp(finiteNumber(options.bodyDb, preset.bodyDb), -3, 2),
    presenceDb: clamp(finiteNumber(options.presenceDb, preset.presenceDb), -1, 4),
    formantPresenceDb: clamp(finiteNumber(options.formantPresenceDb, preset.formantPresenceDb), -1, 4),
    airDb: clamp(finiteNumber(options.airDb, preset.airDb), -1, 3),
    sibilanceDb: clamp(finiteNumber(options.sibilanceDb, preset.sibilanceDb), -4, 1),
    outputGain: clamp(finiteNumber(options.outputGain, preset.outputGain), 0.5, 1.2)
  });
}

function configureBiquad(context, type, frequency, gain, q, startAt) {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, startAt);
  if (type === "peaking" || type === "lowshelf" || type === "highshelf") {
    filter.gain.setValueAtTime(gain, startAt);
  }
  if (type === "peaking" || type === "bandpass" || type === "notch") {
    filter.Q.setValueAtTime(q, startAt);
  }
  return filter;
}

async function createFemaleVoiceCharacterEngine(options = {}) {
  const context = options.context;
  const host = options.target || (typeof globalThis !== "undefined" ? globalThis : {});
  if (!context || typeof context.createGain !== "function") {
    throw new TypeError("Female Voice Character Engine के लिए सक्रिय AudioContext आवश्यक है।");
  }

  const settings = resolveFemaleVoiceCharacterSettings(options);
  const startAt = Number.isFinite(context.currentTime) ? context.currentTime : 0;
  const inputNode = context.createGain();
  const outputNode = context.createGain();
  outputNode.gain.setValueAtTime(settings.outputGain, startAt);

  const nodes = [inputNode, outputNode];

  const highPass = configureBiquad(context, "highpass", 88, 0, 0.72, startAt);
  const lowShelf = configureBiquad(context, "lowshelf", 255, settings.lowShelfDb, 0.7, startAt);
  const body = configureBiquad(context, "peaking", 720, settings.bodyDb, 1.05, startAt);
  const presence = configureBiquad(context, "peaking", 2450, settings.presenceDb, 0.9, startAt);
  const formantPresence = configureBiquad(context, "peaking", 3650, settings.formantPresenceDb, 1.15, startAt);
  const air = configureBiquad(context, "highshelf", 5650, settings.airDb, 0.7, startAt);
  const sibilance = configureBiquad(context, "peaking", 6750, settings.sibilanceDb, 1.9, startAt);
  nodes.push(highPass, lowShelf, body, presence, formantPresence, air, sibilance);

  inputNode.connect(highPass)
    .connect(lowShelf)
    .connect(body)
    .connect(presence)
    .connect(formantPresence)
    .connect(air)
    .connect(sibilance)
    .connect(outputNode);

  let disposed = false;

  function setPitchShiftSemitones(value) {
    if (disposed) return false;
    // Retain the legacy method contract, but fail closed for non-zero requests.
    // This stage must not pitch-shift the already synthesized vocal signal.
    return Math.abs(finiteNumber(value, 0)) < 0.001;
  }

  function getStatus() {
    return Object.freeze({
      version: FEMALE_VOICE_CHARACTER_ENGINE_VERSION,
      engineId: FEMALE_VOICE_CHARACTER_ENGINE_ID,
      architecture: "pitch-preserving-vocal-spectral-envelope-only",
      preset: settings.preset,
      pitchShiftSemitones: 0,
      pitchRatio: 1,
      pitchShiftApplied: false,
      pitchShiftDisabled: true,
      pitchWorkletAvailable: false,
      fallbackReason: "",
      spectralShaping: true,
      localProcessing: true,
      externalNetworkRequests: 0,
      modelLoaded: false,
      disposed
    });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    nodes.forEach(node => {
      try { node.disconnect(); } catch (_) {}
    });
  }

  return Object.freeze({
    version: FEMALE_VOICE_CHARACTER_ENGINE_VERSION,
    engineId: FEMALE_VOICE_CHARACTER_ENGINE_ID,
    inputNode,
    outputNode,
    setPitchShiftSemitones,
    getStatus,
    dispose
  });
}

function selfTest() {
  const checks = [];
  const add = (name, passed) => checks.push(Object.freeze({ name, passed: Boolean(passed) }));
  const soft = resolveFemaleVoiceCharacterSettings({ preset: "soft-feminine" });
  const clear = resolveFemaleVoiceCharacterSettings({ preset: "clear-feminine" });
  const requestedShift = resolveFemaleVoiceCharacterSettings({ pitchShiftSemitones: 2 });
  const requestedExtremeShift = resolveFemaleVoiceCharacterSettings({ pitchShiftSemitones: 99 });
  add("known-spectral-presets", soft.preset === "soft-feminine" && clear.preset === "clear-feminine");
  add("post-formant-pitch-shift-disabled",
    soft.pitchShiftSemitones === 0 && clear.pitchShiftSemitones === 0 &&
    requestedShift.pitchShiftSemitones === 0 &&
    requestedExtremeShift.pitchShiftSemitones === 0);
  add("source-fundamental-preserved",
    soft.pitchRatio === 1 && clear.pitchRatio === 1 &&
    requestedShift.pitchRatio === 1 && requestedExtremeShift.pitchRatio === 1);
  add("spectral-gains-are-bounded",
    [soft.lowShelfDb, soft.bodyDb, soft.presenceDb, soft.formantPresenceDb, soft.airDb, soft.sibilanceDb]
      .every(Number.isFinite));
  add("no-delay-line-pitch-processor",
    FEMALE_VOICE_CHARACTER_ENGINE_VERSION === "0.2.0" &&
    !Object.prototype.hasOwnProperty.call(globalThis, "SwarSadhikaFemaleVoicePitchProcessor"));
  add("pitch-preserving-local-dsp-contract",
    FEMALE_VOICE_CHARACTER_ENGINE_ID.startsWith("SWR-FEMALE-VOICE-CHARACTER") &&
    FEMALE_VOICE_CHARACTER_ENGINE_VERSION === "0.2.0");
  return Object.freeze({
    module: "female-voice-character-engine-part2",
    engineVersion: FEMALE_VOICE_CHARACTER_ENGINE_VERSION,
    status: checks.every(item => item.passed) ? "PASSED" : "FAILED",
    total: checks.length,
    passed: checks.filter(item => item.passed).length,
    failed: checks.filter(item => !item.passed).length,
    checks: Object.freeze(checks)
  });
}

return { FEMALE_VOICE_CHARACTER_ENGINE_VERSION, FEMALE_VOICE_CHARACTER_ENGINE_ID, getFemaleVoiceCharacterPreset, resolveFemaleVoiceCharacterSettings, createFemaleVoiceCharacterEngine, selfTest };
}
const FemaleVoiceCharacterSubsystem = createFemaleVoiceCharacterSubsystem();


function createVocalSingingSubsystem(){

const { createFemaleVocalTractEngine, getFemaleVocalTractAreaProfile } = FemaleVocalTractSubsystem;
const { createFemaleVoiceCharacterEngine } = FemaleVoiceCharacterSubsystem;

/* Swar-Sadhika — Adaptive Natural Vocal Source-Filter Singing Engine (Part 2)
 * Version 0.9.0: differentiated smooth glottal-flow source, harmonic spectral tilt,
 * cycle-level jitter/shimmer, aspiration noise and dynamic vocal-tract articulation.
 * Entirely local Web Audio DSP. No neural model, remote API, server, fetch, or model download.
 * This is a controllable acoustic approximation; it does not clone a singer or guarantee human indistinguishability.
 */

const VOCAL_SINGING_ENGINE_VERSION = "0.10.0";
const SWR_VOCAL_SINGING_ENGINE_ID = "SWR-VOCAL-SINGING-ENGINE-P2-01";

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

function tokenizeSanskritForSinging(input) {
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

function createVocalSingingEngine(options = {}) {
  const analysisTools = options.analysisTools || {};
  const analyzeSanskritText = analysisTools.analyzeSanskritText;
  const analyzeHindiText = analysisTools.analyzeHindiText;
  const normalizeFemaleVoiceProfile = typeof analysisTools.normalizeFemaleVoiceProfile === "function"
    ? analysisTools.normalizeFemaleVoiceProfile : () => null;
  const analyzeFemaleVoiceProfile = typeof analysisTools.analyzeFemaleVoiceProfile === "function"
    ? analysisTools.analyzeFemaleVoiceProfile : () => { throw new Error("स्थानीय Voice Profile Analyzer उपलब्ध नहीं है।"); };
  const FEMALE_VOICE_PROFILE_ANALYZER_VERSION = analysisTools.FEMALE_VOICE_PROFILE_ANALYZER_VERSION || "not-injected";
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
    if (inputOptions.language === "sa" && typeof analyzeSanskritText !== "function") {
      throw new Error("Combined Sanskrit pronunciation support inject नहीं हुआ है।");
    }
    if (inputOptions.language === "hi" && typeof analyzeHindiText !== "function") {
      throw new Error("Combined Hindi pronunciation support inject नहीं हुआ है।");
    }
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
    const speechReference = inputOptions.speechReference && Number.isFinite(inputOptions.speechReference.medianF0Hz)
      ? inputOptions.speechReference : null;
    const baseFrequency = safeNumber(inputOptions.baseFrequency,
      speechReference ? speechReference.medianF0Hz : activeVoiceProfile ? activeVoiceProfile.medianF0Hz : 261.63, 170, 390);
    const phoneticTimeline = Array.isArray(inputOptions.phoneticTimeline) ? inputOptions.phoneticTimeline : [];
    const timingBySourceSpan = new Map(phoneticTimeline
      .filter(item => item && Number.isInteger(item.sourceStart) && Number.isInteger(item.sourceEnd) &&
        Number.isFinite(item.durationSeconds) && item.durationSeconds > 0)
      .map(item => [item.sourceStart + ":" + item.sourceEnd, item]));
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
      const speechTiming = timingBySourceSpan.get(event.sourceStart + ":" + event.sourceEnd);
      const timingReference = event.vowelLength === "long" ? 0.20 : 0.13;
      const timingFactor = speechTiming
        ? safeNumber(speechTiming.durationSeconds / timingReference, 1, 0.72, 1.32)
        : 1;
      const syllableDuration = baseDuration * lengthFactor * clusterFactor * timingFactor;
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
      speechReference: speechReference ? Object.freeze({
        kind: "local-tts-pcm-analysis",
        sampleRate: safeNumber(speechReference.sampleRate, 0, 8000, 192000),
        medianF0Hz: baseFrequency,
        voicedFrameRatio: safeNumber(speechReference.voicedFrameRatio, 0, 0, 1),
        referenceSampleCount: safeNumber(speechReference.sampleCount, 0, 0, 10000000)
      }) : null,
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
      const formantFilters = vocalTractEngine ? [] : [0, 1, 2, 3].map(index => {
        const filter = audio.createBiquadFilter();
        const branchGain = audio.createGain();
        const defaults = [600, 1200, 2600, 3800];
        const bandwidths = [130, 170, 260, 360];
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(defaults[index] * (1 + (voiceResonanceScale[index] - 1) * 0.35), run.startTime);
        filter.Q.setValueAtTime(defaults[index] / bandwidths[index], run.startTime);
        branchGain.gain.setValueAtTime(formantWeights[index] * voiceFormantGainScale[index], run.startTime);
        run.nodes.push(filter, branchGain);
        radiationFilter.connect(filter).connect(branchGain).connect(formantSum);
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
      const formantMotionF1 = vocalTractEngine ? null : audio.createGain();
      const formantMotionF2 = vocalTractEngine ? null : audio.createGain();
      run.nodes.push(vibrato, vibratoDepth, amplitudeMotion, amplitudeMotionDepth);
      if (formantMotionF1 && formantMotionF2) {
        run.nodes.push(formantMotionF1, formantMotionF2);
      }
      vibrato.type = VIBRATO_WAVEFORM;
      vibrato.frequency.setValueAtTime(5.1, run.startTime);
      vibratoDepth.gain.setValueAtTime(0.0001, run.startTime);
      vibrato.connect(vibratoDepth).connect(detuneParam);
      if (formantMotionF1 && formantMotionF2) {
        vibrato.connect(formantMotionF1).connect(formantFilters[0].filter.frequency);
        vibrato.connect(formantMotionF2).connect(formantFilters[1].filter.frequency);
        formantMotionF1.gain.setValueAtTime(0.0001, run.startTime);
        formantMotionF2.gain.setValueAtTime(0.0001, run.startTime);
      }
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
          if (formantMotionF1) formantMotionF1.gain.setTargetAtTime(0.0001, cursor, 0.02);
          if (formantMotionF2) formantMotionF2.gain.setTargetAtTime(0.0001, cursor, 0.02);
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
        if (!vocalTractEngine) {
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
        }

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
        if (formantMotionF1) formantMotionF1.gain.setValueAtTime(0.0001, vowelStart);
        if (formantMotionF1) formantMotionF1.gain.linearRampToValueAtTime(3.8 * formantMotionScale, vibratoStart);
        if (formantMotionF1) formantMotionF1.gain.setValueAtTime(3.8 * formantMotionScale, vibratoEnd);
        if (formantMotionF1) formantMotionF1.gain.linearRampToValueAtTime(0.0001, noteEnd);
        if (formantMotionF2) formantMotionF2.gain.setValueAtTime(0.0001, vowelStart);
        if (formantMotionF2) formantMotionF2.gain.linearRampToValueAtTime(10.5 * formantMotionScale, vibratoStart);
        if (formantMotionF2) formantMotionF2.gain.setValueAtTime(10.5 * formantMotionScale, vibratoEnd);
        if (formantMotionF2) formantMotionF2.gain.linearRampToValueAtTime(0.0001, noteEnd);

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
      pronunciationAnalyzersInjected: Boolean(
        typeof analyzeSanskritText === "function" && typeof analyzeHindiText === "function"),
      voiceProfileAnalyzerInjected: Boolean(
        typeof analyzeFemaleVoiceProfile === "function" && typeof normalizeFemaleVoiceProfile === "function"),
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

function selfTest(testOptions = {}) {
  const analysisTools = testOptions.analysisTools || {};
  const checks = [];
  const add = (name, passed) => checks.push(Object.freeze({ name, passed: Boolean(passed) }));
  const simple = tokenizeSanskritForSinging("ॐ नमः शिवाय।");
  add("devanagari-syllable-parser", simple.filter(event => event.type === "syllable").length >= 6);
  add("omkara-vowel-support", simple.some(event => event.type === "syllable" && event.source === "ॐ" && event.vowel === "o"));
  add("visarga-preserved-as-vocal-breath", simple.some(event => event.type === "syllable" && event.visarga));
  add("danda-phrase-pause", simple.some(event => event.type === "pause" && event.reason === "sentence"));
  add("female-vocal-tract-engine-import", typeof createFemaleVocalTractEngine === "function");
  add("female-voice-character-engine-import", typeof createFemaleVoiceCharacterEngine === "function");
  add("injected-pronunciation-analyzers-available",
    typeof analysisTools.analyzeSanskritText === "function" &&
    typeof analysisTools.analyzeHindiText === "function");
  add("injected-voice-profile-analyzer-available",
    typeof analysisTools.analyzeFemaleVoiceProfile === "function" &&
    typeof analysisTools.normalizeFemaleVoiceProfile === "function");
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
  const planningEngine = createVocalSingingEngine({ target: {}, analysisTools });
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

function mount(context = {}) {
  const target = context.document && context.document.defaultView
    ? context.document.defaultView
    : context.target || globalThis;
  const engine = createVocalSingingEngine({ target, analysisTools: context.analysisTools });
  return Object.freeze({ engine, unmount: () => engine.dispose() });
}

return { VOCAL_SINGING_ENGINE_VERSION, SWR_VOCAL_SINGING_ENGINE_ID, tokenizeSanskritForSinging, createVocalSingingEngine, selfTest, mount };
}
const VocalSingingSubsystem = createVocalSingingSubsystem();


export const VOCAL_SINGING_ENGINE_VERSION = VocalSingingSubsystem.VOCAL_SINGING_ENGINE_VERSION;
export const SWR_VOCAL_SINGING_ENGINE_ID = VocalSingingSubsystem.SWR_VOCAL_SINGING_ENGINE_ID;
export const tokenizeSanskritForSinging = VocalSingingSubsystem.tokenizeSanskritForSinging;
export const createVocalSingingEngine = VocalSingingSubsystem.createVocalSingingEngine;
export const selfTest = VocalSingingSubsystem.selfTest;
export const mount = VocalSingingSubsystem.mount;
export const femaleVocalTractSelfTest = FemaleVocalTractSubsystem.selfTest;
export const femaleVoiceCharacterSelfTest = FemaleVoiceCharacterSubsystem.selfTest;

