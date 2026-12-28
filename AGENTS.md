# AGENTS.md — Text-to-Singing Engineering Rules

These instructions apply to the whole repository. Before working on a target path, read the root AGENTS.md and every AGENTS.md whose directory scope contains that path. A deeper instruction file supplements these repository-wide rules. If two applicable files conflict, the deeper file governs only the local implementation detail; it must not weaken the project mission, privacy/security, correctness, or evidence requirements in this file. If a conflict remains ambiguous, follow the safer and stricter rule and record the conflict.

## 1. Mission: build a successful app

The primary objective of this project is to build a successful, dependable, useful, and genuinely high-quality Text-to-Singing application.

Success is not defined by code existing, a page loading, or a sound being emitted. The app must reliably turn supported text into understandable, musically coherent, expressive singing; communicate its capabilities honestly; work for its intended users and devices; and be maintainable and testable.

Make decisions in this order:
1. Correctness and a dependable end-to-end user experience.
2. Pronunciation, musical correctness, and perceptual singing quality.
3. Accessibility, usability, privacy, and security.
4. Performance, compatibility, maintainability, and clear documentation.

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
- Do not add documentation, generated artifacts, dependencies, services, analytics, or external APIs unless requested or clearly necessary and approved.
- Do not reformat or rewrite unrelated parts of a file.
- Preserve existing user work and project behavior unless the change explicitly intends to alter them.
- Keep generated files, temporary assets, credentials, private data, and local machine state out of commits.
- Never add secrets, API keys, access tokens, private recordings, or identifying user data to the repository.
- Explain any deliberate breaking change and update affected documentation.

## 4. Architecture and design boundaries

Keep the singing pipeline understandable and modular. Maintain clear responsibilities between:
- text normalization and language-specific phonetic analysis;
- syllable, prosody, duration, and pause planning;
- musical interpretation and melody/rhythm planning;
- vocal-source and vocal-tract/acoustic modelling;
- voice characterization and signal processing;
- audio rendering, provider contracts, orchestration, and UI state.

Do not make one module silently carry rules belonging to another layer. Avoid duplicated phonetic or musical rules across unrelated modules.

Prefer the project's local/browser-based processing approach where it meets quality and privacy requirements. Do not introduce a remote voice service, model download, telemetry, or transmission of user text/audio without explicit approval and a clear explanation of privacy, reliability, cost, and fallback implications.

Preserve safe DOM practices. Treat user text and file metadata as untrusted input. Do not use eval or inject untrusted content through innerHTML. Validate file types, sizes, and lifecycle handling for local media and audio resources. Revoke object URLs and release Web Audio nodes, contexts, and event listeners when no longer needed.

## 5. Linguistic and phonetic correctness

- Do not assume that one tokenizer or pronunciation rule set is correct for every language written in Devanagari.
- Keep Sanskrit and Hindi behavior distinguishable where their phonology differs. Add support for other languages only with language-specific rules and tests.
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

## 9. Testing and evidence requirements

Tests are part of implementation, not optional cleanup.

For each change:
1. For code or behavior changes, add or update focused automated tests. For documentation-only changes, verify factual consistency, internal links, formatting, and the accuracy of described commands instead of adding irrelevant code tests.
2. Run relevant module/unit tests.
3. Run integration and browser tests when the change affects UI, audio, providers, or orchestration.
4. Test both the normal path and relevant failure/fallback paths.
5. Run available lint, type, build, and CI checks when configured.
6. Review the final diff for unintended changes.

For audio-related changes, include deterministic signal/contract checks and browser playback checks where available. Perceptual claims require listening evaluation with defined criteria and representative listeners; numerical self-tests alone are insufficient.

Never write a test that returns a hard-coded success value or merely asserts that a function exists while claiming to verify real behavior. Tests must exercise the actual behavior or graph/connection being claimed.

Report exactly which commands ran, which passed or failed, and which could not be run. Do not say "all tests pass" when only a build, a self-test, or a deployment succeeded. A successful static-site deployment does not prove that singing works.

## 10. Browser, accessibility, and user experience

- Maintain an explicit supported-browser/device list and test against it; do not advertise a platform merely because the page appears to load.
- Test on the supported browsers and devices that the project claims to support.
- Account for browser autoplay restrictions and AudioContext activation/resume requirements.
- Give clear readiness, progress, completion, and actionable error states. Do not label the app ready merely because a JavaScript module loaded.
- Keep controls keyboard-accessible and provide meaningful labels and focus behavior.
- Avoid blocking the UI during synthesis; handle long text and large local media without unbounded memory growth.
- Ensure the user can understand what is being generated, which language/style is selected, and what the app could not process.

## 11. Dependencies, performance, and compatibility

- Prefer existing platform APIs and existing dependencies over adding packages.
- Add a dependency only when it materially improves the app; explain its purpose, license, size, security/update posture, and offline implications.
- Verify the license and provenance of third-party code, fonts, audio samples, datasets, and model assets before adding or distributing them.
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

## 15. Product requirements and acceptance criteria

Every user-visible feature or material behavior change must start from a clear user problem and an intended outcome. Before implementation, identify:
- the intended user and use case;
- supported input, language, singing style, and expected output;
- explicit non-goals and unsupported cases;
- observable acceptance criteria, including error and recovery behavior;
- the evidence needed to decide whether the feature is successful.

Do not invent product requirements from implementation convenience. Keep acceptance criteria testable. For performance-sensitive work, establish a baseline and a measurable target for latency, CPU use, memory, audio continuity, and long-text behavior; do not choose arbitrary thresholds without measurement or a stated product requirement.

Do not mark a feature complete merely because its code path exists. Verify the user journey from input through planning, synthesis, playback, completion, and error handling.

## 16. Privacy, voice consent, and content rights

Treat text, recordings, voice profiles, and generated audio as potentially sensitive user data.

- Collect and process only what the feature needs. Prefer in-browser processing when practical, and do not transmit user text, recordings, profiles, or generated audio to another service without explicit informed approval.
- Explain any storage, upload, retention, sharing, or external processing before it is introduced. Do not add telemetry that captures user content.
- Do not use a real person's voice recording or profile to create an identifiable voice imitation unless the required rights and that person's informed consent are documented. Do not imply endorsement or identity.
- Use only audio samples, datasets, lyrics, fonts, and model assets whose license and provenance permit the intended development and distribution. Record attribution and license obligations.
- Keep private or consent-restricted recordings out of commits, logs, screenshots, test fixtures, and issue reports. Prefer synthetic, public-domain, or appropriately licensed test material.
- Provide a clear deletion and cleanup path for user-provided data held in memory, browser storage, object URLs, or any future backend.

## 17. Test discovery and honest validation

Discover the actual test/build commands from the repository files, package manifests, test configuration, and workflow definitions before running them. Never assume that npm test, a framework, a browser automation tool, or a CI check exists.

When no suitable automated test harness exists:
- state that limitation plainly;
- do not describe source-level self-test functions as executed tests unless they were actually invoked;
- add focused regression coverage using the smallest suitable approach when the behavior is important and the project can support it;
- introduce a new test dependency or test framework only when justified, and explain the maintenance and deployment impact;
- record manual browser/device checks separately from automated test results.

A test report must identify the exact command or procedure, environment where relevant, result, and any untested path. A build, static analysis result, self-test, deployment, or successful page load must not be presented as proof of perceptual singing quality.

## 18. Reliability, audio quality, and release gates

For audio rendering and playback:
- prevent non-finite samples, uncontrolled gain, clipping, unintended DC offset, and abrupt start/stop artifacts;
- handle denied or unavailable audio permissions, suspended AudioContext, unsupported AudioWorklet, interrupted playback, and device changes gracefully;
- define behavior for empty input, long input, rapid repeated activation, overlapping sessions, cancellation, and page navigation;
- prevent stale asynchronous results from changing the state of a newer session;
- bound queues, buffers, analysis duration, and resource use, and release resources on every terminal path.

Before a public release, verify the complete user journey on the declared browser/device matrix; run the available functional and regression tests; review pronunciation and music-rule correctness; perform listening evaluation for every quality claim; check keyboard/screen-reader accessibility, responsive layout, privacy, security, resource cleanup, and performance; and update the README with actual capabilities and limitations. If a gate has not been met, label the release or feature experimental and state what remains unverified.


## 14. Completion report

At the end of a task, state:
- what changed and why;
- the branch and commit SHA, if committed;
- tests/builds actually run and their outcomes;
- known limitations, unverified behavior, and any remaining risks.

The project is successful only when its end-to-end behavior is reliable and its singing quality is validated—not merely when code has been committed.
