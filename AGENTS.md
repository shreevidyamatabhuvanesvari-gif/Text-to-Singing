> **MANDATORY ARCHITECTURE AUTHORITY — READ FIRST**
>
> The normative architecture, interfaces, scientific constraints, implementation sequence, requirement register and release gates for this repository are defined in **[`docs/architecture/DIGITAL-SINGING-ENGINE-SPEC.md`](docs/architecture/DIGITAL-SINGING-ENGINE-SPEC.md)** (the **Digital Singing Engine Specification**, abbreviated **DSE-SPEC**).
>
> **Every contributor, coding agent, reviewer and release operator MUST read the complete current DSE-SPEC before planning, implementing, reviewing, testing or releasing any change that can affect Text-to-Singing.** This is mandatory, not optional background reading. Read it together with this AGENTS.md, README.md, applicable nested AGENTS.md files, and the actual target code/tests.
>
> **DSE-SPEC is the canonical technical authority.** This AGENTS.md translates it into repository working rules; it does not replace, weaken, reinterpret or silently override it. If this file, README.md, source comments, issue text, a pull request or an implementation shortcut conflicts with DSE-SPEC, stop, report the exact conflict and follow DSE-SPEC until the conflict is explicitly resolved by a reviewed specification change. A nested AGENTS.md may add stricter local rules but MUST NOT weaken either document.
>
> Before code changes, record the applicable DSE-SPEC section(s), requirement ID(s) from its Requirement Register, expected behavior, failure behavior and evidence plan in the PR/task description or equivalent review record. For documentation-only changes, check consistency with the DSE-SPEC and do not alter normative requirements without an explicit specification review.
>
> A change is not compliant merely because it compiles, passes a local self-test, produces non-silent audio, deploys, or has a registered provider. Acceptance requires the relevant DSE-SPEC tests and evidence. Do not mark a requirement VERIFIED or claim natural, feminine, raga-authentic, Vedic-authentic, offline, mobile-supported or production-ready without the exact evidence required by the specification.
>
> If the DSE-SPEC is unavailable, unreadable, internally contradictory or missing a necessary contract, do not guess or implement a potentially conflicting behavior. Report the blocker and propose a specification amendment first.
>
> The product scope lock in DSE-SPEC and the **Immutable Product Language Scope Lock** below are binding: Sanskrit and Hindi only. A scope change requires the exact product-owner signature **✍️ Anjali Awasthi** and a reviewed change to the normative documents, tests and implementation.

# AGENTS.md — Text-to-Singing Engineering Rules

These instructions apply to the whole repository. Before working on a target path, read the root AGENTS.md and every AGENTS.md whose directory scope contains that path. A deeper instruction file supplements these repository-wide rules. If two applicable files conflict, the deeper file governs only the local implementation detail; it must not weaken the project mission, privacy/security, correctness, or evidence requirements in this file. If a conflict remains ambiguous, follow the safer and stricter rule and record the conflict.

## 1. Mission: build a successful app

The primary objective is to build, launch, operate, and continuously improve an advanced, genuinely functional, active, dependable, and useful Text-to-Singing application. The goal is a real application people can use for complete tasks—not a static showcase, a collection of disconnected modules, or a demo that only appears to work.

Advanced means demonstrably better user outcomes, pronunciation, musical intelligence, expressive singing, reliability, accessibility, and maintainability. It does not mean unnecessary architectural complexity, fashionable dependencies, or features that are not fully implemented. Prefer a smaller complete workflow over a large set of incomplete capabilities.

The application must reliably turn supported text into understandable, musically coherent, expressive singing; make its operational state clear; recover safely from expected failures; work on its declared browsers/devices; protect user data; and be maintainable and testable. A feature is not functional merely because its UI control or code path exists. The full user journey from input through processing, audible output, completion, and recovery must work.

Make decisions in this order:
1. Real user value and complete end-to-end functionality.
2. Linguistic correctness, musical correctness, and perceptual singing quality.
3. Runtime reliability, recoverability, accessibility, privacy, and security.
4. Measured performance, compatibility, maintainability, and operational support.

Do not claim that a capability is complete, natural, production-ready, or universal without evidence appropriate to that claim.

## 2. Required reading and pre-change checks

Before editing any file:

1. Read the root AGENTS.md, every applicable nested AGENTS.md, and the current README.md.
2. Inspect the target file in full enough context to understand its purpose and callers.
3. Read relevant imports, dependencies, related UI code, tests, and configuration.
4. Check the intended branch and HEAD commit, plus the working-tree status and diff when using a local Git checkout. When working only through a GitHub/API interface that cannot expose a local working tree, inspect the branch head, target-file blob SHA, and relevant commit diff instead; explicitly state that local working-tree status was unavailable and never claim that it was clean. Never overwrite, discard, or silently absorb unrelated changes.
5. Identify the expected behavior, likely regressions, and the tests that will demonstrate correctness.
6. Check whether a relevant implementation or utility already exists before adding another one.

If repository state or a required instruction cannot be inspected, stop before making a risky change and report the limitation. Do not invent the state of files, tests, or commands.

## 3. Scope control and repository hygiene

- Make the smallest coherent change that solves the stated problem.
- Do not create, rename, move, or delete files unless the task requires it.
- Do not add generated artifacts, dependencies, services, analytics, or external APIs unless requested or clearly necessary and approved. Add or update documentation when this AGENTS.md, Section 12, a release requirement, or the user's task requires it; do not use this scope rule to avoid required documentation.
- Do not reformat or rewrite unrelated parts of a file.
- Preserve existing user work and project behavior unless the change explicitly intends to alter them.
- Keep generated files, temporary assets, credentials, private data, and local machine state out of commits.
- Never add secrets, API keys, access tokens, private recordings, or identifying user data to the repository.
- Explain any deliberate breaking change and update affected documentation.
- Do not ship placeholder screens, dead controls, hard-coded success responses, silent no-op handlers, fake progress, or sample audio presented as the requested generated result. Mocks, stubs, fixtures, and simulated responses belong in tests or clearly labelled development previews only; they must not silently become the production path.
- Do not mark a feature as available when its required engine, data, permission, configuration, or external dependency is absent. Show a clear unavailable/degraded state and a useful recovery action instead.
- Do not leave temporary debugging switches, bypasses, test credentials, or development-only behavior enabled in a public release.

## 4. Architecture and design boundaries

Keep the singing pipeline understandable and modular. Maintain clear responsibilities between:
- text normalization and language-specific phonetic analysis;
- syllable, prosody, duration, and pause planning;
- musical interpretation and melody/rhythm planning;
- vocal-source and vocal-tract/acoustic modelling;
- voice characterization and signal processing;
- audio rendering, provider contracts, orchestration, and UI state.

Do not make one module silently carry rules belonging to another layer. Avoid duplicated phonetic or musical rules across unrelated modules. Define stable interfaces between layers, document data ownership and lifecycle, and keep UI, orchestration, domain planning, DSP, and platform adapters independently testable. Avoid circular dependencies and hidden global mutable state.

Before introducing a new subsystem, establish the user problem it solves, its input/output contract, failure behavior, resource ownership, validation strategy, and how it fits the existing architecture. Do not build speculative framework layers without a concrete product need.

Prefer the project's local/browser-based processing approach where it meets quality and privacy requirements. Do not introduce a remote voice service, model download, telemetry, or transmission of user text/audio without explicit approval and a clear explanation of privacy, reliability, cost, and fallback implications.

Preserve safe DOM practices. Treat user text and file metadata as untrusted input. Do not use eval or inject untrusted content through innerHTML. Validate file types, sizes, and lifecycle handling for local media and audio resources. Revoke object URLs and release Web Audio nodes, contexts, and event listeners when no longer needed.

## 5. Linguistic and phonetic correctness

- Do not assume that one tokenizer or pronunciation rule set is correct for every language written in Devanagari.
- Keep Sanskrit and Hindi behavior distinguishable where their phonology differs. Do not add any language beyond Sanskrit and Hindi.
- Model vowels, vowel length, consonants, aspiration, conjuncts, anusvara, chandrabindu, visarga, nukta, pauses, and prosody deliberately.
- Handle context-sensitive rules, schwa behavior, sandhi, syllabification, and exceptions explicitly where applicable; do not approximate them with unvalidated global substitutions.
- Ground linguistic rules in credible linguistic, grammatical, phonetic, or tradition-specific sources. Record important references, scope, and exceptions in code comments or project documentation where useful.
- Test real words and sentences, not only isolated characters. Include edge cases and negative cases.

Do not present Sanskrit, Vedic recitation, ordinary Hindi, bhajan, khayal, and other traditions as interchangeable. Respect their distinct pronunciation, accent, prosody, intonation, and performance conventions.

## 6. Musicological correctness

A fixed pitch sequence or generic melody is not a substitute for a music system.

Keep concepts such as swara, shruti, raga, chalan, pakad, nyas, ornamentation, taal, laya, chhanda, and style-specific phrasing explicit when implemented. Do not claim raga-accurate or tradition-authentic output until the applicable rules and exceptions have been validated by competent references and listening evaluation.

Separate musical rules that are universal from those specific to a raga, composition, language, region, or performance tradition. Never silently force every text into one melody or rhythm.

## 7. Vocal and acoustic modelling

Treat vocal-tract, vocal-fold, breath, phonation, register, resonance, articulation, and voice-character processing as distinct concepts.

- Label numerical models as approximations unless validated against appropriate physiological/acoustic evidence.
- A pitch shift, formant filter, or preset does not by itself establish a realistic female voice or a trained singer.
- Do not infer a speaker's gender or identity from a voice profile unless a validated and appropriately scoped method exists.
- Keep model parameters bounded and stable; handle invalid inputs and extreme values safely.
- Evaluate both signal-level behavior and perceived sound quality. Passing numerical checks alone does not prove natural singing.

## 8. Audio lifecycle and integration contracts

Treat the engine, provider, and application orchestrator as one end-to-end contract.

For every audio run, define and test:
- successful completion and the exact completion result shape;
- start, pause/resume where supported, cancellation, and disposal;
- errors, timeouts, and fallback behavior;
- single-line and multi-line sequencing;
- AudioWorklet and non-Worklet fallback paths;
- UI state transitions and user-visible success/failure messages.

Use one explicit, documented success contract across engine, provider, and orchestrator. Do not let one layer report success while another interprets the same result as failure. In particular, test the completion flag/status agreement rather than assuming that audio starting means a run completed successfully.

Always release audio nodes, timers, event handlers, and object URLs on completion, cancellation, failure, or page teardown.

Define an explicit, consistent session state model across the engine, provider, orchestrator, and UI. State transitions must be deterministic and stale asynchronous results from an earlier session must not overwrite a newer session. Make repeated activation, duplicate completion, cancellation during initialization, timeout, and disposal idempotent where appropriate. Never report completed until the output and all required processing have actually completed. Define the result schema before connecting layers; if a layer returns an invalid or incompatible result, treat it as a contract error, stop safely, and report the failure. Do not silently coerce an invalid result into success or hide a contract mismatch.

## 9. Testing and evidence requirements

Tests are part of implementation, not optional cleanup.

For each change:
1. For code or behavior changes, add or update focused automated tests. For documentation-only changes, verify factual consistency, internal links, formatting, and the accuracy of described commands instead of adding irrelevant code tests.
2. For code changes, run the relevant unit/module tests; run integration and browser tests when the UI, audio, providers, persistence, or orchestration are affected.
3. Exercise normal, boundary, invalid-input, failure, cancellation, and fallback paths according to the change's risk.
4. Run available lint, type, build, security, and CI checks when configured. Do not invent commands or imply a check exists when it does not.
5. Review the final diff for unintended changes and verify that the implemented behavior satisfies the acceptance criteria.
6. For documentation-only changes, run applicable link/format checks when available and manually verify repository paths, commands, branch/commit references, and current implementation claims.

For audio-related changes, include deterministic signal/contract checks and browser playback checks where available. Perceptual claims require listening evaluation with defined criteria and representative listeners; numerical self-tests alone are insufficient.

Never write a test that returns a hard-coded success value or merely asserts that a function exists while claiming to verify real behavior. Tests must exercise the actual behavior or graph/connection being claimed.

Report exactly which commands ran, which passed or failed, and which could not be run. Do not say "all tests pass" when only a build, a self-test, or a deployment succeeded. A successful static-site deployment does not prove that singing works.

## 10. Browser, accessibility, and user experience

- Maintain an explicit supported-browser/device list and test against it; do not advertise a platform merely because the page appears to load.
- Account for browser autoplay restrictions and AudioContext activation/resume requirements.
- Give clear readiness, progress, completion, and actionable error states. Do not label the app ready merely because a JavaScript module loaded.
- Make every visible control perform its stated action or visibly indicate why it is unavailable. Prevent double submission and show meaningful feedback for long-running work.
- Treat keyboard navigation, focus order, screen-reader names/status announcements, contrast, touch targets, zoom, and responsive layouts as product requirements, not optional polish.
- Keep interface language, phonetic output, error messages, and selected-language state consistent. Do not silently change the user's language or style selection.
- Avoid blocking the UI during synthesis; handle long text and large local media without unbounded memory growth.
- Ensure the user can understand what is being generated, which language/style is selected, and what the app could not process.

## 11. Dependencies, performance, and compatibility

- Prefer existing platform APIs and existing dependencies over adding packages.
- Add a dependency only when it materially improves the app; explain its purpose, license, size, security/update posture, and offline implications.
- Verify the license and provenance of third-party code, fonts, audio samples, datasets, and model assets before adding or distributing them.
- Measure startup time, time to first audible output, processing latency, CPU use, memory, audio continuity, and behavior on long input before making performance claims. Establish targets from user needs and observed baselines rather than arbitrary numbers.
- Avoid unbounded buffers, unnecessary resampling, repeated expensive analysis, and leaked audio resources.
- Preserve graceful fallback behavior where the platform lacks a feature.
- When changing dynamic import or cache-busting behavior, check all related module URLs and version identifiers for consistency.

## 12. Documentation and claims

Update README.md when user-visible behavior, supported languages/styles, setup, limitations, or architecture materially changes.

Document current behavior separately from planned work. Clearly mark experimental, incomplete, untested, or platform-dependent capabilities. Cite or identify authoritative sources for specialist phonetic, musicological, and physiological rules where appropriate.

Never turn an audit finding into a timeless fact: tie findings to the inspected commit/date and re-audit after relevant code changes.

## 13. Git and commit discipline

- Confirm the intended branch and clean/understood working tree before editing and before committing.
- Do not push directly to main for substantial or risky code changes unless the user explicitly directs it. Prefer a focused feature/fix branch and reviewable changes.
- Keep commits focused; use a message that describes the actual change.
- Do not claim a commit or push succeeded until the GitHub result confirms it.
- After a commit, verify the resulting commit SHA and inspect the changed file or diff.
- Never force-push, rewrite shared history, or change branch protection without explicit authorization.

## 14. Product requirements and acceptance criteria

Every user-visible feature or material behavior change must start from a clear user problem and an intended outcome. Before implementation, identify:
- the intended user and use case;
- supported input, language, singing style, and expected output;
- explicit non-goals and unsupported cases;
- observable acceptance criteria, including error and recovery behavior;
- the evidence needed to decide whether the feature is successful.

Do not invent product requirements from implementation convenience. Keep acceptance criteria testable. For performance-sensitive work, establish a baseline and a measurable target for latency, CPU use, memory, audio continuity, and long-text behavior; do not choose arbitrary thresholds without measurement or a stated product requirement.

Do not mark a feature complete merely because its code path exists. Verify the user journey from input through planning, synthesis, playback, completion, and error handling.

Define a feature's done criteria before implementation. At minimum, include the happy path, supported input boundaries, clear unsupported-input behavior, user-visible state transitions, resource cleanup, accessibility impact, and the relevant automated/manual evidence. Features that are partially implemented must be labelled experimental, preview, or unavailable rather than advertised as complete.

When several possible improvements compete, prioritize the most important complete user workflow and the highest-severity reliability/correctness defects over adding more visible features.

## 15. Privacy, voice consent, and content rights

Treat text, recordings, voice profiles, and generated audio as potentially sensitive user data.

- Collect and process only what the feature needs. Prefer in-browser processing when practical, and do not transmit user text, recordings, profiles, or generated audio to another service without explicit informed approval.
- Explain any storage, upload, retention, sharing, or external processing before it is introduced. Do not add telemetry that captures user content.
- Do not use a real person's voice recording or profile to create an identifiable voice imitation unless the required rights and that person's informed consent are documented. Do not imply endorsement or identity.
- Use only audio samples, datasets, lyrics, fonts, and model assets whose license and provenance permit the intended development and distribution. Record attribution and license obligations.
- Keep private or consent-restricted recordings out of commits, logs, screenshots, test fixtures, and issue reports. Prefer synthetic, public-domain, or appropriately licensed test material.
- Provide a clear deletion and cleanup path for user-provided data held in memory, browser storage, object URLs, or any future backend.

## 16. Test discovery and honest validation

Discover the actual test/build commands from the repository files, package manifests, test configuration, and workflow definitions before running them. Never assume that npm test, a framework, a browser automation tool, or a CI check exists.

When no suitable automated test harness exists:
- state that limitation plainly;
- do not describe source-level self-test functions as executed tests unless they were actually invoked;
- add focused regression coverage using the smallest suitable approach when the behavior is important and the project can support it;
- introduce a new test dependency or test framework only when justified, and explain the maintenance and deployment impact;
- record manual browser/device checks separately from automated test results.

A test report must identify the exact command or procedure, environment where relevant, result, and any untested path. A build, static analysis result, self-test, deployment, or successful page load must not be presented as proof of perceptual singing quality.

## 17. Reliability, audio quality, and release gates

For audio rendering and playback:
- prevent non-finite samples, uncontrolled gain, clipping, unintended DC offset, and abrupt start/stop artifacts;
- handle denied or unavailable audio permissions, suspended AudioContext, unsupported AudioWorklet, interrupted playback, and device changes gracefully;
- define behavior for empty input, long input, rapid repeated activation, overlapping sessions, cancellation, and page navigation;
- prevent stale asynchronous results from changing the state of a newer session;
- bound queues, buffers, analysis duration, and resource use, and release resources on every terminal path.

Before a public release, verify the complete user journey on the declared browser/device matrix; run the available functional and regression tests; review pronunciation and music-rule correctness; perform listening evaluation for every quality claim; check keyboard/screen-reader accessibility, responsive layout, privacy, security, resource cleanup, and performance; and update the README with actual capabilities and limitations. If a gate has not been met, label the release or feature experimental and state what remains unverified.

## 18. Runtime readiness and active application behavior

Treat the app as a running product with a real lifecycle, not a page that merely loads.

- Define explicit application states such as initializing, ready, busy, degraded, stopping, and failed where they apply. Each state must correspond to verified runtime conditions and have a defined transition and user-visible meaning.
- Readiness must verify the dependencies required for the advertised action: module registration, supported browser APIs, AudioContext availability/resume, provider registration, successful self-checks, and required configuration. A self-test result must be interpreted accurately and must not replace an end-to-end playback check.
- Distinguish application-shell availability from singing-engine readiness. The UI may remain usable in a degraded mode, but it must state which functions are unavailable and why.
- Prevent permanent loading states, silent failures, swallowed exceptions, and controls that appear active while the underlying operation cannot run. Provide retry or recovery when safe.
- On startup, recover gracefully from unsupported APIs, failed module imports, stale local state, permission restrictions, and interrupted previous sessions. Do not resume or replay prior user content without an intentional user action.
- Keep the core workflow responsive while processing. Bound work queues and cancel obsolete work when the user changes or replaces a request.
- Only claim offline/local operation when the deployed app and all required runtime assets are actually available without network access. Test offline behavior rather than inferring it from local synthesis.

## 19. Data, interface, and compatibility contracts

- Define and validate the shape, units, ranges, defaults, and error semantics of data passed between modules. Prefer explicit schemas or documented typed contracts over loosely structured, undocumented objects.
- Keep units explicit for time, frequency, pitch, gain, sample rate, duration, and buffer sizes. Convert at module boundaries and reject non-finite, out-of-range, or ambiguous values.
- Version public/internal contracts when a change can affect independent modules, persisted user data, generated assets, or external integrations. Update all callers, tests, and migration paths together.
- For persisted settings or profiles, validate untrusted stored data, define defaults and migration behavior, and ensure corrupted or old data cannot prevent the app from starting.
- Do not add persistence, accounts, cloud sync, or backend services merely to appear advanced. Add them only for a defined user need, with explicit data lifecycle, security, consent, and deletion behavior.
- Ensure error objects and result values are structured, actionable, and consistent. Do not communicate success or failure through message-string matching.

## 20. Deployment, release, and operational verification

- Identify the actual hosting/deployment model and verify that the deployed artifact corresponds to the intended source commit and configuration.
- Separate development, preview, and production configuration. Do not put credentials or private configuration in client-side code; browser-delivered values are public.
- Before release, run the available automated checks and a deployed smoke test that exercises the real user journey, not only an HTTP 200 response or successful static build.
- Verify asset paths, module loading, cache behavior, browser permissions, and audio playback on the deployed origin. Re-test cache-busting/version changes and ensure clients do not mix incompatible module versions.
- Use staged rollout, feature flags, or a reversible deployment when the infrastructure supports them and the risk justifies them. Document rollback steps for significant releases.
- After deployment, verify the deployed commit/version and essential user actions. If a critical workflow regresses, disable the affected feature or roll back rather than leaving a knowingly broken active release.
- Do not claim uptime, production monitoring, support coverage, or incident response unless those capabilities actually exist. For a static site, state the operational limits honestly.

## 21. Security, diagnostics, and operational privacy

- Apply a threat-aware review to user input, uploaded/local files, generated URLs, dynamic imports, third-party scripts, browser storage, and any future server/API boundary.
- Validate data at trust boundaries; enforce file type and size limits; handle malformed media safely; and avoid unsafe HTML, script construction, and untrusted URL execution.
- Review dependency provenance and known vulnerabilities before adding or updating dependencies. Minimize third-party runtime code and permissions.
- Where hosting supports them, configure and verify appropriate security headers and a restrictive Content Security Policy compatible with the actual app. Do not claim these controls are present until verified on the deployed origin.
- Diagnostics should capture the minimum information needed to diagnose a fault. Redact secrets and personal data; never log raw user text, recordings, voice profiles, generated audio, or access tokens by default.
- Any analytics, crash reporting, or remote diagnostics that can identify a user or transmit data require an explicit privacy review, user notice/consent where applicable, and an opt-out or disable path.
- Provide a useful local error identifier or troubleshooting detail without exposing stack traces, internal paths, secrets, or sensitive user data in the public UI.

## 22. Maintenance and continuous improvement

- Keep a prioritized list of known defects, user-impacting limitations, and technical risks. Prioritize by severity and real user impact, not by visual novelty.
- Turn reproducible user-reported failures into regression cases while removing or anonymizing any personal content.
- Remove obsolete code paths, dead feature flags, unused dependencies, stale comments, and deprecated contracts when they are no longer needed. Do not preserve duplicate implementations without a documented migration reason.
- Keep setup, test, release, and recovery instructions executable and current. Review them when tooling, deployment, or architecture changes.
- A delivered feature remains part of the product lifecycle: monitor the evidence available, fix regressions, and revise its support status when the platform or dependencies change.

## 23. Project-specific singing design invariants

The following principles are specific to Text-to-Singing and are mandatory design constraints for work in this repository.

### Foundational design principle

> पहले हम गायिका की आवाज़ बनाने का प्रयास नहीं करेंगे। हम पहले यह समझेंगे कि गायिका आवाज़ बनाती कैसे है। फिर उसी प्रक्रिया का गणितीय मॉडल बनाएँगे। यही अंतर साधारण Text-to-Audio और एक वास्तविक Singing Engine के बीच है।

The long-term design target is:

> प्रत्येक वर्ण का शुद्ध उच्चारण + प्रत्येक स्वर का उचित विस्तार + प्रत्येक संगीत नियम का पालन + एक गतिशील, प्रशिक्षित गायिका का स्वर-तंत्र = प्राकृतिक एवं अभिव्यक्तिपूर्ण डिजिटल गायन।

These are approved project goals, not claims that the current implementation has achieved them. They do not guarantee human indistinguishability or universal singing quality.

### Non-negotiable product rules

- Design the pipeline around language-specific text understanding, phonetic/syllable planning, vowel and consonant timing, prosody, music planning, vocal-source/tract modelling, audio rendering, and verified completion. Do not replace this research objective with a generic speech synthesizer or a pitch-shift-only effect.
- Keep linguistic rules, musical rules, acoustic/physiological models, DSP character processing, and UI/session orchestration as distinct responsibilities with documented interfaces.
- Treat Sanskrit and Hindi as separate phonological targets even when they share Devanagari. The provider currently declares Sanskrit and Hindi; this declaration is not proof that both have complete or expert-validated pronunciation.
- Treat Vedic recitation, bhajan, ordinary Hindi singing, khayal, and other styles as distinct performance domains. Do not apply one generic melody or prosody to all of them.
- A fixed/default melody is a temporary fallback or explicitly named style choice, never evidence of raga intelligence. Do not label output raga-accurate, taal-accurate, tradition-authentic, natural, or human-like without relevant implementation and evaluation evidence.
- Preserve the user's source text unless a documented language-specific transformation is explicitly required and visible/traceable. Never silently normalize, transliterate, rewrite, or discard text in a way that changes pronunciation or meaning.
- Distinguish a vocal acoustic approximation from a complete biological model of a singer. A DSP preset or an analyzed voice profile does not establish speaker identity, gender, consent, or permission to imitate a person.
- The current photo/video display is a visual companion feature; do not describe it as audio input, accompaniment, automatic lyric synchronization, or generated-video capability unless those functions are implemented and tested.
- Obtain explicit product-owner direction before expanding product scope into audio recording/upload, voice personalization, identifiable voice imitation, downloadable audio export, instrumental accompaniment, accounts, cloud storage/sync, remote APIs, paid services, or collection of analytics. These are not implied requirements merely because they may be useful in a future product.
- Within Sanskrit and Hindi only, each new Vedic recitation tradition or raga/style requires its own specification, corpus, exceptions, references, and acceptance review. No third language may be added.
- Prefer scientifically and traditionally grounded improvements that measurably improve a complete user workflow. Do not add complexity that cannot be tied to a user need, measurable quality improvement, or reliability requirement.

When these project-specific goals appear to conflict with a local implementation shortcut, preserve the product goals and document the limitation rather than weakening the target.

## 24. Implementation completion programme and evidence gates

This section turns the project's approved product goals into a sequenced implementation and verification programme. It is mandatory for feature planning, implementation, review, and release. It does not mean that the work is already implemented.

### 24.1 Definition of 100% completion

"100% complete" means 100% of the explicitly declared, versioned product scope is implemented, integrated, tested, and supported on its declared environments. It does not mean universal support for every language, raga, singer, browser, device, or future feature.

Before declaring a release complete:
- publish the supported languages, scripts, singing styles, audio formats, browsers, devices, and intended user workflows for that release;
- identify excluded and experimental capabilities;
- close every known blocker that prevents a declared core workflow;
- satisfy the acceptance criteria in this section and the relevant release gates in Section 17 and Section 20;
- retain reproducible test and evaluation evidence tied to the release commit;
- update README.md so its current-state table and limitations match the actual release.

A planned feature outside the declared release scope may remain unimplemented, but it must be clearly listed as out of scope or future work. Do not claim 100% completion while a core advertised workflow is broken, a release-critical defect remains open, or required evidence has not been collected.

### 24.2 Gate 0 — Canonical audio completion contract (blocking)

Resolve the existing engine/provider/orchestrator mismatch before expanding singing features.

Define one documented result schema and use it at every layer. At minimum:
- successful engine completion resolves with status "completed", completed true, and cancelled false;
- user cancellation resolves with status "cancelled", completed false, and cancelled true;
- processing failures reject with a structured error code and actionable message, or use one explicitly documented failure result convention consistently;
- provider line completion is reported only after the engine confirms successful audio completion;
- orchestrator session completion is reported only after every requested line has completed successfully;
- result fields such as sessionId, lineIndex, duration, and diagnostics are included only when they are defined and meaningful.

Apply the same contract to AudioWorklet and oscillator fallback paths. Ensure duplicate terminal events cannot resolve a run twice. Do not convert "ended" to success merely by adding a flag without proving the audio lifecycle reached its natural successful end. Keep cancellation and failure distinct.

Required evidence:
- positive tests for natural AudioWorklet completion and natural fallback completion;
- negative tests for worklet failure, node error, provider rejection, invalid result shape, and interrupted playback;
- cancellation during initialization and playback;
- repeated activation, duplicate completion, and stale-session tests;
- one-line and multi-line orchestrator tests;
- browser playback verification on every declared target browser/device.

Gate 0 remains BLOCKED until the mismatch is fixed and the above evidence is attached to the change/release.

### 24.3 Gate 1 — Separate language-specific pronunciation engines

Do not treat one Devanagari tokenizer as both a complete Sanskrit and Hindi pronunciation engine.

Establish a shared interface with separate language profiles/adapters. The shared interface may expose language identification/selection, script validation, tokenization, syllabification, phonetic events, duration hints, pause/prosody metadata, unsupported-input diagnostics, and source-text mapping. Sanskrit-specific and Hindi-specific rules must remain independently testable.

Sanskrit scope must define the supported classical pronunciation standard and explicitly state whether Vedic accent/recitation is included or excluded. Cover independent vowels, matras, consonant clusters, virama, aspiration, anusvara, chandrabindu, visarga, nukta where relevant, sandhi, syllabification, vowel length, and relevant pronunciation exceptions.

Hindi scope must define the supported standard/register and dialect limits. Cover schwa deletion and retention, conjuncts, nukta/loan sounds, nasalization, aspiration, word boundaries, borrowed vocabulary, context-sensitive pronunciation, and exceptions.

For each language:
- provide an authoritative rule/source register with scope and known exceptions;
- maintain a reviewed corpus of words, sentences, edge cases, and negative/unsupported cases;
- test exact source-text preservation and mapping from input graphemes to generated phonetic events;
- record expert review and unresolved cases;
- do not advertise a language/style until its corpus and end-to-end tests meet predeclared acceptance criteria.

No third language or language-specific script may be added. Within the locked Sanskrit/Hindi scope, each distinct Vedic notation/recitation system, raga, or singing tradition requires its own specification, corpus, tests, and support statement.

### 24.4 Gate 2 — Prosody and music-planning engine

Keep linguistic prosody and musical composition as related but distinct planning stages. The musical planner must consume a validated pronunciation/syllable representation, not re-parse raw text with duplicated language rules.

Define explicit, versioned inputs and outputs for:
- linguistic syllables, syllable weight/length, phrase boundaries, punctuation, and language-specific stress/intonation cues;
- composition/style selection and its supported constraints;
- tonic/reference pitch, swara mapping, permitted pitch movement, note duration, and phrase contour;
- raga grammar where supported, including aroha/avaroha, chalan, pakad, nyas, characteristic movements, prohibited/weak movements, and context-dependent exceptions;
- tala cycle, matra positions, laya/tempo, sam, subdivisions, and phrase-to-cycle alignment;
- chhanda/meter where applicable;
- ornamentation such as meend, gamak, murki, khatka, and other style-specific gestures only when their implementation and validation exist.

Do not conflate a default melody, a scale, a raga name, or a tala label with a validated raga/tala engine. The planner must either create a valid plan for the selected supported style or return a precise unsupported/ambiguous-style result; it must not silently generate misleading output.

Required evidence:
- unit tests for note/swara constraints, raga movement rules, tala cycles, phrase alignment, duration calculations, and unsupported cases;
- reference examples reviewed by qualified music practitioners;
- deterministic plan output for fixed inputs;
- integrated playback tests for each style declared supported;
- regression fixtures for exceptions and boundary conditions.

### 24.5 Gate 3 — Vocal synthesis and perceptual quality

Treat source excitation, vocal-tract filtering, articulation, breath/phonation, register, resonance, vibrato, and character processing as separately documented components. Record model assumptions, units, parameter ranges, sample-rate constraints, numerical stability limits, and known physiological approximations.

Do not describe a voice as natural, female, trained, expressive, or similar to a human singer solely because a preset or numerical self-test exists. Any voice description must be scoped to the tested output and must not imply a real person's identity.

For perceptual evaluation:
- prepare representative text/audio test items for every language and singing style in scope;
- include short and long phrases, difficult phonemes, transitions, pauses, and edge cases;
- compare against a defined baseline or reference where comparison is relevant;
- randomize and blind clip identities for listeners; match playback loudness and playback conditions;
- have qualified language/music listeners evaluate pronunciation and style, and representative listeners evaluate intelligibility, stability, naturalness, expression, and artifacts;
- define rating scales, inclusion criteria, sample size, acceptance thresholds, and analysis method before listening begins;
- retain anonymized scores, evaluator qualifications, protocol version, test corpus version, and unresolved disagreements;
- use consented/licensed audio only.

Do not invent universal pass scores. The product owner and relevant experts must set acceptance thresholds for the declared scope before evaluation. Failed criteria require remediation and a repeat evaluation.

### 24.6 Gate 4 — Browser and device verification

Maintain a versioned support matrix. A browser/device becomes supported only after actual end-to-end tests on that environment.

For each target environment, verify:
- initial load and module import;
- AudioContext creation, user-gesture activation, resume, interruption, and recovery;
- AudioWorklet path and non-Worklet fallback where applicable;
- actual audible output and natural completion, not only engine status;
- one-line and multi-line order and timing;
- cancellation, repeated activation, errors, navigation, and disposal;
- long text, CPU/memory use, audio continuity, clipping, and resource cleanup;
- keyboard/screen-reader operation, responsive layout, zoom, and fullscreen behavior.

Record browser/version, OS/device, sample rate, test case, result, and known limitations. Do not advertise untested browsers or devices as supported.

### 24.7 Gate 5 — Production reliability and release

Before production release:
- establish automated unit, contract, integration, and browser regression tests for critical workflows;
- ensure CI blocks merge/release when required checks fail;
- validate dependencies, licenses, file input boundaries, privacy, consent, and security configuration;
- verify accessibility and performance against documented targets;
- deploy to a preview/staging environment where available and run smoke tests against the deployed origin;
- verify deployed commit, module/asset paths, cache versioning, and audio playback;
- document release notes, supported scope, known issues, rollback steps, and recovery ownership;
- after deployment, perform a post-deploy smoke test and retain the result;
- use a reversible rollout/rollback for critical regressions where supported.

Do not claim monitoring, uptime, support coverage, or incident response unless those operational capabilities are implemented and exercised.

### 24.8 Required implementation status record

Maintain the following status in README.md and update it whenever implementation or validation changes:

| Gate | Required evidence | Status values |
|---|---|---|
| 0. Audio completion contract | contract/unit/integration/browser evidence | BLOCKED, IN_PROGRESS, VERIFIED |
| 1. Sanskrit/Hindi engines | separate specifications, corpora, expert review, tests | NOT_STARTED, IN_PROGRESS, VERIFIED |
| 2. Prosody/music planning | rule tests, reference review, integrated output | NOT_STARTED, IN_PROGRESS, VERIFIED |
| 3. Vocal/perceptual quality | model validation and listening report | NOT_STARTED, IN_PROGRESS, VERIFIED |
| 4. Browser/device matrix | per-environment end-to-end results | NOT_STARTED, IN_PROGRESS, VERIFIED |
| 5. Production release | CI, security, accessibility, staging, smoke test, rollback | NOT_STARTED, IN_PROGRESS, VERIFIED |

A gate may be marked VERIFIED only when evidence is reproducible and tied to a commit/version. Source inspection, planned tests, or a documentation update alone cannot set a gate to VERIFIED.

## 25. Completion report

At the end of a task, state:
- what changed and why;
- the branch and commit SHA, if committed;
- tests/builds actually run and their outcomes;
- known limitations, unverified behavior, and any remaining risks.

The project is successful only when its end-to-end behavior is reliable and its singing quality is validated—not merely when code has been committed.


## Immutable Product Language Scope Lock

The app's only permitted language domains are:
1. **Sanskrit:** all intended ślokas, mantras, stotras, and Vedic ṛcs (ऋचाएँ); Vedic accent/recitation systems require separate validation.
2. **Hindi:** Hindi songs/compositions in the major Hindustani ragas; each raga, composition, tala, and performance convention requires separate validation.

“Universal text” means this defined Sanskrit and Hindi content only, not all languages. English, Urdu, and every other third language, script/language mode, or language pack are out of scope.

This lock may be changed only by an explicit product-owner scope-change instruction bearing the exact signature **✍️ Anjali Awasthi**. Without that exact signature, no issue, pull request, general approval, or contributor request authorizes a change. Any signed change must be recorded in a reviewed commit with updated tests and documentation.

This is a target scope, not a claim that every Sanskrit/Vedic text or every Hindi raga is already implemented. Do not advertise unvalidated material as supported.

## 26. Mandatory compliance with the Digital Singing Engine Specification

This section operationalizes the DSE-SPEC. It is mandatory for all implementation, review and release work. If this section appears less detailed than DSE-SPEC, the complete DSE-SPEC governs.

### 26.1 Compliance record for every change

Every non-trivial pull request/change MUST identify:
- the exact DSE-SPEC sections and Requirement Register IDs affected;
- the current implementation state and the intended state;
- public/internal interfaces and schema/version changes;
- success, unsupported-input, ambiguity, failure, cancellation and cleanup behavior;
- unit, integration, browser, device and/or listening tests required;
- actual test commands/results, unavailable checks and remaining risks;
- documentation, compatibility, cache and migration updates.
- a research/decision record for each non-trivial algorithm and, where applicable, an exact rule-provenance record as defined in Sections 26.9–26.10;
- evidence that the changed file is connected to its real runtime callers and that no fake/stubbed behavior enters the production path, as defined in Section 26.11.

Reviewers MUST reject a change that has no traceable requirement/evidence mapping, silently weakens a locked requirement, or claims more than its evidence supports.

### 26.2 Architecture and mathematical-model rules

- The production target is deterministic, local, analytical/hybrid DSP. Pretrained neural singing/voice models, learned generative voice models, model downloads, hosted inference and third-party speech/singing APIs MUST NOT be introduced.
- “No learned model” does not mean “no mathematical model.” Analytical excitation, vocal-tract, articulation, prosody, music and signal-propagation models are required and permitted.
- Preserve the DSE-SPEC pipeline boundaries: Unicode/source mapping; separate Sanskrit/Hindi G2P; prosody/chandas; raga/tala/laya; expressive gestures; glottal source; dynamic tract/articulation; PCM renderer; audio runtime; validation.
- Every module MUST have a versioned input/output contract, units, bounds, diagnostics, failure behavior, ownership/lifecycle and tests. Avoid circular dependencies and duplicated domain rules.
- A fixed melody, pitch-shifted oscillator, static formant preset, generic noise burst, vibrato alone or non-silent output MUST NOT be represented as a complete singing engine or proof of natural feminine timbre.
- A deterministic synthetic feminine timbre is a generic designed voice, not a real woman, identity classifier or voice clone. Do not infer identity/gender from analyzer features.

### 26.3 Language and Unicode requirements

- Sanskrit and Hindi MUST use distinct pronunciation paths. Shared infrastructure is allowed only for genuinely shared mechanics; language-specific rules and tests remain separate.
- The only permitted language domains are Sanskrit and Hindi. No third language, script/language mode or language pack may be added. This scope is immutable unless the product owner gives an explicit scope-change instruction bearing the exact signature **✍️ Anjali Awasthi**, followed by a reviewed update to DSE-SPEC, this file, README.md, tests and implementation.
- Preserve original source text and trace UTF-16 offsets, code points, graphemes, orthographic aksharas, phonological syllables and generated events. These units MUST NOT be conflated.
- Normalize only a derived analysis view. Never silently transliterate, discard combining marks, or rewrite source text.
- Sanskrit work MUST follow DSE-SPEC Section 6: contextual sandhi with rule provenance; pada/Padapāṭha/Saṃhitā distinctions where applicable; quantity and chandas separated from performed duration; Vedic marks interpreted by Unicode identity and branch/recension profile. Never map all Vedic Extension code points to one generic pitch contour. Unknown Vedic profile MUST fail explicitly, not fall back to generic melody.
- Hindi work MUST follow DSE-SPEC Section 7: schwa deletion/retention based on phonology, morphology, lexical exceptions and phonotactics; deterministic rule precedence and provenance; explicit ambiguity/unsupported diagnostics. “Delete every final inherent vowel” and guessed dictionary entries are prohibited.
- Each claimed language profile requires a reviewed corpus, positive/negative/edge fixtures, source-span mapping checks, explicit dialect/tradition limits and appropriate expert review.

### 26.4 Prosody, raga, tala and expression

- Keep linguistic prosody separate from musical planning. A mantra, Vedic recitation, Sanskrit verse, Hindi bhajan and khayal composition are not interchangeable performance profiles.
- Raga MUST be represented by versioned grammar/profile data: tonic/tuning, swara/shruti, aroha/avaroha, chalan/pakad, vadi/samvadi/nyas, phrase transitions, weak/forbidden/context-limited movements, exceptions and permitted gestures. Scale membership or a raga label alone is insufficient.
- Use stateful phrase/constraint planning. If a valid transition cannot be planned, return a stable diagnostic such as RAGA_PLAN_UNSATISFIABLE; never choose an arbitrary note as a silent fallback.
- Tala/laya MUST define cycle, matra, vibhag, sam, tali/khali, subdivisions, tempo units and phrase alignment. Tala planning MUST NOT be described as tabla/percussion audio unless that subsystem is separately implemented and approved.
- Meend, gamak, andolan, murki/khatka/kan-swara and vibrato are distinct, style/profile-controlled gestures. Their curves MUST be bounded, continuous and tested for phase, slope, overshoot, timing and endpoints. Vibrato is not mandatory in every style.

### 26.5 Vocal source, tract, articulation and PCM

- Implement a documented analytical glottal-flow/excitation source (e.g. an explicitly justified LF-family or alternative), with parameter definitions, units, normalization, phase continuity, bounded ranges, spectral tilt, anti-aliasing and low/high-F0 stability tests. A pure sine oscillator is not an acceptable substitute.
- Model the vocal tract as a time-varying acoustic system with documented geometry, waveguide/filter topology, junction convention, losses, boundaries, nasal coupling, interpolation and stability. Formant values MUST NOT be treated as universal feminine constants.
- Articulation MUST distinguish stop closure/burst/aspiration/voicing, affricates, fricatives/sibilants, nasals, approximants/semivowels and Sanskrit-specific signs. A single generic noise pulse is not a consonant engine.
- Renderer MUST validate finite PCM, sample rate, channel count, peak/clipping, DC, continuity, buffer bounds and resource use. It MUST NOT silently drop phonemes, notes or planned durations.
- A voice codec only encodes/compresses an already generated signal. It MUST NOT be treated as the vocal source, synthesizer or a fix for robotic timbre.

### 26.6 Runtime, provider and mobile contracts

- Use the canonical versioned completion contract in DSE-SPEC Sections 4.5, 16 and 17 across engine, provider and orchestrator. Natural completion, cancellation and failure MUST remain distinct. Resolve once; stale sessions MUST NOT update newer sessions.
- Apply the same observable completion semantics to AudioWorklet and fallback paths. Module registration, self-test, AudioContext creation, provider readiness and non-silent PCM are separate facts; none alone proves a completed successful singing session.
- Release audio nodes, ports, buffers, timers, listeners and object URLs on success, failure, cancellation, interruption, replacement and disposal. Cleanup MUST be idempotent.
- Physical Android/browser/device testing is required before advertising that combination as supported. An emulator, desktop browser, successful deployment or source inspection is not physical-device evidence.
- Local DSP does not by itself establish offline support. Offline claims require cached/installable HTML, scripts, worklets and assets plus a cold-start offline test.
- Real-time callbacks MUST avoid blocking I/O, unbounded allocation and heavy parsing. Measure latency, CPU, memory, underruns and long-input behavior.

### 26.7 Evidence, listening and release gates

- Follow DSE-SPEC Section 18 and its implementation phases in Section 20. Unit tests, integration tests, real browser playback, physical-device checks, signal metrics and expert listening are distinct evidence classes.
- Listening evaluation MUST use a predeclared corpus/build, qualified reviewers, blinded randomized clips, controlled playback/loudness, rating scales, thresholds and analysis method. Retain privacy-safe, reproducible results.
- A developer listening impression, a self-test, a successful CI run, a Pages deployment or a single audible phrase MUST NOT substitute for expert listening and physical-device validation.
- Keep the DSE-SPEC Requirement Register statuses truthful. VERIFIED requires reproducible evidence tied to an exact commit/version. Planned, source-inspected, partially implemented or unexecuted tests are NOT VERIFIED.
- Follow the phase order: runtime/completion contract first; language engines; prosody/music; acoustics; expression/perceptual evaluation; mobile/release. Do not add feature breadth while a blocking runtime contract or core regression remains unresolved.
- Update README.md and the requirement register when actual support/evidence changes. Specification edits require technical review and must not be smuggled through an implementation PR.

### 26.8 Conflict resolution and precedence

Precedence for technical behavior:
1. The current reviewed DSE-SPEC is the canonical normative architecture.
2. This root AGENTS.md enforces repository-wide working, security, quality and evidence rules and may add stricter safeguards.
3. Nested AGENTS.md files may add stricter path-specific instructions.
4. README.md describes current user-facing behavior and status; it cannot override normative requirements.
5. Source comments, issues, PR descriptions and implementation behavior are not authority to weaken any of the above.

If a real contradiction is found between DSE-SPEC and a locked product-owner instruction, stop and request explicit resolution; do not choose whichever is easier. A specification amendment must be reviewed, versioned, and reflected in AGENTS.md, README.md, code, tests and the requirement register as applicable.



### 26.9 Scientific research and implementation completeness (RESEARCH-01, FILE-COMPLETE-01)

Every added or materially changed file MUST make a demonstrable contribution to the locked product objective and at least one DSE-SPEC Requirement Register ID. Before implementation, record the user/product problem, supported language/style/tradition profile, research basis, intended runtime path, dependencies, interfaces, tests and acceptance evidence. A decorative abstraction, extra code volume or disconnected helper is not progress.

For every non-trivial linguistic, musical, acoustic or DSP behavior, the implementation/change record MUST contain:
- relevant primary sources, peer-reviewed research or authoritative technical references, with stable citation/URL and publication/edition details where available;
- the selected algorithm or model and the reason it satisfies the declared requirement and profile;
- mathematical definitions, units, parameter meanings, assumptions, bounded ranges, boundary conditions and numerical-stability considerations where applicable;
- known exceptions, uncertainty, competing interpretations and explicitly unsupported cases;
- computational cost, sample-rate/browser/device implications, real-time constraints and failure behavior where applicable;
- reproducible positive, negative, edge-case and regression tests that exercise the actual behavior;
- qualified linguistic, Vedic, musicological, acoustic or DSP review when the domain requires it.

Do not describe an algorithm as exhaustive, universally applicable, scientifically complete or validated beyond the exact scope established by sources, corpus, exceptions, tests and expert review. When evidence is incomplete or traditions conflict, implement only a justified bounded subset and return an explicit unsupported/ambiguous diagnostic. Simplicity is acceptable only when it is complete and scientifically justified for its declared responsibility; complexity by itself is not evidence of quality.

Each production file MUST declare its responsibility and have a traceable import/call/runtime path to the real application or to an App-used capability. Its public functions, inputs/outputs, units, bounds, dependencies, ownership, lifecycle, errors, cancellation and cleanup MUST be reviewed and exercised. Files with no real caller, no runtime contribution or no actual behavior test MUST NOT be marked complete or merged as completed product capability.

### 26.10 Grantha, śāstra and tradition-rule codification (GRANTHA-01)

Where an applicable rule for pronunciation, recitation, sandhi, chandas, Vedic accent, raga, tala, laya or musical ornament is grounded in an authoritative grantha or established teaching/performance tradition, implementation MUST research the applicable source and encode the rule in executable code or versioned machine-readable profile data. A source title in README, an explanatory comment, an unconnected data file or a UI description is not implementation.

Every encoded textual/traditional rule MUST have a traceable provenance record containing, as applicable:
- work/grantha title and author, compiler or tradition attribution; uncertain authorship MUST be labelled unknown/attributed rather than guessed;
- exact chapter/adhyaya, section, sutra, verse/śloka, page or another stable locator;
- edition, editor, publisher, publication year, translation/commentary and source URL or catalogue identifier;
- applicable language and the precise śākhā/recension, gharana, sampradāya, region, period or performance context;
- the source rule and the project's scoped interpretation;
- known variants, exceptions, disputes and the reason for selecting a profile-specific interpretation;
- rights/licence and access restrictions for any corpus, notation, text or recording used;
- reviewer/review-record identity, relevant qualification and approval date/version.

Each rule MUST have a stable Rule ID and version, domain/profile ID, preconditions, effect on pronunciation/music/gesture, exceptions, source links and associated fixtures. Tests MUST cover valid application, non-applicable contexts, known exceptions, conflicting/ambiguous sources and source-to-output traceability. Positive tests alone are insufficient. Do not merge conflicting śākhās, gharanas, recensions or historical traditions into an invented universal rule. When profile identity or source applicability is unclear, preserve the text and return an explicit unsupported/ambiguous result.

For Sanskrit/Vedic work, distinguish grammar, śikṣā/phonetics, prātiśākhya, chandas and branch-specific recitation sources. For Hindustani music, distinguish theoretical treatises, raga/tala descriptions, gharana-specific practice and current performance evidence. Apply a source only within its justified context.

### 26.11 Zero-fake production code and complete-file gate (CODE-INTEGRITY-01)

**Production requirement: 0% fake, simulated or pretend implementation.** Every file merged to the production branch MUST fully implement its declared responsibility or explicitly fail closed with a stable `UNSUPPORTED`/capability diagnostic. An incomplete feature MUST NOT be exposed as active, ready, successful or complete.

Production paths MUST NOT contain or invoke:
- placeholder/stub functions returning plausible defaults or success without doing the required work;
- required TODO/FIXME behavior left unimplemented, empty/no-op functions, dummy/sample output represented as generated user output, or hard-coded pitch/phoneme/audio outputs represented as dynamic synthesis;
- fake readiness, fake completion, fake diagnostics, swallowed errors, empty catch blocks or silent fallbacks that conceal unsupported behavior;
- self-tests that always return true, tests that only assert a helper returns true or exists, or assertions disconnected from the real runtime contract;
- dead/unreachable modules presented as active features, disconnected modules, controls not connected to the actual provider/renderer, or test mocks wired into the production bundle.

Mocks, stubs, synthetic fixtures, sample data and simulated responses MAY exist only in isolated test code or explicitly labelled development fixtures. They MUST be clearly named, scoped, documented and prevented from entering the production bundle. A deterministic synthetic signal for a DSP unit test MUST NOT be presented as the app's generated singing result or as perceptual evidence.

A production file is eligible for merge only after reviewers verify that:
1. every declared public function/path is implemented or explicitly gated as unsupported;
2. imports, exports, callers and lifecycle ownership are real and exercised;
3. input validation, parameter bounds, failure handling, cancellation and cleanup are implemented;
4. no prohibited fake/placeholder pattern is present in production execution paths;
5. tests exercise real behavior and integration rather than self-reported readiness;
6. the file's supported scope, limitations and evidence are recorded and required reviews pass.

The zero-fake rule does NOT require every future feature to be built immediately. It requires incomplete capabilities to remain honestly unsupported rather than being represented by pretend success. A file that merely passes syntax checks, loads, returns non-silent audio or passes its own self-test is not thereby complete.
