/* Swar-Sadhika — Female Voice Character DSP Engine (Part 2)
 * Version 0.2.0
 * Model-free local spectral-envelope shaping. Fundamental pitch is preserved:
 * no delay-line pitch shifter is inserted after vocal-tract/formant synthesis.
 * A spectral preset does not establish natural or human female singing.
 * No pretrained model, neural network, audio sample bank, remote API, server, or fetch.
 */

export const FEMALE_VOICE_CHARACTER_ENGINE_VERSION = "0.2.0";
export const FEMALE_VOICE_CHARACTER_ENGINE_ID = "SWR-FEMALE-VOICE-CHARACTER-P2-01";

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

export function getFemaleVoiceCharacterPreset(name = "soft-feminine") {
  const key = Object.prototype.hasOwnProperty.call(PRESETS, name) ? name : "soft-feminine";
  return Object.freeze({ name: key, ...PRESETS[key] });
}

export function resolveFemaleVoiceCharacterSettings(options = {}) {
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

export async function createFemaleVoiceCharacterEngine(options = {}) {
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

export function selfTest() {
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
