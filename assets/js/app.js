/* QUALITY LABEL: PURE-PRODUCTION-LEVEL-5
 * Certification status: pending TypeScript source migration and test evidence.
 * This is the current browser runtime controller; it is not the audio engine.
 */
/* Swar-Sadhika / Text-to-Singing browser controller.
 * This module owns the page UI only. It does not synthesize audio.
 * The future local C++23/WebAssembly engine must register the documented
 * TextToSingingEngine and TextToSingingLocalProvider contracts before use.
 */
"use strict";

(() => {
  const appWindow = window;

  /** @param {string} id */
  function byId(id) {
    const node = document.getElementById(id);
    if (!node) throw new Error("Required UI element is missing: " + id);
    return node;
  }

  const ui = {
    sourceText: /** @type {HTMLTextAreaElement} */ (byId("sourceText")),
    mediaPicker: /** @type {HTMLInputElement} */ (byId("mediaPicker")),
    mediaStage: byId("mediaStage"),
    emptyState: byId("emptyState"),
    currentLine: byId("currentLine"),
    fullScreenSing: /** @type {HTMLButtonElement} */ (byId("fullScreenSing")),
    statusMessage: byId("statusMessage"),
    fullscreenNotice: byId("fullscreenNotice"),
    fileName: byId("fileName"),
    langSanskrit: /** @type {HTMLButtonElement} */ (byId("langSanskrit")),
    langHindi: /** @type {HTMLButtonElement} */ (byId("langHindi")),
    languageNote: byId("languageNote"),
    textHelper: byId("textHelper"),
    engineNote: byId("engineNote")
  };

  const copy = {
    sa: {
      placeholder: "यहाँ संस्कृत मंत्र, श्लोक या स्तोत्र लिखें…",
      languageNote: "चयनित भाषा: संस्कृत",
      helper: "मूल पाठ ज्यों का त्यों इंजन को भेजा जाएगा। अक्षर, मात्रा या संयुक्ताक्षर अपने-आप नहीं बदले जाएँगे।",
      emptyText: "कृपया गायन के लिए संस्कृत पाठ लिखें।",
      complete: "गायन सत्र पूरा हुआ।"
    },
    hi: {
      placeholder: "यहाँ हिंदी भजन, कविता या पाठ लिखें…",
      languageNote: "चयनित भाषा: हिंदी",
      helper: "मूल पाठ ज्यों का त्यों इंजन को भेजा जाएगा। शब्दों या विराम-चिह्नों में अपने-आप बदलाव नहीं होगा।",
      emptyText: "कृपया गायन के लिए हिंदी पाठ लिखें।",
      complete: "गायन सत्र पूरा हुआ।"
    }
  };

  let selectedLanguage = "sa";
  let mediaObjectUrl = null;
  /** @type {HTMLImageElement | HTMLVideoElement | null} */
  let mediaElement = null;
  /** @type {{ stop: (() => unknown) | null } | null} */
  let activeSession = null;
  let immersive = false;

  /** @param {string} message @param {"info"|"error"|"success"} [kind] */
  function setStatus(message, kind = "info") {
    ui.statusMessage.textContent = message;
    ui.statusMessage.dataset.kind = kind;
  }

  /** @param {string} source */
  function sourceLines(source) {
    if (typeof source !== "string" || source.length === 0) return [];
    // Split only at line endings already present in the original text.
    return source.split(/\r\n|\n|\r/).filter((line) => line.trim().length > 0);
  }

  function renderPreview() {
    if (activeSession || immersive) return;
    const lines = sourceLines(ui.sourceText.value);
    ui.currentLine.textContent = lines.length ? lines[0] : "";
    ui.currentLine.lang = selectedLanguage;
    ui.currentLine.dataset.mode = "preview";
    delete ui.currentLine.dataset.kind;
    delete ui.currentLine.dataset.lineIndex;
  }

  /** @param {"sa"|"hi"} language */
  function selectLanguage(language) {
    if (language !== "sa" && language !== "hi") return;
    selectedLanguage = language;
    const languageCopy = copy[language];
    ui.langSanskrit.setAttribute("aria-pressed", String(language === "sa"));
    ui.langHindi.setAttribute("aria-pressed", String(language === "hi"));
    ui.sourceText.lang = language;
    ui.currentLine.lang = language;
    ui.sourceText.placeholder = languageCopy.placeholder;
    ui.languageNote.textContent = languageCopy.languageNote;
    ui.textHelper.textContent = languageCopy.helper;
    renderPreview();
  }

  function refreshEngineStatus() {
    const engine = appWindow.TextToSingingEngine;
    const provider = appWindow.TextToSingingLocalProvider;

    if (!engine || typeof engine.sing !== "function" ||
        typeof engine.getStatus !== "function" ||
        !provider || typeof provider.getStatus !== "function") {
      ui.engineNote.textContent =
        "ऐप नियंत्रक सक्रिय है। वास्तविक स्थानीय गायन इंजन अभी इस संस्करण में कनेक्ट नहीं है।";
      ui.engineNote.dataset.kind = "info";
      return;
    }

    ui.engineNote.textContent =
      "गायन इंजन का इंटरफ़ेस मिला है। उपयोग से पहले readiness और self-test की जाँच होगी।";
    ui.engineNote.dataset.kind = "info";
  }

  function releaseMediaUrl() {
    if (mediaObjectUrl) {
      URL.revokeObjectURL(mediaObjectUrl);
      mediaObjectUrl = null;
    }
  }

  function stopVideo() {
    if (mediaElement instanceof HTMLVideoElement) {
      mediaElement.loop = false;
      mediaElement.pause();
    }
  }

  function restartPreviewVideo() {
    if (!activeSession || !(mediaElement instanceof HTMLVideoElement)) return;
    mediaElement.currentTime = 0;
    const playAttempt = mediaElement.play();
    if (playAttempt && typeof playAttempt.catch === "function") {
      playAttempt.catch(() => {});
    }
  }

  /** @param {File} file */
  function renderSelectedMedia(file) {
    releaseMediaUrl();
    if (mediaElement) {
      mediaElement.removeEventListener("ended", restartPreviewVideo);
      mediaElement.remove();
      mediaElement = null;
    }

    ui.emptyState.classList.add("is-hidden");
    ui.currentLine.textContent = "";
    mediaObjectUrl = URL.createObjectURL(file);

    const isVideo = file.type.startsWith("video/");
    const media = isVideo
      ? document.createElement("video")
      : document.createElement("img");

    media.className = "selected-media";
    media.src = mediaObjectUrl;

    if (media instanceof HTMLVideoElement) {
      media.muted = true;
      media.autoplay = true;
      media.loop = true;
      media.playsInline = true;
      media.preload = "metadata";
      media.addEventListener("ended", restartPreviewVideo);
      const attempt = media.play();
      if (attempt && typeof attempt.catch === "function") {
        attempt.catch(() => setStatus("वीडियो प्रीव्यू चलाने के लिए डिस्प्ले पर टैप करें।"));
      }
    } else if (media instanceof HTMLImageElement) {
      media.alt = "चयनित गैलरी फोटो";
      media.decoding = "async";
    }

    ui.mediaStage.insertBefore(media, ui.currentLine);
    mediaElement = media;
    ui.fileName.textContent = file.name;
    renderPreview();
  }

  function hasFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function exitImmersive(requestNativeExit = true) {
    immersive = false;
    document.documentElement.classList.remove("immersive");
    document.body.classList.remove("immersive");

    if (requestNativeExit && hasFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exit === "function") {
        try {
          const result = exit.call(document);
          if (result && typeof result.catch === "function") result.catch(() => {});
        } catch (_) {
          // The browser may already be exiting fullscreen.
        }
      }
    }
  }

  /** Must be called directly within the user's click gesture. */
  function enterImmersiveFromGesture() {
    immersive = true;
    document.documentElement.classList.add("immersive");
    document.body.classList.add("immersive");

    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (typeof request !== "function") {
      showNotice("Native Fullscreen API उपलब्ध नहीं है। बाहर आने के लिए स्क्रीन पर टैप करें।", "info");
      return Promise.resolve(false);
    }

    try {
      const result = root.requestFullscreen
        ? root.requestFullscreen({ navigationUI: "hide" })
        : root.webkitRequestFullscreen();
      return Promise.resolve(result).then(() => true).catch(() => {
        showNotice("ब्राउज़र ने पूर्ण स्क्रीन की अनुमति नहीं दी। बाहर आने के लिए स्क्रीन पर टैप करें।", "error");
        return false;
      });
    } catch (_) {
      showNotice("ब्राउज़र ने पूर्ण स्क्रीन शुरू नहीं की। बाहर आने के लिए स्क्रीन पर टैप करें।", "error");
      return Promise.resolve(false);
    }
  }

  /** @param {string} message @param {"info"|"error"} [kind] */
  function showNotice(message, kind = "info") {
    ui.fullscreenNotice.textContent = message;
    ui.fullscreenNotice.dataset.kind = kind;
    ui.fullscreenNotice.hidden = false;
  }

  function clearNotice() {
    ui.fullscreenNotice.textContent = "";
    ui.fullscreenNotice.hidden = true;
    delete ui.fullscreenNotice.dataset.kind;
  }

  function cancelActiveSession() {
    const session = activeSession;
    activeSession = null;
    if (session && typeof session.stop === "function") {
      try {
        const result = session.stop();
        if (result && typeof result.catch === "function") result.catch(() => {});
      } catch (_) {
        // Cleanup must continue even when an engine's stop method fails.
      }
    }
  }

  function finishSession() {
    activeSession = null;
    stopVideo();
    clearNotice();
    exitImmersive();
    renderPreview();
    setStatus(copy[selectedLanguage].complete, "success");
  }

  /** @param {unknown} error */
  function failSession(error) {
    activeSession = null;
    stopVideo();
    const detail = error instanceof Error ? " (" + error.message + ")" : "";
    const message = "गायन सत्र विफल हुआ।" + detail;
    showNotice(message, "error");
    setStatus(message, "error");
  }

  /** @param {{lineText:string,lineIndex?:number|null}} payload */
  function onCurrentLine(payload) {
    if (!activeSession || !payload || typeof payload.lineText !== "string") return;
    ui.currentLine.textContent = payload.lineText;
    ui.currentLine.lang = selectedLanguage;
    clearNotice();
    delete ui.currentLine.dataset.kind;
    if (Number.isInteger(payload.lineIndex)) {
      ui.currentLine.dataset.lineIndex = String(payload.lineIndex);
    }
  }

  function readinessError() {
    const engine = appWindow.TextToSingingEngine;
    const provider = appWindow.TextToSingingLocalProvider;

    if (!engine || typeof engine.sing !== "function" || typeof engine.getStatus !== "function") {
      return "स्थानीय Text-to-Singing Orchestrator उपलब्ध नहीं है। गायन शुरू नहीं किया गया।";
    }
    if (!provider || typeof provider.getStatus !== "function") {
      return "स्थानीय गायन Provider उपलब्ध नहीं है। गायन शुरू नहीं किया गया।";
    }

    try {
      const engineStatus = engine.getStatus();
      const providerStatus = provider.getStatus();

      if (!engineStatus || engineStatus.ready !== true ||
          engineStatus.providerRegistered !== true || providerStatus.registered !== true) {
        return "गायन इंजन या Provider तैयार/पंजीकृत नहीं है। गायन शुरू नहीं किया गया।";
      }
      if (!providerStatus.engine || providerStatus.engine.ready !== true ||
          !providerStatus.selfTest || providerStatus.selfTest.status !== "PASSED") {
        return "स्थानीय Audio Engine का Self-Test सफल नहीं हुआ। गायन शुरू नहीं किया गया।";
      }
      if (engineStatus.output !== "singing" ||
          engineStatus.voiceGender !== "female" ||
          engineStatus.voiceStyle !== "melodic" ||
          !Array.isArray(engineStatus.languages) ||
          !engineStatus.languages.includes("sa") ||
          !engineStatus.languages.includes("hi")) {
        return "संस्कृत/हिंदी और मधुर स्त्री-स्वर गायन क्षमता सत्यापित नहीं हुई। गायन शुरू नहीं किया गया।";
      }
    } catch (error) {
      return "गायन इंजन की readiness जाँच विफल हुई। गायन शुरू नहीं किया गया।";
    }

    return "";
  }

  function startSinging() {
    const originalText = ui.sourceText.value;
    if (!originalText.trim()) {
      setStatus(copy[selectedLanguage].emptyText, "error");
      clearNotice();
      return;
    }

    const failure = readinessError();
    if (failure) {
      setStatus(failure, "error");
      clearNotice();
      return;
    }

    const engine = appWindow.TextToSingingEngine;
    if (!engine) {
      setStatus("स्थानीय गायन इंजन उपलब्ध नहीं है।", "error");
      return;
    }

    if (activeSession) cancelActiveSession();
    const fullscreenRequest = enterImmersiveFromGesture();
    clearNotice();

    if (mediaElement instanceof HTMLVideoElement) {
      mediaElement.loop = true;
      const attempt = mediaElement.play();
      if (attempt && typeof attempt.catch === "function") attempt.catch(() => {});
    }

    setStatus("गायन सत्र शुरू किया जा रहा है…");
    const session = { stop: null };
    activeSession = session;

    try {
      const task = engine.sing({
        text: originalText,
        language: selectedLanguage,
        onLineStart: onCurrentLine,
        onComplete: finishSession,
        onError: failSession
      });

      if (task && typeof task.stop === "function") {
        session.stop = task.stop.bind(task);
      }

      Promise.resolve(task).then((result) => {
        if (activeSession !== session) return;
        if (result && result.completed === true) {
          finishSession();
        } else if (result && result.cancelled === true) {
          activeSession = null;
          stopVideo();
          exitImmersive();
          renderPreview();
        }
      }).catch((error) => {
        if (activeSession === session) failSession(error);
      });
    } catch (error) {
      failSession(error);
    }

    void fullscreenRequest;
  }

  function handleFullscreenChange() {
    if (!hasFullscreen() && immersive) {
      cancelActiveSession();
      stopVideo();
      exitImmersive(false);
      renderPreview();
    }
  }

  ui.langSanskrit.addEventListener("click", () => selectLanguage("sa"));
  ui.langHindi.addEventListener("click", () => selectLanguage("hi"));
  ui.mediaPicker.addEventListener("change", () => {
    const file = ui.mediaPicker.files && ui.mediaPicker.files[0];
    if (!file) return;

    if (!(file.type.startsWith("image/") || file.type.startsWith("video/"))) {
      setStatus("कृपया मान्य फोटो या वीडियो फ़ाइल चुनें।", "error");
      ui.mediaPicker.value = "";
      return;
    }

    renderSelectedMedia(file);
    setStatus("मीडिया सफलतापूर्वक चुना गया।", "success");
  });
  ui.sourceText.addEventListener("input", renderPreview);
  ui.fullScreenSing.addEventListener("click", startSinging);
  document.addEventListener("fullscreenchange", handleFullscreenChange);
  document.addEventListener("webkitfullscreenchange", handleFullscreenChange);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && immersive) {
      cancelActiveSession();
      stopVideo();
      exitImmersive();
      renderPreview();
    }
  });

  ui.mediaStage.addEventListener("click", () => {
    if (!immersive) return;
    cancelActiveSession();
    stopVideo();
    exitImmersive();
    renderPreview();
  });

  window.addEventListener("beforeunload", () => {
    if (activeSession && typeof activeSession.stop === "function") {
      try { activeSession.stop(); } catch (_) {}
    }
    releaseMediaUrl();
  });

  // Contract exposed to the future local C++23/WebAssembly controller.
  appWindow.TextToSingingView = Object.freeze({
    getSelectedLanguage: () => selectedLanguage,
    getSourceText: () => ui.sourceText.value,
    setCurrentLine: (lineText, lineIndex = null) => onCurrentLine({ lineText, lineIndex }),
    complete: finishSession,
    fail: failSession,
    exitImmersive
  });

  selectLanguage("sa");
  refreshEngineStatus();
  renderPreview();
})();
