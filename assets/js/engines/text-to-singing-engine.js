/*
 * Text-to-Singing orchestration engine
 * Version: 1.0.0
 * Runtime: browser (classic script); no network or cloud dependency.
 *
 * This module coordinates an explicitly registered local female singing
 * provider. singLine() must resolve only after the line's audio has finished
 * and return { status: "completed", completed: true, cancelled: false }.
 * This module does not synthesize or fake
 * audio by itself.
 */
(function attachTextToSingingEngine(root) {
  "use strict";

  if (!root) return;
  if (root.TextToSingingEngine && root.TextToSingingEngine.apiVersion === "1.0.0") {
    return;
  }

  var SUPPORTED_LANGUAGES = Object.freeze(["sa", "hi"]);
  var provider = null;
  var activeSession = null;
  var sessionCounter = 0;

  function makeError(code, message, cause) {
    var error = new Error(message);
    error.name = "TextToSingingEngineError";
    error.code = code;
    if (cause !== undefined) error.cause = cause;
    return error;
  }

  function isFunction(value) {
    return typeof value === "function";
  }

  function hasLanguage(list, language) {
    return Array.isArray(list) && list.indexOf(language) !== -1;
  }

  function validateProvider(candidate) {
    if (!candidate || typeof candidate !== "object") {
      throw makeError("INVALID_PROVIDER", "A provider object is required.");
    }
    if (typeof candidate.id !== "string" || candidate.id.trim().length === 0) {
      throw makeError("INVALID_PROVIDER_ID", "The local singing provider must have a non-empty id.");
    }
    if (candidate.local !== true || candidate.offline !== true) {
      throw makeError("PROVIDER_NOT_LOCAL", "Only a verified local, offline provider can be registered.");
    }
    if (!candidate.capabilities || typeof candidate.capabilities !== "object") {
      throw makeError("CAPABILITIES_REQUIRED", "The provider must declare its verified capabilities.");
    }
    var capabilities = candidate.capabilities;
    if (capabilities.output !== "singing" || capabilities.voiceGender !== "female" || capabilities.voiceStyle !== "melodic") {
      throw makeError(
        "VOICE_CAPABILITY_MISMATCH",
        "The provider must declare female, melodic singing output; speech-only or unidentified voices are not accepted."
      );
    }
    if (!SUPPORTED_LANGUAGES.every(function (language) {
      return hasLanguage(capabilities.languages, language);
    })) {
      throw makeError("LANGUAGE_CAPABILITY_MISMATCH", "The provider must support both Sanskrit (sa) and Hindi (hi).");
    }
    if (!isFunction(candidate.singLine)) {
      throw makeError("SING_LINE_REQUIRED", "The provider must implement singLine(request).");
    }
    return true;
  }

  function splitSourceIntoLines(source) {
    var lines = [];
    var start = 0;
    var lineIndex = 0;
    var cursor = 0;

    while (cursor < source.length) {
      var code = source.charAt(cursor);
      if (code === "\n" || code === "\r") {
        var text = source.slice(start, cursor);
        if (text.trim().length > 0) {
          lines.push(Object.freeze({
            text: text,
            lineIndex: lineIndex,
            sourceStart: start,
            sourceEnd: cursor
          }));
        }
        if (code === "\r" && source.charAt(cursor + 1) === "\n") cursor += 1;
        lineIndex += 1;
        cursor += 1;
        start = cursor;
      } else {
        cursor += 1;
      }
    }

    if (start <= source.length) {
      var lastText = source.slice(start);
      if (lastText.trim().length > 0) {
        lines.push(Object.freeze({
          text: lastText,
          lineIndex: lineIndex,
          sourceStart: start,
          sourceEnd: source.length
        }));
      }
    }
    return lines;
  }

  function stopSession(session) {
    if (!session || session.stopped || session.finished) return Promise.resolve(false);
    session.stopped = true;
    try {
      session.controller.abort();
    } catch (_) {
      // AbortController.abort() is synchronous; ignore legacy implementation errors.
    }

    var cancellation = Promise.resolve();
    if (provider && isFunction(provider.cancelLine) && session.currentLine) {
      try {
        cancellation = Promise.resolve(provider.cancelLine({
          sessionId: session.id,
          lineIndex: session.currentLine.lineIndex,
          signal: session.controller.signal
        }));
      } catch (error) {
        cancellation = Promise.reject(error);
      }
    }

    return cancellation.catch(function () {
      return undefined;
    }).then(function () {
      if (activeSession === session) activeSession = null;
      return true;
    });
  }

  function registerProvider(candidate) {
    validateProvider(candidate);
    if (activeSession && !activeSession.finished && !activeSession.stopped) {
      throw makeError("SESSION_ACTIVE", "Stop the active singing session before replacing its provider.");
    }
    var capabilitiesSnapshot = Object.freeze({
      output: candidate.capabilities.output,
      voiceGender: candidate.capabilities.voiceGender,
      voiceStyle: candidate.capabilities.voiceStyle,
      languages: Object.freeze(candidate.capabilities.languages.slice())
    });
    provider = Object.freeze({
      id: candidate.id,
      local: true,
      offline: true,
      capabilities: capabilitiesSnapshot,
      singLine: candidate.singLine.bind(candidate),
      cancelLine: isFunction(candidate.cancelLine) ? candidate.cancelLine.bind(candidate) : null
    });
    return Object.freeze({
      registered: true,
      providerId: provider.id,
      local: true,
      offline: true,
      capabilities: capabilitiesSnapshot
    });
  }

  function unregisterProvider(providerId) {
    if (!provider) return false;
    if (providerId && provider.id !== providerId) return false;
    if (activeSession && !activeSession.finished && !activeSession.stopped) {
      throw makeError("SESSION_ACTIVE", "Stop the active singing session before unregistering its provider.");
    }
    provider = null;
    return true;
  }

  function getStatus() {
    return Object.freeze({
      apiVersion: "1.0.0",
      providerRegistered: Boolean(provider),
      providerId: provider ? provider.id : null,
      ready: Boolean(provider),
      output: provider ? provider.capabilities.output : null,
      voiceGender: provider ? provider.capabilities.voiceGender : null,
      voiceStyle: provider ? provider.capabilities.voiceStyle : null,
      languages: provider ? provider.capabilities.languages.slice() : [],
      sessionActive: Boolean(activeSession && !activeSession.finished && !activeSession.stopped)
    });
  }

  function sing(options) {
    options = options || {};
    var sourceText = options.text;
    var language = options.language;
    var raga = options.raga;
    var tala = options.tala;
    var onLineStart = options.onLineStart;
    var onComplete = options.onComplete;
    var onError = options.onError;

    if (typeof sourceText !== "string" || sourceText.trim().length === 0) {
      return Promise.reject(makeError("EMPTY_TEXT", "Singing text must be a non-empty string."));
    }
    if (SUPPORTED_LANGUAGES.indexOf(language) === -1) {
      return Promise.reject(makeError("UNSUPPORTED_LANGUAGE", "Language must be Sanskrit (sa) or Hindi (hi)."));
    }
    if (onLineStart !== undefined && !isFunction(onLineStart)) {
      return Promise.reject(makeError("INVALID_CALLBACK", "onLineStart must be a function."));
    }
    if (onComplete !== undefined && !isFunction(onComplete)) {
      return Promise.reject(makeError("INVALID_CALLBACK", "onComplete must be a function."));
    }
    if (onError !== undefined && !isFunction(onError)) {
      return Promise.reject(makeError("INVALID_CALLBACK", "onError must be a function."));
    }
    if (!provider) {
      var missingProvider = makeError(
        "PROVIDER_UNAVAILABLE",
        "No verified local female melodic singing provider is registered. No audio has been generated."
      );
      if (isFunction(onError)) {
        try { onError(missingProvider); } catch (_) { /* preserve the engine error */ }
      }
      return Promise.reject(missingProvider);
    }
    if (!hasLanguage(provider.capabilities.languages, language)) {
      return Promise.reject(makeError("LANGUAGE_NOT_AVAILABLE", "The registered provider does not support the selected language."));
    }

    var lines = splitSourceIntoLines(sourceText);
    if (lines.length === 0) {
      return Promise.reject(makeError("NO_SINGABLE_LINES", "The text contains no non-empty lines to sing."));
    }

    if (activeSession && !activeSession.finished && !activeSession.stopped) {
      return Promise.reject(makeError("SESSION_ACTIVE", "A singing session is already active."));
    }

    var controller;
    if (typeof root.AbortController === "function") {
      controller = new root.AbortController();
    } else {
      return Promise.reject(makeError("ABORT_CONTROLLER_UNAVAILABLE", "This browser does not provide AbortController."));
    }

    sessionCounter += 1;
    var session = {
      id: "tts-session-" + sessionCounter,
      controller: controller,
      currentLine: null,
      stopped: false,
      finished: false
    };
    activeSession = session;

    var completion = (async function runSession() {
      try {
        for (var index = 0; index < lines.length; index += 1) {
          if (session.stopped || controller.signal.aborted) {
            return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, sessionId: session.id });
          }
          var line = lines[index];
          session.currentLine = line;

          if (isFunction(onLineStart)) {
            onLineStart(Object.freeze({
              lineText: line.text,
              lineIndex: line.lineIndex,
              sourceStart: line.sourceStart,
              sourceEnd: line.sourceEnd,
              language: language,
              sessionId: session.id
            }));
          }

          var providerResult = await provider.singLine(Object.freeze({
            text: line.text,
            language: language,
            raga: raga,
            tala: tala,
            lineIndex: line.lineIndex,
            sourceStart: line.sourceStart,
            sourceEnd: line.sourceEnd,
            sessionId: session.id,
            signal: controller.signal
          }));

          if (session.stopped || controller.signal.aborted) {
            return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, sessionId: session.id });
          }
          if (!providerResult || providerResult.schemaVersion !== 1 || providerResult.status !== "completed" ||
              providerResult.completed !== true || providerResult.cancelled !== false) {
            throw makeError("LINE_COMPLETION_CONTRACT_VIOLATION",
              "The local singing provider returned an invalid completion result for line " + line.lineIndex + ".");
          }
        }

        session.finished = true;
        if (activeSession === session) activeSession = null;
        var summary = Object.freeze({
          schemaVersion: 1,
          status: "completed",
          completed: true,
          cancelled: false,
          sessionId: session.id,
          lineCount: lines.length,
          language: language,
          sourceLength: sourceText.length
        });
        if (isFunction(onComplete)) onComplete(summary);
        return summary;
      } catch (error) {
        if (session.stopped || controller.signal.aborted) {
          session.finished = true;
          if (activeSession === session) activeSession = null;
          return Object.freeze({ schemaVersion: 1, status: "cancelled", completed: false, cancelled: true, sessionId: session.id });
        }
        session.finished = true;
        if (activeSession === session) activeSession = null;
        var causeMessage = error && typeof error.message === "string" ? error.message : String(error || "Unknown provider error");
        var causeCode = error && typeof error.code === "string" ? " [" + error.code + "]" : "";
        var engineError = error && error.name === "TextToSingingEngineError"
          ? error
          : makeError("PROVIDER_FAILED", "The local singing provider failed" + causeCode + ": " + causeMessage, error);
        if (isFunction(onError)) {
          try { onError(engineError); } catch (_) { /* keep the provider failure as primary */ }
        }
        throw engineError;
      }
    })();

    // Attach cancellation to the promise so consumers can retain a live handle.
    completion.stop = function () { return stopSession(session); };
    completion.sessionId = session.id;
    return completion;
  }

  var api = {
    apiVersion: "1.0.0",
    supportedLanguages: SUPPORTED_LANGUAGES,
    registerProvider: registerProvider,
    unregisterProvider: unregisterProvider,
    getStatus: getStatus,
    sing: sing
  };

  root.TextToSingingEngine = Object.freeze(api);
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
