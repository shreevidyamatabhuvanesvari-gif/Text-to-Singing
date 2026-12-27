import { createVocalSingingEngine, selfTest as vocalSingingSelfTest } from "./vocal-singing-engine.js?v=20261228-02";

/*
 * Local female melodic provider for the Text-to-Singing orchestration engine.
 * Registration is withheld until a real host NativeAudioBridge exposes WAV/PCM
 * synthesis and a selected female offline voice verified for Sanskrit and Hindi.
 * Browser-only GitHub Pages cannot manufacture or capture Android TTS PCM.
 */
const ENGINE = window.TextToSingingEngine;
const PROVIDER_ID = "swar-sadhika-local-female-pcm-v1";
const SUPPORTED_LANGUAGES = Object.freeze(["sa", "hi"]);
const EXPECTED_ENGINE_VERSION = "0.9.0";

let activeRequest = null;
let disposed = false;
let registered = false;
let selectedVoice = null;
let lastError = null;
let initializing = false;
let initializationPromise = null;

const singingEngine = createVocalSingingEngine({ target: window });

function makeProviderError(code, message, cause) {
  const error = new Error(message);
  error.name = "LocalFemaleSingingProviderError";
  error.code = code;
  if (cause !== undefined) error.cause = cause;
  return error;
}

function getNativeBridge() {
  return window.NativeAudioBridge || window.nativeAudioBridge || null;
}

function canonicalLanguage(value) {
  const language = String(value || "").toLowerCase().split(/[-_]/)[0];
  if (language === "san") return "sa";
  if (language === "hin") return "hi";
  return language;
}

function normalizeVoice(candidate, bridge) {
  if (!candidate || typeof candidate !== "object") {
    throw makeProviderError(
      "FEMALE_OFFLINE_VOICE_REQUIRED",
      "NativeAudioBridge से सत्यापित Offline Female Voice चयन आवश्यक है।"
    );
  }

  const name = candidate.name || candidate.voiceName;
  const gender = String(candidate.gender || candidate.voiceGender || "").toLowerCase();
  const offline = candidate.offline === true || candidate.isOffline === true;
  if (typeof name !== "string" || !name.trim() || gender !== "female" || !offline) {
    throw makeProviderError(
      "FEMALE_OFFLINE_VOICE_REQUIRED",
      "चयनित Voice की पहचान Female और Offline दोनों के रूप में सत्यापित नहीं हुई।"
    );
  }

  const languageValues = candidate.languages || candidate.languageCodes || candidate.supportedLanguages;
  const languageSet = Array.isArray(languageValues)
    ? new Set(languageValues.map(canonicalLanguage))
    : null;

  return Object.freeze({
    name: name,
    gender: "female",
    offline: true,
    languages: languageSet
  });
}

async function resolveSelectedVoice(bridge) {
  let candidate = null;
  if (typeof bridge.getSelectedVoice === "function") {
    candidate = await bridge.getSelectedVoice();
  } else if (bridge.selectedVoice && typeof bridge.selectedVoice === "object") {
    candidate = bridge.selectedVoice;
  }

  if (!candidate) {
    throw makeProviderError(
      "VOICE_SELECTION_UNAVAILABLE",
      "NativeAudioBridge ने चयनित Voice का सत्यापन योग्य विवरण उपलब्ध नहीं कराया।"
    );
  }

  const voice = normalizeVoice(candidate, bridge);
  for (const language of SUPPORTED_LANGUAGES) {
    let supported = voice.languages ? voice.languages.has(language) : false;
    if (!supported && typeof bridge.supportsLanguage === "function") {
      const result = await bridge.supportsLanguage(language, voice.name);
      supported = result === true || Boolean(result && result.available === true);
    }
    if (!supported) {
      throw makeProviderError(
        "VOICE_LANGUAGE_UNVERIFIED",
        "चयनित Offline Female Voice के लिए " + language.toUpperCase() +
          " भाषा समर्थन सत्यापित नहीं हुआ।"
      );
    }
  }

  return Object.freeze({
    name: voice.name,
    gender: voice.gender,
    offline: voice.offline,
    languages: SUPPORTED_LANGUAGES
  });
}

function assertEngineDependency() {
  if (!ENGINE || typeof ENGINE.registerProvider !== "function" ||
      typeof ENGINE.unregisterProvider !== "function" || typeof ENGINE.getStatus !== "function") {
    throw makeProviderError(
      "ORCHESTRATOR_UNAVAILABLE",
      "TextToSingingEngine orchestration module लोड नहीं हुआ।"
    );
  }

  const status = singingEngine.getStatus();
  if (!status || status.version !== EXPECTED_ENGINE_VERSION) {
    throw makeProviderError(
      "ENGINE_VERSION_MISMATCH",
      "PCM singing engine संस्करण " + EXPECTED_ENGINE_VERSION + " आवश्यक है।"
    );
  }
}

function assertRuntime() {
  if (disposed) {
    throw makeProviderError("PROVIDER_DISPOSED", "स्थानीय गायन प्रदाता बंद है।");
  }
  if (!window.AudioContext && !window.webkitAudioContext) {
    throw makeProviderError("WEB_AUDIO_UNAVAILABLE", "इस ब्राउज़र में Web Audio API उपलब्ध नहीं है।");
  }
}

async function validateBridgeAndVoice() {
  assertRuntime();
  assertEngineDependency();

  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.synthesize !== "function" ||
      typeof bridge.fetchPcm !== "function" || typeof bridge.cancel !== "function") {
    throw makeProviderError(
      "NATIVE_PCM_BRIDGE_REQUIRED",
      "वास्तविक Android NativeAudioBridge के synthesize(), fetchPcm() और cancel() API आवश्यक हैं।"
    );
  }

  return { bridge, voice: await resolveSelectedVoice(bridge) };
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
    if (!registered) {
      throw lastError || makeProviderError(
        "PROVIDER_NOT_READY",
        "सत्यापित स्थानीय PCM गायन प्रदाता अभी तैयार नहीं है।"
      );
    }
    if (!request || typeof request.text !== "string" || request.text.trim().length === 0) {
      throw makeProviderError("LINE_TEXT_REQUIRED", "गायन के लिए मूल पंक्ति आवश्यक है।");
    }
    if (SUPPORTED_LANGUAGES.indexOf(request.language) === -1) {
      throw makeProviderError("UNSUPPORTED_LANGUAGE", "केवल संस्कृत और हिंदी समर्थित हैं।");
    }
    if (request.signal && request.signal.aborted) {
      return Object.freeze({ completed: false, cancelled: true, lineIndex: request.lineIndex });
    }
    if (activeRequest) {
      throw makeProviderError("PROVIDER_BUSY", "पिछली पंक्ति का ऑडियो अभी चल रहा है।");
    }

    const record = {
      sessionId: request.sessionId,
      lineIndex: request.lineIndex,
      text: request.text
    };
    activeRequest = record;

    try {
      const validation = await validateBridgeAndVoice();
      if (request.signal && request.signal.aborted) {
        return Object.freeze({ completed: false, cancelled: true, lineIndex: request.lineIndex });
      }
      selectedVoice = validation.voice;

      const result = await singingEngine.sing(request.text, {
        language: request.language,
        selectedVoice: validation.voice,
        signal: request.signal,
        tempo: request.language === "hi" ? 0.94 : 0.92,
        noteDurationMs: 460,
        baseFrequency: request.language === "hi" ? 246.94 : 261.63,
        volume: 0.78
      });

      if (request.signal && request.signal.aborted) {
        return Object.freeze({ completed: false, cancelled: true, lineIndex: request.lineIndex });
      }
      if (result && result.status === "cancelled") {
        return Object.freeze({ completed: false, cancelled: true, lineIndex: request.lineIndex });
      }
      // Accept only native PCM playback completion, never the legacy oscillator path.
      if (!result || result.status !== "ended" ||
          result.synthesisCore !== "native-pcm-speech-to-singing" ||
          result.sourceMode !== "native-android-pcm" ||
          result.sourceTextPreserved !== true ||
          result.voiceName !== validation.voice.name ||
          result.voiceGender !== "female" ||
          result.voiceOffline !== true) {
        throw makeProviderError(
          "PCM_AUDIO_NOT_VERIFIED",
          "Native PCM playback, मूल पाठ संरक्षण और चयनित Offline Female Voice की पूर्ण पुष्टि नहीं हुई।"
        );
      }

      return Object.freeze({
        completed: true,
        cancelled: false,
        lineIndex: request.lineIndex,
        sessionId: request.sessionId,
        voiceName: validation.voice.name,
        voiceGender: "female",
        voiceOffline: true
      });
    } catch (error) {
      if (request.signal && request.signal.aborted) {
        return Object.freeze({ completed: false, cancelled: true, lineIndex: request.lineIndex });
      }
      throw error;
    } finally {
      if (activeRequest === record) activeRequest = null;
    }
  },

  async cancelLine(request) {
    if (!activeRequest) return false;
    if (request && request.sessionId && activeRequest.sessionId !== request.sessionId) return false;

    const record = activeRequest;
    try {
      await singingEngine.stop();
    } finally {
      if (activeRequest === record) activeRequest = null;
    }
    return true;
  }
});

async function initializeProvider() {
  if (disposed) return false;

  try {
    const diagnostics = vocalSingingSelfTest();
    if (!diagnostics || diagnostics.status !== "PASSED") {
      throw makeProviderError(
        "ENGINE_SELF_TEST_FAILED",
        "Vocal Singing Engine self-test विफल: " +
          (diagnostics ? diagnostics.failed : "unknown") + " checks।"
      );
    }

    const validation = await validateBridgeAndVoice();
    selectedVoice = validation.voice;

    if (!registered) {
      ENGINE.registerProvider(provider);
      registered = true;
    }
    lastError = null;
    return true;
  } catch (error) {
    lastError = error && error.code
      ? error
      : makeProviderError("PROVIDER_INITIALIZATION_FAILED", "गायन प्रदाता शुरू नहीं हो सका।", error);

    if (registered) {
      try {
        ENGINE.unregisterProvider(PROVIDER_ID);
        registered = false;
      } catch (unregisterError) {
        lastError = makeProviderError(
          "PROVIDER_UNREGISTER_FAILED",
          "अमान्य Bridge स्थिति में सक्रिय प्रदाता सुरक्षित रूप से हटाया नहीं जा सका।",
          unregisterError
        );
      }
    }
    selectedVoice = null;
    return false;
  }
}

function refresh() {
  if (disposed) {
    return Promise.reject(makeProviderError("PROVIDER_DISPOSED", "स्थानीय गायन प्रदाता बंद है।"));
  }
  if (initializing) return initializationPromise;

  initializing = true;
  initializationPromise = initializeProvider().finally(function () {
    initializing = false;
  });
  return initializationPromise;
}

function getStatus() {
  const bridge = getNativeBridge();
  const engineStatus = singingEngine.getStatus();
  const orchestrationStatus = ENGINE && typeof ENGINE.getStatus === "function"
    ? ENGINE.getStatus()
    : null;

  return Object.freeze({
    id: PROVIDER_ID,
    registered: registered && Boolean(orchestrationStatus && orchestrationStatus.providerId === PROVIDER_ID),
    ready: registered && !disposed,
    disposed: disposed,
    reason: lastError ? lastError.code : null,
    message: lastError ? lastError.message : null,
    bridgeAvailable: Boolean(bridge),
    bridgeContractReady: Boolean(bridge &&
      typeof bridge.synthesize === "function" &&
      typeof bridge.fetchPcm === "function" &&
      typeof bridge.cancel === "function"),
    selectedVoice: selectedVoice ? Object.freeze({
      name: selectedVoice.name,
      gender: selectedVoice.gender,
      offline: selectedVoice.offline,
      languages: selectedVoice.languages
    }) : null,
    supportedLanguages: SUPPORTED_LANGUAGES,
    engine: engineStatus,
    selfTest: vocalSingingSelfTest()
  });
}

async function dispose() {
  if (disposed) return;
  disposed = true;

  if (activeRequest) {
    try { await singingEngine.stop(); } catch (_) {}
    activeRequest = null;
  }
  if (registered) {
    try { ENGINE.unregisterProvider(PROVIDER_ID); } catch (_) {}
    registered = false;
  }
  await singingEngine.dispose();
  selectedVoice = null;
}

window.TextToSingingLocalProvider = Object.freeze({
  id: PROVIDER_ID,
  refresh,
  getStatus,
  dispose
});

// A native host may announce late bridge injection; refresh only on this explicit lifecycle event.
function onNativeBridgeReady() {
  void refresh();
}
window.addEventListener("swar-sadhika:native-audio-bridge-ready", onNativeBridgeReady);

// Do not register an unverified/robotic fallback provider on a browser-only page.
void refresh();
