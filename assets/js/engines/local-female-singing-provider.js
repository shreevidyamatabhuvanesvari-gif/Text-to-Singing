import { createVocalSingingEngine, selfTest as vocalSingingSelfTest } from "./vocal-singing-engine.js?v=20261229-02";

const ENGINE = window.TextToSingingEngine;
const PROVIDER_ID = "swar-sadhika-local-female-dsp-v1";
const SUPPORTED_LANGUAGES = Object.freeze(["sa", "hi"]);
let activeRequest = null;
let disposed = false;

const singingEngine = createVocalSingingEngine({ target: window });

function assertRuntime() {
  if (disposed) throw new Error("स्थानीय गायन प्रदाता बंद है।");
  if (!window.AudioContext && !window.webkitAudioContext) {
    throw new Error("इस ब्राउज़र में Web Audio API उपलब्ध नहीं है।");
  }
}

const provider = Object.freeze({
  id: PROVIDER_ID,
  local: true,
  offline: true,
  capabilities: Object.freeze({
    output: "singing",
    voiceGender: "female",
    voiceStyle: "melodic",
    languages: SUPPORTED_LANGUAGES
  }),

  async singLine(request) {
    assertRuntime();
    if (!request || typeof request.text !== "string" || !request.text.trim()) {
      throw new Error("गायन के लिए पंक्ति उपलब्ध नहीं है।");
    }
    if (request.signal && request.signal.aborted) {
      return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true });
    }
    if (activeRequest) throw new Error("पिछली पंक्ति का ऑडियो अभी चल रहा है।");

    const record = { sessionId: request.sessionId, lineIndex: request.lineIndex };
    activeRequest = record;
    try {
      const result = await singingEngine.sing(request.text, {
        language: request.language,
        raga: request.raga,
        tala: request.tala,
        tempo: 0.92,
        noteDurationMs: 460,
        baseFrequency: request.language === "hi" ? 246.94 : 261.63,
        voiceCharacterPreset: "soft-feminine",
        volume: 0.78
      });
      if (request.signal && request.signal.aborted) {
        return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true });
      }
      if (!result || result.schemaVersion !== 1 || result.status !== "completed" || result.completed !== true || result.cancelled !== false) {
        const contractError = new Error("Audio engine ने वैध successful completion result नहीं दिया।");
        contractError.code = "ENGINE_COMPLETION_CONTRACT_VIOLATION";
        throw contractError;
      }
      return Object.freeze({ schemaVersion: 1, status: "completed", completed: true, cancelled: false, lineIndex: request.lineIndex });
    } finally {
      if (activeRequest === record) activeRequest = null;
    }
  },

  async cancelLine(request) {
    if (!activeRequest) return false;
    if (request && request.sessionId && activeRequest.sessionId !== request.sessionId) return false;
    await singingEngine.stop();
    activeRequest = null;
    return true;
  }
});

const diagnostics = vocalSingingSelfTest();
if (diagnostics.status !== "PASSED") {
  throw new Error("Vocal Singing Engine self-test विफल: " + diagnostics.failed + " checks");
}
ENGINE.registerProvider(provider);

window.TextToSingingLocalProvider = Object.freeze({
  id: PROVIDER_ID,
  getStatus() {
    return Object.freeze({
      registered: ENGINE.getStatus().providerRegistered,
      engine: singingEngine.getStatus(),
      selfTest: diagnostics
    });
  },
  async dispose() {
    if (disposed) return;
    disposed = true;
    try { await singingEngine.dispose(); } finally {
      ENGINE.unregisterProvider(PROVIDER_ID);
    }
  }
});
