# SWAR-SADHIKA / TEXT-TO-SINGING
## Small++ Production Architecture — Level 5

**Architecture label:** `PURE-PRODUCTION-LEVEL-5`  
**State:** structure defined; implementation and certification are incomplete.  
**Application target:** GitHub Pages + Android Chrome (web application).  
**No APK/native Android host is included in this baseline.**

This document is the source of truth for the minimum production structure. It does not certify that a planned file exists or that singing works. A file receives the Level-5 label as a mandatory target; its Level-5 status is earned only after its own tests and the integration gates below pass.

---

## 1. Locked technical direction

- **Audio, phonology and singing core:** C++23.
- **App controller and orchestration:** TypeScript, compiled to browser JavaScript.
- **Presentation:** HTML5 + CSS.
- **Browser audio output:** Web Audio API + AudioWorklet, with PCM supplied by the local engine.
- **C++ browser build:** Emscripten → modular ES module loader + WebAssembly binary.
- **Execution:** local in-browser. No cloud inference, paid AI API, mandatory server, remote TTS, CDN runtime dependency or network voice fallback.
- **Android path:** Android Chrome runs the same WebAssembly build. NDK, Kotlin/JNI and Oboe are out of scope unless an APK is separately authorized.

Emscripten can compile C/C++ to WebAssembly and generate the JavaScript runtime glue; its modular output keeps the generated module isolated instead of adding engine globals to the page. CMake supports the Emscripten toolchain through `emcmake`. [Emscripten: overview](https://emscripten.org/docs/introducing_emscripten/about_emscripten.html) · [Modular output](https://emscripten.org/docs/compiling/Modularized-Output.html) · [CMake](https://emscripten.org/docs/compiling/CMake.html)

---

## 2. Minimum file tree

```text
Text-to-Singing/
├── index.html                         # HTML shell; one app module entry
├── ARCHITECTURE.md                    # this contract and audit record
├── package.json                       # pinned development/build/test commands
├── package-lock.json                  # reproducible JS toolchain lock
├── tsconfig.json                      # strict TypeScript compilation
├── CMakeLists.txt                     # C++23 native tests + Emscripten target
├── assets/
│   ├── css/app.css                    # presentation only
│   ├── js/app.js                      # GENERATED from src/app.ts
│   └── wasm/
│       ├── swar_engine.mjs            # GENERATED Emscripten ES module
│       └── swar_engine.wasm           # GENERATED WebAssembly binary
├── src/
│   ├── app.ts                          # UI controller and app lifecycle
│   ├── engine/wasm-adapter.ts          # TS ↔ C ABI/WASM boundary
│   └── audio/
│       ├── pcm-output.ts               # AudioContext, queue and lifecycle
│       └── pcm-worklet.ts               # real-time PCM consumer
├── native/
│   ├── include/swar/engine_api.h       # narrow, versioned C ABI
│   ├── src/
│   │   ├── engine.cpp                  # engine lifecycle and pipeline owner
│   │   ├── phonology.cpp               # Sanskrit/Hindi front-end
│   │   ├── singing.cpp                 # prosody, source-filter and singing DSP
│   │   └── pcm.cpp                     # PCM renderer and output validation
│   └── tests/engine_contract.cpp       # native contract/unit tests
├── tests/app-contract.test.mjs         # browser-facing contract/regression tests
└── .github/workflows/quality.yml       # build, audit and test gates
```

**Small++ discipline:** no additional manager, registry, factory, helper or “brain” file is allowed unless a concrete caller, public contract and test are named in the same change. Empty placeholder files are prohibited. The four native source files are the minimum split between lifecycle, text/phonology, singing synthesis and PCM output.

### File ownership (single responsibility)

| File | Sole responsibility | Must not do |
|---|---|---|
| `index.html` | semantic page shell; load one app entry | parse Sanskrit, load the WASM itself, synthesize audio |
| `assets/css/app.css` | layout, responsive and accessible presentation | application state or audio logic |
| `src/app.ts` | UI events, session lifecycle, line display | DSP, phoneme generation or sample synthesis |
| `src/engine/wasm-adapter.ts` | load/version-check WASM; marshal exact UTF-8 and PCM contracts | alter user text or implement the synthesizer |
| `src/audio/pcm-output.ts` | create/resume/stop audio graph; schedule PCM | produce voice samples or invent a fallback voice |
| `src/audio/pcm-worklet.ts` | consume queued PCM frames in the audio render thread | text parsing, dynamic imports or heavyweight DSP |
| `native/include/swar/engine_api.h` | stable C ABI, explicit lengths, version and result codes | expose C++ classes/STL types across WASM boundary |
| `native/src/engine.cpp` | lifecycle, validation and pipeline coordination | DOM, browser APIs or remote calls |
| `native/src/phonology.cpp` | derive internal phonetic/timing representation | rewrite the immutable source text |
| `native/src/singing.cpp` | prosody and local vocal synthesis | playback, DOM or user-interface work |
| `native/src/pcm.cpp` | bounded PCM render, format and safety checks | choose a voice or modify text |

Generated `assets/js/app.js`, `assets/wasm/swar_engine.mjs` and `.wasm` are build outputs. They are never edited manually. The TypeScript compiler's `rootDir`/`outDir` mapping must preserve module paths, and `noEmitOnError` must prevent output when type-checking fails. [TypeScript TSConfig reference](https://www.typescriptlang.org/tsconfig/)

---

## 3. Only allowed dependency direction

```text
index.html
   └── assets/js/app.js  (compiled from src/app.ts)
         ├── src/engine/wasm-adapter.ts
         │     └── assets/wasm/swar_engine.mjs → swar_engine.wasm
         └── src/audio/pcm-output.ts
               └── src/audio/pcm-worklet.ts
                     ↑ PCM frames
              WASM engine output
```

Native dependency path:

```text
engine_api.h
    ↑
engine.cpp ── phonology.cpp
    ├──────── singing.cpp
    └──────── pcm.cpp
```

The C ABI is the only boundary between TypeScript/JavaScript and C++. No raw C++ class, STL container, exception or compiler-owned object crosses that boundary. Every exported function has an ABI version, explicit pointer + byte/sample length, declared sample format and defined error behavior.

---

## 4. Immutable text and Sanskrit/Hindi rules

1. The exact user input string is the authoritative source. The controller passes it unchanged.
2. No `normalize()`, transliteration rewrite, inserted spaces, changed matras, deleted conjuncts, punctuation replacement or language-specific source mutation is allowed.
3. Internal phoneme/timing data is a separate derived representation. It must retain source-span mapping back to the original text; it must never overwrite the source.
4. UTF-8 conversion must be length-aware. Embedded NUL, invalid UTF-8 and oversized input must have explicit reject/error behavior; silent truncation is prohibited.
5. Every text-integrity test compares the original input with the input received at the native boundary byte-for-byte.

---

## 5. Audio and voice safety contract

- The C++ core returns documented PCM (sample rate, channel count, frame count and sample type). The adapter validates all dimensions before playback.
- Every sample must be finite and within the documented output range. Buffer sizes and queue growth are bounded.
- AudioWorklet is the real-time output consumer; it must not parse text, fetch resources or allocate large working buffers on every render quantum. AudioWorklet processing runs away from the main UI thread. [MDN AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Using_AudioWorklet)
- The AudioContext is created/resumed from a trusted user gesture. Stop, error, page hide and context interruption must release/flush the session safely.
- Silent PCM, constant oscillator tones, pitch-shifted speech and a “female” label based only on pitch are not acceptable singing output.
- A natural/melodic female-voice claim requires a documented local female vocal source/voice bank or local acoustic model, adequate phonetic coverage, and listening evaluation on actual Android Chrome. If the output is only rule-based DSP, it must be identified as synthetic.
- No SpeechSynthesis/remote TTS/network voice fallback is permitted.

---

## 6. Mandatory Level-5 file label

Every hand-written source/config file must carry this exact label in a language-appropriate comment or, for JSON/HTML metadata, in the architecture/metadata mechanism:

`PURE-PRODUCTION-LEVEL-5`

A label is a quality target, not a passing grade. A file is **Level-5 CERTIFIED** only when all relevant evidence exists:

1. One responsibility, explicit public contract, no hidden global side effects, no duplicate implementation.
2. Strict types / explicit error paths / bounded input and memory / safe cleanup.
3. Deterministic build with pinned tool versions and lockfiles; generated outputs match source.
4. Unit or contract tests for normal, boundary, invalid and failure cases.
5. Static audit: syntax, imports/exports, dependencies, path casing, security, Unicode and resource lifecycle.
6. Integration test proves the file is imported by the actual app and changes real app behavior.
7. No unused, disconnected or placeholder code; no “ready” declaration without a real self-test.
8. Runtime network inspection confirms no cloud/API/CDN audio dependency.

JSON files cannot contain comments; their Level-5 designation is recorded in this manifest and validated by the tests. Generated files inherit the build's source label and reproducible-build evidence.

---

## 7. Build and test gates

Required commands (to be added to `package.json` / CI with pinned versions):

- `npm ci`
- `npm run typecheck` — strict TypeScript; zero diagnostics.
- `npm test` — app contracts and regression tests.
- Native CMake configure/build + `ctest --output-on-failure`.
- Emscripten configure via `emcmake cmake`, followed by the CMake build.
- Verify generated loader and WASM are both present, version matched and loaded successfully by the adapter.
- Verify no external runtime requests with the app running offline after first load (and in a clean cache/session).
- Browser integration: successful input → native boundary → PCM → AudioWorklet → completion; cancellation and error paths too.
- Physical Android Chrome test: user gesture, audio permission/autoplay behavior, sample rate, uninterrupted PCM playback, repeated sessions, stop/exit, screen/fullscreen behavior, and audible quality. Record device/Android/Chrome versions and result.

CI green alone is not proof of natural voice quality. A browser “non-zero audio” test alone is not proof of singing quality.

---

## 8. Audit of current GitHub main (before engine implementation)

At the inspected starting commit `abc4b55c6e4d01dc8cd148e17ddb5dea662afe48`, the repository contained only:

- `index.html`
- `assets/css/app.css`
- `assets/js/app.js`

| Audit item | Evidence in current tree | Result |
|---|---|---|
| Semantic HTML shell | one HTML5 entry page | PASS |
| External CSS | `assets/css/app.css` | PASS |
| Single JS module entry | one module script in `index.html` | PASS |
| Stale removed-engine imports | not present | PASS |
| UI readiness gate | controller refuses to start without a ready provider | PASS |
| TypeScript source/build | no `src/`, `tsconfig.json` or compiler config | GAP |
| C++23/Emscripten core | no CMake or native source | GAP |
| WASM adapter/runtime | no `assets/wasm/` | GAP |
| PCM AudioWorklet | no PCM contract or worklet | GAP |
| Automated/native tests | no tests | GAP |
| CI quality workflow | no workflow | GAP |
| Android Chrome audio evidence | not recorded | NOT VERIFIED |
| Natural female singing | no audio engine/data/evidence | NOT ACHIEVED |

**Audit conclusion:** the existing UI shell is separated cleanly, but the actual singing application architecture is not yet implemented. Do not mark this project or its files fully Level-5 certified until every GAP and NOT VERIFIED item has evidence. This structure introduces no empty files and no pretend engine.

---

## 9. Implementation order (no premature “complete” status)

1. Migrate the current UI controller into `src/app.ts`; compile it to the existing `assets/js/app.js`; run type-check and app-contract tests.
2. Establish and test the length-aware C ABI and C++23 native contract before adding synthesis logic.
3. Implement the text-preserving phonology front-end and its tests.
4. Implement the singing/prosody + local voice-source path; separately test PCM validity and voice-source coverage.
5. Compile the same core to modular WebAssembly; integrate the TypeScript adapter.
6. Add PCM output and AudioWorklet, then browser integration tests.
7. Run physical Android Chrome listening and lifecycle tests. Only then record audio-quality certification.

**Governance:** do not add `AGENT.md` / `एजेंट.md` in this work. That file remains gated by the user's separate explicit permission. No additional files may be added outside this tree without a concrete reason, dependency path, test and Level-5 label.
