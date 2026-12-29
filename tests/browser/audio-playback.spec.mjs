import { test, expect } from "@playwright/test";

const COMPLETION_MESSAGE = "गायन पूरा हुआ।";
const SHORT_TEXT = "ॐ नमः शिवाय।\nशान्तिः शान्तिः";
const LONG_TEXT = Array.from({ length: 24 }, () => "ॐ नमः शिवाय। शान्तिः शान्तिः").join("\n");

async function instrumentWebAudio(page, forceOscillatorFallback = false) {
  await page.addInitScript((disableWorklet) => {
    if (disableWorklet) {
      Object.defineProperty(window, "AudioWorkletNode", {
        configurable: true,
        writable: true,
        value: undefined
      });
    }
    const meter = window.__textToSingingAudioMeter = {
      maxPeak: 0, maxRms: 0, nonSilentFrames: 0,
      analyserAttached: false, voiceCharacterWasActive: false
    };
    const instrumentedSources = new WeakSet();
    const nativeConnect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination !== this.context.destination || instrumentedSources.has(this)) {
        return nativeConnect.call(this, destination, ...args);
      }
      instrumentedSources.add(this);
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      nativeConnect.call(this, analyser);
      nativeConnect.call(analyser, destination);
      window.__textToSingingAnalyser = analyser;
      meter.analyserAttached = true;
      return destination;
    };
    const sampleAudio = () => {
      const analyser = window.__textToSingingAnalyser;
      if (analyser) {
        const values = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(values);
        let peak = 0;
        let energy = 0;
        for (const value of values) {
          const absolute = Math.abs(value);
          if (absolute > peak) peak = absolute;
          energy += value * value;
        }
        const rms = Math.sqrt(energy / values.length);
        meter.maxPeak = Math.max(meter.maxPeak, peak);
        meter.maxRms = Math.max(meter.maxRms, rms);
        if (rms > 0.0005) meter.nonSilentFrames += 1;
      }
      const provider = window.TextToSingingLocalProvider;
      if (provider && typeof provider.getStatus === "function") {
        try {
          if (provider.getStatus().engine?.femaleVoiceCharacterEngineActive === true) {
            meter.voiceCharacterWasActive = true;
          }
        } catch (_) { /* Diagnostics must never interfere with playback. */ }
      }
      requestAnimationFrame(sampleAudio);
    };
    requestAnimationFrame(sampleAudio);
  }, forceOscillatorFallback);
}

async function waitForProvider(page) {
  await page.goto("/");
  try {
    await page.waitForFunction(() => {
      const moduleState = window.TextToSingingProviderModuleDiagnostics?.getStatus?.();
      const provider = window.TextToSingingLocalProvider;
      if (moduleState?.phase !== "loaded" || !provider || typeof provider.getStatus !== "function") return false;
      const status = provider.getStatus();
      return status.registered === true && status.selfTest?.status === "PASSED";
    }, null, { timeout: 20000 });
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      module: window.TextToSingingProviderModuleDiagnostics?.getStatus?.() || null,
      orchestrator: window.TextToSingingEngine?.getStatus?.() || null
    }));
    throw new Error("Local provider did not become ready: " +
      JSON.stringify(diagnostics) + "; " + error.message);
  }
  const readiness = await page.evaluate(() => ({
    provider: window.TextToSingingLocalProvider.getStatus(),
    orchestrator: window.TextToSingingEngine.getStatus()
  }));
  expect(readiness.provider.registered).toBe(true);
  expect(readiness.provider.selfTest.status).toBe("PASSED");
  expect(readiness.provider.engine.ready).toBe(true);
  expect(readiness.orchestrator.providerRegistered).toBe(true);
  expect(readiness.orchestrator.ready).toBe(true);
}

async function observeLineIndices(page) {
  await page.evaluate(() => {
    const currentLine = document.querySelector("#currentLine");
    window.__textToSingingObservedLineIndices = [];
    const observer = new MutationObserver(() => {
      const value = currentLine.getAttribute("data-line-index");
      if (value !== null) {
        const index = Number(value);
        if (Number.isInteger(index) && !window.__textToSingingObservedLineIndices.includes(index)) {
          window.__textToSingingObservedLineIndices.push(index);
        }
      }
    });
    observer.observe(currentLine, { attributes: true, attributeFilter: ["data-line-index"] });
    window.__textToSingingLineObserver = observer;
  });
}

async function startAndWaitForAudio(page, text) {
  await page.locator("#sourceText").fill(text);
  await observeLineIndices(page);
  await page.locator("#fullScreenSing").click();
  await page.waitForFunction(() => {
    const meter = window.__textToSingingAudioMeter;
    return meter?.analyserAttached === true && meter.nonSilentFrames > 0;
  }, null, { timeout: 20000 });
}

async function completeMultiLineSinging(page, text = SHORT_TEXT) {
  await startAndWaitForAudio(page, text);
  await expect(page.locator("#statusMessage")).toHaveText(COMPLETION_MESSAGE, { timeout: 30000 });
  const result = await page.evaluate(() => ({
    statusText: document.querySelector("#statusMessage").textContent,
    orchestrator: window.TextToSingingEngine.getStatus(),
    provider: window.TextToSingingLocalProvider.getStatus(),
    audioMeter: window.__textToSingingAudioMeter,
    observedLineIndices: window.__textToSingingObservedLineIndices
  }));
  expect(result.statusText).toBe(COMPLETION_MESSAGE);
  expect(result.orchestrator.providerRegistered).toBe(true);
  expect(result.orchestrator.sessionActive).toBe(false);
  expect(result.provider.engine.audioContextState).toBe("running");
  expect(result.provider.engine.femaleVoiceCharacterFailure).toBe("");
  expect(result.audioMeter.analyserAttached).toBe(true);
  expect(result.audioMeter.maxPeak).toBeGreaterThan(0.001);
  expect(result.audioMeter.maxRms).toBeGreaterThan(0.0005);
  expect(result.audioMeter.nonSilentFrames).toBeGreaterThan(0);
  expect(result.audioMeter.voiceCharacterWasActive).toBe(true);
  expect(result.observedLineIndices).toContain(0);
  expect(result.observedLineIndices).toContain(1);
  return result;
}

test("Chromium AudioWorklet renders non-silent multi-line audio and reports completion", async ({ page }) => {
  await instrumentWebAudio(page, false);
  await waitForProvider(page);
  const result = await completeMultiLineSinging(page);
  expect(result.provider.engine.workletAvailable).toBe(true);
  expect(result.provider.engine.workletModuleReady).toBe(true);
  expect(result.provider.engine.workletFallbackReason).toBe("");
});

test("Chromium oscillator fallback renders non-silent multi-line audio and reports completion", async ({ page }) => {
  await instrumentWebAudio(page, true);
  await waitForProvider(page);
  const result = await completeMultiLineSinging(page);
  expect(result.provider.engine.workletAvailable).toBe(false);
  expect(result.provider.engine.workletModuleReady).toBe(false);
});

test("Escape cancels an active audible session and releases the orchestration session", async ({ page }) => {
  await instrumentWebAudio(page, false);
  await waitForProvider(page);
  await startAndWaitForAudio(page, LONG_TEXT);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => {
    const orchestrator = window.TextToSingingEngine?.getStatus?.();
    const provider = window.TextToSingingLocalProvider?.getStatus?.();
    return orchestrator?.sessionActive === false && provider?.engine?.state === "idle";
  }, null, { timeout: 15000 });
  const result = await page.evaluate(() => ({
    orchestrator: window.TextToSingingEngine.getStatus(),
    provider: window.TextToSingingLocalProvider.getStatus(),
    audioMeter: window.__textToSingingAudioMeter
  }));
  expect(result.orchestrator.sessionActive).toBe(false);
  expect(result.provider.engine.state).toBe("idle");
  expect(result.audioMeter.nonSilentFrames).toBeGreaterThan(0);
});

test("provider readiness note updates after the local provider successfully loads", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => {
    const moduleState = window.TextToSingingProviderModuleDiagnostics?.getStatus?.();
    const provider = window.TextToSingingLocalProvider;
    if (moduleState?.phase !== "loaded" || !provider || typeof provider.getStatus !== "function") return false;
    const status = provider.getStatus();
    return status.registered === true && status.selfTest?.status === "PASSED";
  }, null, { timeout: 20000 });
  await expect(page.locator("#engineNote")).toContainText("प्राकृतिक महिला-स्वर की गुणवत्ता की पुष्टि अलग श्रवण-परीक्षण से होगी।");
  await expect(page.locator("#engineNote")).not.toContainText("Provider आवश्यक है");
});

test("Hindi pronunciation path renders non-silent multi-line audio and reports completion", async ({ page }) => {
  await instrumentWebAudio(page, false);
  await waitForProvider(page);
  await page.locator("#langHindi").click();
  await expect(page.locator("#langHindi")).toHaveAttribute("aria-pressed", "true");
  const result = await completeMultiLineSinging(page, "कमल खिला है।\nसुनहरी धूप आई।");
  expect(result.orchestrator.providerRegistered).toBe(true);
  expect(result.provider.engine.audioContextState).toBe("running");
  expect(result.audioMeter.nonSilentFrames).toBeGreaterThan(0);
  expect(result.observedLineIndices).toContain(0);
  expect(result.observedLineIndices).toContain(1);
});

test("Hindi raga and tala controls drive a completed audio session", async ({ page }) => {
  await instrumentWebAudio(page, false);
  await waitForProvider(page);
  await page.locator("#langHindi").click();
  await page.locator("#ragaSelect").selectOption("bhairav");
  await page.locator("#talaSelect").selectOption("dadra");
  const result = await completeMultiLineSinging(page, "मन में मधुर स्वर।\nसंगीत की धारा।");
  expect(result.provider.engine.audioContextState).toBe("running");
  expect(result.audioMeter.nonSilentFrames).toBeGreaterThan(0);
  expect(result.observedLineIndices).toContain(1);
});
