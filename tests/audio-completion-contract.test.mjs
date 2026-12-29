import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const corePath = path.join(root, "assets/js/engines/combined-female-singing-engine.js");
const supportPath = path.join(root, "assets/js/engines/combined-singing-support.js");
const engineSource = await readFile(corePath, "utf8");
const providerSource = await readFile(supportPath, "utf8");
const orchestratorSource = await readFile(path.join(root, "assets/js/engines/text-to-singing-engine.js"), "utf8");
const indexHtml = await readFile(path.join(root, "index.html"), "utf8");
const engineModule = await import(pathToFileURL(corePath).href + "?contract-test=1");
const supportModule = await import(pathToFileURL(supportPath).href + "?contract-test=1");
const analysisTools = supportModule.createAnalysisTools();
const engineSelfTest = engineModule.selfTest({ analysisTools });
const createEngine = () => engineModule.createVocalSingingEngine({ target: {}, analysisTools });
const voiceCharacterModule = {
  resolveFemaleVoiceCharacterSettings: engineModule.resolveFemaleVoiceCharacterSettings,
  selfTest: engineModule.femaleVoiceCharacterSelfTest
};
const voiceCharacterSource = engineSource;
const voiceCharacterSelfTest = voiceCharacterModule.selfTest();

test("female voice-character engine preserves the synthesized fundamental pitch", () => {
  assert.equal(voiceCharacterSelfTest.status, "PASSED",
    JSON.stringify(voiceCharacterSelfTest.checks.filter(check => !check.passed)));
  assert.equal(voiceCharacterSelfTest.failed, 0);
  const settings = voiceCharacterModule.resolveFemaleVoiceCharacterSettings({
    preset: "soft-feminine", pitchShiftSemitones: 2.5
  });
  assert.equal(settings.pitchShiftSemitones, 0);
  assert.equal(settings.pitchRatio, 1);
  assert.doesNotMatch(voiceCharacterSource, /class\\s+SwarSadhikaFemaleVoicePitchProcessor|const\\s+PITCH_WORKLET_SOURCE\\s*=/);
});

test("female voice-character status reports pitch-preserving spectral shaping", () => {
  assert.match(voiceCharacterSource, /pitch-preserving-vocal-spectral-envelope-only/);
  assert.match(voiceCharacterSource, /pitchShiftDisabled: true/);
  assert.match(voiceCharacterSource, /inputNode\.connect\(highPass\)/);
});





test("the real vocal engine self-test passes in Node runtime", () => {
  assert.equal(engineSelfTest.status, "PASSED",
    JSON.stringify(engineSelfTest.checks.filter(check => !check.passed)));
  assert.equal(engineSelfTest.failed, 0);
  assert.ok(engineSelfTest.total >= 20);
});


test("vocal engine plans explicit non-repeating neutral contour without default eight-note loop", () => {
  const engine = createEngine();
  const plan = engine.prepareText("कमल कमल", { language: "hi" });
  const frequencies = plan.events.filter(event => event.type === "akshara" && !event.consonantOnly)
    .map(event => Math.round(event.frequency * 100) / 100);
  assert.ok(frequencies.length >= 4);
  assert.ok(new Set(frequencies).size > 1);
  assert.doesNotMatch(engineSource, /DEFAULT_MELODY\s*=\s*Object\.freeze\(\[0,\s*2,\s*4,\s*5,\s*7,\s*5,\s*4,\s*2\]\)/);
});

test("Sanskrit plan retains akshara identity and exact UTF-16 source spans", () => {
  const engine = createEngine();
  const source = "क्षेत्रम्";
  const plan = engine.prepareText(source, { language: "sa" });
  const events = plan.events.filter(event => event.type === "akshara");
  assert.ok(events.length > 0);
  for (const event of events) {
    assert.equal(source.slice(event.sourceStart, event.sourceEnd), event.source);
  }
  assert.ok(events.every(event => event.type === "akshara"));
});

test("unsupported Sanskrit characters fail closed", () => {
  const engine = createEngine();
  assert.throws(
    () => engine.prepareText("A", { language: "sa" }),
    error => error.code === "SANSKRIT_UNSUPPORTED_INPUT"
  );
});

test("glottal source honours peak-ratio and damping controls", () => {
  const source = engineSource;
  assert.match(source, /settings\.peakRatio/);
  assert.match(source, /settings\.glottalDamping/);
  assert.match(source, /nyquistLimitedHarmonics/);
  assert.match(source, /maximumFundamentalHz/);
});

test("waveguide self-test no longer returns a hard-coded success", () => {
  assert.doesNotMatch(engineSource, /function cHasWaveguideConnection\(\)\s*\{\s*return true/);
});

test("adaptive female-register DSP source replaces the previous LF source", () => {
  assert.ok(engineSource.includes('VOCAL_SINGING_ENGINE_VERSION = "0.10.0"'));
  assert.match(engineSource, /function createNaturalGlottalTable/);
  assert.match(engineSource, /cycleJitterCents/);
  assert.match(engineSource, /cycleGain/);
  assert.match(engineSource, /const VIBRATO_WAVEFORM = "sine"/);
  assert.doesNotMatch(engineSource, /createLFGlottalTable/);
});

test("the UI and provider imports use cache-busted engine versions", () => {
  assert.ok(indexHtml.includes('text-to-singing-engine.js?v=20261229-02'));
  assert.ok(indexHtml.includes('combined-singing-support.js?v=20261230-01'));
  assert.ok(providerSource.includes('combined-female-singing-engine.js?v=20261230-01'));
  assert.ok(providerSource.includes('local-tts-pcm-engine.js?v=20261230-01'));
  assert.match(providerSource, /createLocalTtsEngine/);
  assert.match(providerSource, /createPCMAudioBridge/);
  assert.match(providerSource, /createVocalSingingEngine/);
});

function createOrchestrator() {
  const window = { AbortController };
  vm.runInNewContext(orchestratorSource, { window, AbortController, Promise, Object, Array, Error, String, Boolean });
  return window.TextToSingingEngine;
}

function provider(singLine) {
  return {
    id: "test-provider",
    local: true,
    offline: true,
    capabilities: {
      output: "singing",
      voiceGender: "female",
      voiceStyle: "melodic",
      languages: ["sa", "hi"]
    },
    singLine
  };
}

test("AudioWorklet natural completion uses canonical success fields", () => {
  assert.match(engineSource, /schemaVersion: 1,\s+status: "completed",\s+completed: true,\s+cancelled: false,\s+syllables: run\.plan\.syllableCount/);
});

test("oscillator fallback natural completion uses canonical success fields", () => {
  assert.match(engineSource, /schemaVersion: 1,\s+status: "completed",\s+completed: true,\s+cancelled: false,\s+syllables: syllableCounter/);
});

test("engine cancellation is not reported as successful completion", () => {
  assert.match(engineSource, /schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, reason: "user"/);
});

test("engine failures are not reported as completion", () => {
  assert.match(engineSource, /schemaVersion: 1, status: "failed", completed: false, cancelled: false, reason:/);
});

test("provider rejects engine results that violate the canonical contract", () => {
  assert.match(providerSource, /result\.schemaVersion!==1\|\|result\.status!=="completed"\|\|result\.completed!==true\|\|result\.cancelled!==false/);
  assert.match(providerSource, /ENGINE_COMPLETION_CONTRACT_VIOLATION/);
});


test("provider forwards the complete canonical result to the orchestrator", () => {
  assert.ok(providerSource.includes('return Object.freeze({schemaVersion:1,status:"completed",completed:true,cancelled:false,lineIndex:request.lineIndex})'));
});

test("provider reports cancellation using the canonical cancellation result", () => {
  assert.ok(providerSource.includes('return Object.freeze({schemaVersion:1,status:"cancelled",completed:false,cancelled:true}'));
});

test("orchestrator accepts only canonical completed provider results", async () => {
  const api = createOrchestrator();
  api.registerProvider(provider(async () => ({ schemaVersion: 1, status: "completed", completed: true, cancelled: false })));
  const result = await api.sing({ text: "नमः शिवाय", language: "sa" });
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.status, "completed");
  assert.equal(result.completed, true);
  assert.equal(result.cancelled, false);
  assert.equal(result.lineCount, 1);
});

test("orchestrator completes every line sequentially", async () => {
  const api = createOrchestrator();
  const seen = [];
  api.registerProvider(provider(async request => {
    seen.push(request.text);
    return { schemaVersion: 1, status: "completed", completed: true, cancelled: false };
  }));
  const result = await api.sing({ text: "पहली पंक्ति\nदूसरी पंक्ति", language: "hi" });
  assert.deepEqual(seen, ["पहली पंक्ति", "दूसरी पंक्ति"]);
  assert.equal(result.lineCount, 2);
  assert.equal(result.completed, true);
});

test("orchestrator rejects legacy ended-only results", async () => {
  const api = createOrchestrator();
  api.registerProvider(provider(async () => ({ status: "ended" })));
  await assert.rejects(
    api.sing({ text: "नमः", language: "sa" }),
    error => error.code === "LINE_COMPLETION_CONTRACT_VIOLATION"
  );
});

test("orchestrator rejects contradictory completion flags", async () => {
  const api = createOrchestrator();
  api.registerProvider(provider(async () => ({ schemaVersion: 1, status: "completed", completed: true, cancelled: true })));
  await assert.rejects(
    api.sing({ text: "नमः", language: "sa" }),
    error => error.code === "LINE_COMPLETION_CONTRACT_VIOLATION"
  );
});

test("orchestrator preserves the original provider failure detail", async () => {
  const api = createOrchestrator();
  api.registerProvider(provider(async () => {
    const error = new Error("AudioContext could not resume");
    error.code = "AUDIO_CONTEXT_NOT_RUNNING";
    throw error;
  }));
  await assert.rejects(
    api.sing({ text: "नमः", language: "sa" }),
    error => error.code === "PROVIDER_FAILED" &&
      error.message.includes("AUDIO_CONTEXT_NOT_RUNNING") &&
      error.message.includes("AudioContext could not resume") &&
      error.cause.code === "AUDIO_CONTEXT_NOT_RUNNING"
  );
});

test("orchestrator does not report success after provider rejection", async () => {
  const api = createOrchestrator();
  api.registerProvider(provider(async () => {
    const error = new Error("simulated audio failure");
    error.code = "AUDIO_FAILED";
    throw error;
  }));
  await assert.rejects(
    api.sing({ text: "नमः", language: "sa" }),
    error => error.code === "PROVIDER_FAILED"
  );
});
