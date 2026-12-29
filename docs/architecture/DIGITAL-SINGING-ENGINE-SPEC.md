# Digital Singing Engine Specification
**ID:** TTS-DSE-SPEC-001 · **Version:** 1.1.0 · **Prepared:** 29 December 2026  
**Status:** Normative architecture target, not an implementation claim.  
**Baseline:** main `fca38b7a1f65c895c2fe2c238b68759081bbe8f1`.

## 0. Purpose and baseline
This is the normative architecture, interface, algorithm, test and release-gate specification for Text-to-Singing. MUST/MUST NOT/SHOULD/SHOULD NOT/MAY are normative. Every code change identifies requirements, I/O, units, failure behavior, tests and evidence. A file, UI control, module registration, self-test, non-silent buffer or deployment is not proof of complete singing. No specification guarantees bug-free code; review, automated tests, real browser/device execution and listening evaluation remain necessary.

At baseline the repo has Web Audio local DSP, initial separate Sanskrit/Hindi pronunciation modules, local provider/orchestrator, a 20-section vocal-tract approximation, voice-character DSP, audio-feature analyzer, Node tests and Playwright tests. Main still has a fixed/default eight-step melody; language, music and acoustic models are partial. Natural feminine singing is not expert-validated. PR #6 was an unmerged Draft; branch-only code is not main functionality.

## 1. Locked product scope
Only two domains:
1. **Sanskrit:** ślokas, mantras, stotras and Vedic ṛcs. Classical pronunciation, verse singing and each Vedic branch/recension are separate profiles.
2. **Hindi:** Hindi songs/compositions in major Hindustani ragas, with separate pronunciation, lyric prosody, raga, tala and style rules.

“Universal text” means Sanskrit/Hindi only—not all languages, scripts, dialects or traditions. English, Urdu and all third languages/scripts/packs are out of scope. Change requires explicit product-owner instruction bearing exact signature **✍️ Anjali Awasthi**, followed by reviewed tests and updates to AGENTS.md, README.md and this specification.

### 1.1 No pretrained/learned singing model
Production MUST NOT use pretrained neural singing/voice models, learned generative voice models, downloaded models, hosted inference, third-party speech/singing APIs or cloud voice providers. No identifiable-person voice cloning. Text/audio remain local by default.

**Terminology:** no pretrained/learned AI voice model does not mean no mathematical model. Deterministic synthesis requires analytical models of excitation, resonance, articulation and sound propagation. These are required and allowed; they are not neural networks or trained voice generators. The target is deterministic, physics-informed **hybrid DSP**: analytical source + time-varying filters + articulation/noise + music planning + signal processing, not neural synthesis.

This constraint creates a real quality risk: hand-designed DSP may remain synthetic. Naturalness is measured, not guaranteed. If expert listening shows this approach cannot meet predeclared thresholds, report that honestly; do not weaken criteria.

### 1.2 Scientific research and implementation-completeness standard

Every file that is added or changed MUST make a demonstrable contribution to the declared product objective and to one or more requirement IDs in this specification. A file MUST NOT be added merely to increase code size, create the appearance of progress, or provide a decorative/unused abstraction. Before implementation, record the product need, research basis, intended runtime path, dependencies, interfaces, tests and acceptance evidence.

For each non-trivial linguistic, musical, acoustic or DSP behavior, the implementation record MUST contain:
- the exact problem and supported scope/profile;
- the relevant primary sources, peer-reviewed research or authoritative technical references;
- the selected algorithm/model and why it fits the requirement;
- mathematical definitions, units, assumptions, parameter ranges and boundary conditions where applicable;
- known exceptions, uncertainty, alternative interpretations and unsupported cases;
- numerical stability, computational cost, sample-rate/device implications and failure behavior;
- reproducible positive, negative, edge-case and regression tests;
- expert review where the domain requires linguistic, Vedic or musicological authority.

Production algorithms MUST NOT substitute oversimplified generic heuristics for the domain behavior required by the declared profile. For example, a small hand-written exception list is not a complete Hindi schwa engine; a scale array is not raga grammar; a fixed duration multiplier is not chandas; a static formant table alone is not a dynamic vocal-tract model; and a pitch-shift preset is not a female singing source.

“Scientifically complete” is always relative to an explicitly declared, tested release scope. Do not claim that a rule set is exhaustive, universally applicable or fully researched if its corpus, sources, exceptions and expert review do not establish that claim. Where the evidence is incomplete or traditions differ, encode the supported subset precisely and reject/flag unsupported or ambiguous input.

Implementation rigor is mandatory, but unnecessary complexity is not a quality goal. A concise algorithm is acceptable only when it is scientifically justified, complete for its declared responsibility, robust at its boundaries and backed by the required evidence. Do not replace correctness with either simplistic code or complexity for its own sake.

### 1.3 Scripture-, śāstra- and tradition-based rules must be researched and codified

Where relevant singing, pronunciation, recitation, metre, raga, tala, laya or ornament rules are prescribed or explained in authoritative texts or established teaching traditions, the project MUST research the applicable source and encode the applicable rule in executable code/profile data. Merely mentioning a grantha in documentation, adding an unconnected comment, or displaying a rule in the UI does not count as implementation.

Every encoded textual/traditional rule MUST have a provenance record containing, as applicable:
- work/grantha title and author/compiler/tradition attribution (including “unknown/attributed” where authorship is uncertain);
- exact chapter/adhyaya, section, sutra, verse/sloka, page or other stable locator;
- edition, editor, publisher, publication year, translation/commentary and source URL/catalogue identifier;
- language, recension/śākhā, gharana, sampradaya or performance context to which the rule applies;
- a concise statement of the source rule and the project's interpretation;
- known variants, exceptions, disputes and reasons for choosing a profile-specific interpretation;
- rights/licence or access restrictions for any corpus, notation or recording used;
- reviewer identity/qualification (or review record) and the date/version of approval.

Rule data SHOULD be machine-readable and versioned. Each rule should have a stable rule ID, domain, tradition/profile ID, preconditions, effect on pronunciation/music/gesture, exceptions, source references and test fixtures. Tests MUST include valid applications, non-applicable contexts, known exceptions, conflicting/ambiguous cases and source-to-output traceability.

Do not merge contradictory schools, śākhās, gharanas, recensions or historical periods into an invented universal rule. If sources conflict, applicability is uncertain, or the required tradition is not identified, preserve the input and return an explicit ambiguity/unsupported diagnostic rather than fabricate consensus.

For Sanskrit/Vedic work, distinguish grammatical, phonetic/śikṣā, prātiśākhya, chandas and branch-specific recitation evidence. For Hindustani music, distinguish theoretical treatises, raga/tala descriptions, gharana-specific practice and present-day performance evidence. A text may describe a historical or particular tradition; it must not be applied outside its scope without documented justification and qualified review.

Only rules relevant to the locked Sanskrit/Hindi product scope may be encoded. Source titles alone do not establish authority. The source register in Section 23 and the rule-specific provenance records are both required.

### 1.4 Zero-fake-code and complete-file requirement

**Production requirement: 0% fake, simulated or pretend implementation.** Every file merged into the production branch MUST fully implement its declared responsibility or explicitly report that the relevant capability is unsupported. A production file MUST NOT be presented as complete when it contains placeholders, unimplemented stubs, dummy outputs, hard-coded pretend results, disconnected modules, or behavior that only imitates the required feature.

Prohibited in production execution paths:
- placeholder/stub functions that return plausible defaults or success without performing the specified work;
- TODO/FIXME markers for required behavior, empty/no-op implementations, dummy/sample output presented as generated user output, hard-coded audio/pitch/phoneme results presented as dynamic synthesis;
- fake readiness, fake completion, fake diagnostics, always-true self-tests, tests that only assert a helper returning true, or assertions disconnected from the actual runtime contract;
- swallowed errors, empty catch blocks, silent fallbacks or fabricated successful results for unsupported input;
- dead/unreachable modules claimed as active features, controls not connected to the actual provider/renderer, or mocked behavior wired into the production bundle.

If a capability is not yet implemented, its production interface MUST fail closed with a stable `UNSUPPORTED`/capability diagnostic, and the UI MUST NOT advertise it as active. A clearly reported unsupported result is valid; fake successful behavior is not.

Test doubles, mocks, synthetic fixtures and sample data MAY exist only in isolated test code or explicitly labelled development fixtures. They MUST be unmistakably named, scoped, documented and prevented from entering the production runtime/bundle. They do not replace integration tests against the real implementation. A deterministic synthetic test signal is allowed for signal-processing tests, but it MUST NOT be represented as a real user singing result or expert-quality voice sample.

A file is eligible for production merge only when:
1. all declared public functions and code paths are implemented or explicitly gated as unsupported;
2. imports, exports, callers and lifecycle ownership are connected and exercised;
3. input validation, bounds, failure paths, cancellation and cleanup are implemented;
4. no prohibited placeholder/fake-success pattern exists in production paths;
5. tests exercise actual behavior, not only test scaffolding or self-reported readiness;
6. the file's declared scope and remaining limitations are recorded and the required reviews pass.

The zero-fake-code rule does not mean every future capability must be implemented immediately. It means incomplete capabilities MUST remain visibly unsupported and MUST NOT be smuggled into production as if they worked.

### 1.5 Invalid shortcuts
Pitch-shifting a generic oscillator, one fixed melody, arbitrary eight-note repetition, vibrato/EQ without control planning, static formant boosts, generic noise bursts for all consonants, raga scale membership without phrase grammar, or playback success alone MUST NOT be called complete singing intelligence. Accounts, cloud sync, analytics, remote voice, audio upload, voice cloning, public sharing and accompaniment are out of scope absent separate authorization/specification.

## 2. System invariants
Preserve source text/reversible mapping; separate Sanskrit/Hindi phonology; distinguish Vedic, Sanskrit verse, Hindi bhajan and raga-based singing; distinguish raga from scale; use continuous bounded pitch/articulation; separate source/tract/articulation/rendering; never confuse readiness with naturalness; reject unsupported input with diagnostics; clean resources on every terminal path; tie claims to version/corpus/device/evaluation.

## 3. Target architecture and boundaries
```text
Text -> validation/profile -> Unicode/source spans
 -> Sanskrit G2P OR Hindi G2P -> phonemes/akshara/syllables
 -> prosody/chandas/duration -> raga/tala/laya planner
 -> expressive gestures -> voice control plan
 -> glottal source + dynamic vocal tract + consonant DSP
 -> PCM validation -> browser/mobile audio runtime
 -> provider/orchestrator completion -> acoustic/device/listening validation
```
| Layer | Responsibility | Must not do |
|---|---|---|
| UI/input | text, selection, visible state | phonology/music/DSP |
| Unicode | graphemes/source mapping | pronunciation |
| Sanskrit G2P | Sanskrit phonemes/sandhi/Vedic | Hindi schwa |
| Hindi G2P | Hindi phonemes/schwa/morphology | Sanskrit sandhi |
| Prosody | syllable weight/duration | source generation |
| Music | swara/raga/tala/laya | raw-text parsing |
| Gesture | pitch/energy/ornaments | invent rules |
| Vocal source | excitation/breath/noise | lexical rules |
| Vocal tract | resonance/nasal coupling | note choice |
| Renderer | sample DSP/PCM | UI state |
| Runtime | playback/cancel/complete | changing language/music |
| Validation | evidence | test-specific production behavior |

Reuse existing modules where appropriate. Candidate separation: Unicode/source mapping; Sanskrit pronunciation/sandhi/validated Vedic profiles; Hindi pronunciation/schwa; prosody/chandas; Hindustani raga/tala; singing gestures; glottal source; dynamic vocal tract; consonant articulation; PCM renderer; audio runtime. Every new module requires defined I/O, failure behavior, resource owner and tests. No circular imports.

## 4. Shared contracts
All contracts are versioned, runtime-validated and use explicit units.

### 4.1 Source spans
JavaScript offsets are UTF-16, start inclusive/end exclusive. Retain original text, optional code-point indices and grapheme/akshara IDs. Normalize only a derived view. Code point, grapheme, orthographic akshara, phonological syllable and note are distinct.

### 4.2 Language analysis
```json
{"schemaVersion":1,"language":"sa","profileId":"classical-sanskrit-v1","sourceText":"नमः शिवाय","analysisText":"नमः शिवाय","words":[],"phonemes":[],"syllables":[],"boundaries":[],"diagnostics":[],"status":"supported"}
```
Language exactly sa/hi; profile versioned; phonemes have stable symbols/features/spans; syllables onset/nucleus/coda/quantity/weight; boundaries word/pada/phrase/line; diagnostics stable code/severity/span/recovery; status supported/partially-supported/unsupported. Partial cannot silently render as full. Heuristic confidence is not calibrated probability.

### 4.3 Prosody/music plan
Syllables carry IDs, spans, phoneme IDs, vowel nucleus, quantity/weight provenance, boundaries, diagnostics and duration constraints.
```json
{"schemaVersion":1,"language":"hi","traditionProfileId":"hindustani-yaman-teentaal-v1","tonicHz":261.6256,"tuningProfileId":"profile-id","raga":{"id":"yaman","version":1},"tala":{"id":"teentaal","version":1},"tempo":{"unit":"matras-per-minute","value":60},"phrases":[],"events":[],"diagnostics":[],"status":"supported"}
```
Events identify syllable/phoneme, swara/register, tonic-relative cents, Hz, seconds/matra position, continuous pitch curve, dynamics, permitted gestures, tala cycle/matra/vibhag/sam/tali/khali and raga-rule provenance. Tonic/tuning explicit; equal temperament is not assumed universally.

### 4.4 Vocal plan and PCM
Vocal plan defines bounded source, continuous F0/phase, gestures, phoneme timing, tract trajectories, articulation, breath/energy, gain ceiling and alignment. Tests deterministic for fixed input/profile/seed/version. PCM defines sample rate Hz, channels, format, frames, duration seconds, peak/RMS, clipping/non-finite/DC diagnostics and renderer version. Samples finite/bounded; silence only when planned.

### 4.5 Completion contract
```json
{"schemaVersion":1,"status":"completed","completed":true,"cancelled":false,"sessionId":"id","lineIndex":0,"durationSeconds":3.2,"diagnostics":[]}
```
completed=true/cancelled=false only after natural completion; cancelled=false/true for cancellation; failed=false/false for failure. Errors use stable codes, never message parsing. Resolve once. ended/loaded/registered/ready/nonSilent are not success.

## 5. Unicode/input safety
Preserve source; normalize derived view only; no silent transliteration; unsupported characters yield spans/diagnostics; handle danda/double danda, combining marks, joiners/non-joiners. Bound text and pathological combining sequences. Follow Unicode grapheme boundaries; Devanagari vowel signs/virama/nukta/accents are not independent letters. Punctuation alone does not define musical phrase duration.

## 6. Sanskrit pronunciation and Vedic subsystem
Profiles: classical-sanskrit, sanskrit-verse, and branch/recension-specific vedic-recitation. Do not infer Vedic branch; require selection/verified metadata.

Coverage: independent/dependent vowels, quantity, consonant place/manner/voicing/aspiration, clusters/virama, anusvara/chandrabindu, visarga, vocalic r/l where relevant, avagraha, pada boundaries and profile variants. Phoneme symbols need documented IPA-derived/project mapping.

Sandhi is contextual, never global replacement. Distinguish external, internal, inflectional, optional/tradition-specific, Padapāṭha and Saṃhitā where relevant. Retain written form and pronunciation segmentation; record rule/lexical/morphological evidence. Ambiguity returns diagnostic. List implemented rules/exceptions; never claim all sandhi without expert-reviewed corpus.

Keep phonological syllabification, laghu/guru, metre and performed duration separate. Chandas profiles define nucleus/coda, cluster effects, pāda structure, variation, caesura and source mapping. A fixed long-vowel multiplier is not chandas.

Vedic parser must not classify all U+1CD0..U+1CFF as one pitch accent. Distinguish U+0951 UDATTA, U+0952 ANUDATTA, Samaveda tone signs including VEDIC TONE PRENKHA and nihshvasa/breathing sign, branch-specific Yajurvedic/Rigvedic/Atharvavedic signs, visarga diacritics, ardhavisarga/jihvamuliya/upadhmaniya and special anusvara/recitation signs. Unicode identity alone does not define chant contour. Unsupported profile returns VEDIC_PROFILE_UNSUPPORTED; no generic melody fallback.

Corpus: implemented vowels/matras, quantity, aspiration/voicing, clusters, anusvara/chandrabindu/visarga/avagraha/danda, sandhi with provenance, metre mapping, supported Vedic marks, malformed/unsupported cases and expert-reviewed ślokas/mantras/stotras/Vedic passages.

For every applicable Sanskrit/Vedic pronunciation, recitation or metre rule, add the source provenance and profile limitations required by Section 1.3. A rule from a Śikṣā, Prātiśākhya, Vyākaraṇa, Chandas or branch-specific teaching text MUST be tied to its exact passage and tradition; do not infer a universal rule from a single text or recension.

## 7. Hindi G2P and schwa
Declare standard/register/dialect limits; do not imply all dialects/loanwords/proper names. Schwa is not “delete every final a”; it depends on phonology, syllable structure, morphology, lexical identity and exceptions [3][4][5].

Coverage: independent/dependent vowels, inherent schwa, deletion/retention, conjuncts/clusters, aspiration, nasalization, anusvara/chandrabindu, nukta/loan phonemes, word/morpheme boundaries, compounds, inflections, auxiliaries, exceptions and source mapping.

Use deterministic staged rules + reviewed lexicon/morphology (e.g. finite-state transducer): candidate generation; lexical exceptions; morphological segmentation; phonotactic constraints; rule precedence/provenance; ambiguity; corpus evaluation. Retain source span, candidate schwa, rule and deletion/retention reason. A small exception list is prototype, not full Hindi G2P. No guessed entries. Sustaining a vowel must not reinsert deleted schwa. Metre conflict returns review/alternate decision. Corpus includes schwa contrasts, initial/medial/final, compounds/morpheme blockers, aspiration, conjuncts, nukta, loans, nasalization, proper names, unknowns and expert-reviewed lyrics. Report lexical/span/timing accuracy separately.

## 8. Prosody
Prosody converts language analysis to syllable/phrase timing; music fits a selected tradition. Validate Sanskrit metre; do not assume every śloka is Anuṣṭubh or mantra is metrical song. Vedic pāṭha is not Hindustani song. Hindi lyrics require composition-aware stress/phrase/melisma. Do not truncate stop closure, aspiration or vowel nucleus.

## 9. Hindustani raga grammar
A raga is more than a scale. Profile defines tonic-relative swara/tuning/shruti, aroha/avaroha, chalan/pakad, vadi/samvadi/nyas, weak/omitted/forbidden/context-limited notes, approach/departure, phrase boundaries, permitted ornaments, source/version/reviewer/exceptions. Allied ragas may share notes yet differ in characteristic phrase grammar [6][7]. Every encoded raga/tala/ornament rule drawn from a grantha or teaching lineage MUST carry the Section 1.3 provenance, profile boundary, exceptions and regression fixtures; theoretical sources and living performance practice must not be conflated.

Use stateful phrase/constraint planning, not random scale-note selection. State may include direction/register, previous/candidate swara, motif position, nyas eligibility, style and ornament constraints. Invalid transition is rejected; no continuation returns RAGA_PLAN_UNSATISFIABLE, never arbitrary note.

Tonic explicit. Pitch conversion: f = tonicHz * 2^(centsFromSa / 1200). This is coordinate conversion, not equal-temperament claim. Start with a small expert-reviewed set. Each advertised raga requires positive/negative phrase tests, composition examples, musician playback review, exceptions and support statement. Never claim all major ragas based on subset.

## 10. Tala/laya
Profile defines cycle length, vibhag, sam, tali/khali, subdivisions/layakari, theka only if percussion exists, accents, pickup/ending, source and expert review. Canonical tempo: matras/minute.
```text
secondsPerMatra = 60 / matrasPerMinute
timeAtMatra(m) = cycleStartSeconds + m * secondsPerMatra
```
Support pickups, phrase-to-sam resolution, syllables spanning matras, style-appropriate accents, cycle-aware tempo and prosody conflict detection. Tala planning does not imply tabla audio; percussion is separate and requires approval/licensing/tests.

## 11. Expressive gestures
Separate meend, gamak, andolan, murki/khatka/kan-swara, vibrato, breath, release and dynamics from phoneme identity/source. Only profile-permitted gestures. Maintain phase: phase[n+1] = wrap(phase[n] + 2*pi*f0[n]/sampleRate). Optional vibrato: f0(t) = baseF0(t) * 2^(vibratoCents(t) * sin(2*pi*vibratoRateHz*t) / 1200). Vibrato is not universal. Meend uses bounded continuous curves; gamak/andolan are distinct gestures, not generic sine vibrato. Test continuity/slope/overshoot/endpoints/duration and expert playback.

## 12. Deterministic digital female vocal source
Goal is generic synthetic feminine timbre, not a person. Analytical source approximates excitation, not complete tissue/airflow/neural physiology. Implement documented parameterized analytic glottal-flow source (e.g. Liljencrants–Fant family or justified alternative). Define period/F0, opening/open/closing/return phases, open quotient, asymmetry/return quotient, amplitude proxy, spectral tilt, differentiated-flow excitation, bounds, low/high-F0 stability and anti-aliasing. Document formula/normalization/units/conversion; no hand-waved “female waveform.” Differentiated glottal flow is more controllable than pure sine but does not guarantee naturalness [10].

Interface:
```text
renderGlottalBlock(controlPoints, sampleRate, frameCount, phaseState)
 -> { samples, nextPhaseState, diagnostics }
```
Harmonics derive from source/tilt. Avoid independent oscillators breaking phase. Aspiration is optional/style-controlled; jitter/shimmer bounded; fixed seed in tests; breath follows phrase structure. Voice profile may define F0 register, tilt, open quotient, tract, breath and dynamics. It is not gender/identity classifier and cannot derive from unconsented recording.

## 13. Dynamic vocal tract/articulation
Concept:
```text
voice[n] = vocalTractFilter_n(glottalExcitation[n])
         + voicedArticulation[n] + unvoicedArticulation[n] + permittedBreath[n]
```
Define filter topology/state/boundaries/losses/scaling. One-dimensional time-domain waveguide is a mobile-oriented baseline. Common lossless junction: r[i] = (A[i] - A[i+1]) / (A[i] + A[i+1]). Document wave-direction convention. Equal areas -> zero reflection; positive finite areas -> |r|<1 in lossless case. Twenty sections is a starting point, not quality proof; evaluate formants/bandwidth/loss/stability/CPU [11].

Each time-varying profile defines area values/units, nasal coupling, lip/radiation boundary, transition and stability. Interpolate smoothly; no per-syllable formant jumps. Formants are not universal “female” constants; vowel/tract/pitch/style interact. Indiscriminate formant tuning can change vowel identity [12]. Nasalization requires coupling/anti-formants, not one fixed-frequency boost.

Consonants: stops (closure/burst/aspiration/voicing); affricates (closure/frication); fricatives/sibilants (place-shaped noise); nasals (voiced coupling); approximants/semivowels (continuous transition); aspiration/breath (bounded turbulence); visarga/special Sanskrit signs (profile-specific). One noise pulse is not a consonant engine.

## 14. Renderer, PCM and codec
Stages: validate plan; derive F0; phase-continuous source; dynamic tract; articulation/noise; radiation/bounded character shaping; gain stage/limit; PCM validation. Prevent NaN/Infinity, DC, clipping, unstable filters, abrupt gain/phase jumps, buffer overrun/underrun and unbounded CPU/memory. Filter coefficients from documented stable formulas. Use actual sample rate or validated conversion; mono acceptable initially.

**Voice Codec:** codec encodes/compresses an already existing digital signal for transport/storage and decodes it. It is not vocal source or synthesizer. Singing engine generates PCM directly. Encoding is optional export/transport; codec cannot convert robotic synthesis into natural singing.

## 15. Browser/mobile runtime
Web Audio: require user gesture where policy applies; safely create/resume AudioContext; verify worklet import/registration; schedule without blocking UI; no heavy work/unbounded allocation in audio callback; handle interruption/visibility/cancel/disposal; bound buffers/messages; keep cache versions consistent. Provider registration/self-test proves module readiness only, not naturalness, end-to-end playback, mobile compatibility or offline availability.

Declare Android OS/browser/device matrix and physically test every supported combination. Emulator does not prove speaker output/routing/artifacts/thermal behavior. Measure CPU/memory/latency/underruns. Native adapter may use Oboe/AAudio/AudioTrack behind PCM contract if benchmark justifies [13][14]. Local DSP does not make site offline: HTML/scripts/worklets/assets need offline cache/install and cold-start offline test.

## 16. App/provider lifecycle
States: initializing, shell-ready, engine-loading, engine-ready, degraded, planning, rendering, playing, paused, cancelling, completed, failed, disposed. Each state has verifiable condition/transitions. Session owns nodes/filters/worklet ports/automation/buffers/callbacks/abort/timers. Cleanup idempotent on completion, cancellation, error, rejection, interruption, teardown and replacement.

Multi-line: preserve line/source span; analyze/plan/render; await actual completion; update UI; continue only if same session active. Session succeeds only when every supported requested line completes. Cancellation prevents later lines; stale completion cannot update newer session.

## 17. API and stable errors
```text
analyzeSanskrit(text, profile) -> LanguageAnalysis
analyzeHindi(text, profile) -> LanguageAnalysis
analyzeProsody(LanguageAnalysis, styleProfile) -> ProsodyPlan
planMusic(ProsodyPlan, MusicProfile, TalaProfile) -> MusicPlan
planGestures(MusicPlan, VocalProfile) -> VocalControlPlan
renderPcm(VocalControlPlan, RenderConfig) -> PcmRenderResult
playPcm(PcmRenderResult, AudioRuntimeConfig) -> CompletionResult
```
Validate schema/language/profile/finite values/units/ranges/source mapping/event order/timing/ownership/error/cancel. Contract changes update callers/tests/cache/docs. Stable errors: invalid text, unsupported language/profile/orthography, sandhi ambiguity, Vedic profile unsupported, schwa ambiguity, metre mismatch, unsupported raga/tala, unsatisfiable plan, invalid synthesis parameter, AudioContext unavailable/suspended, worklet unavailable, PCM failure, provider contract violation, cancellation, timeout and disposal. Public messages actionable; diagnostics exclude private content.

## 18. Testing and acceptance
**Unit:** Unicode/graphemes/spans; Sanskrit phonology/sandhi/Vedic/chandas; Hindi G2P/schwa/morphology; raga grammar; tala cycles; gesture curves; glottal periodicity/harmonics; waveguide/formants; consonants; PCM finite/peak/DC/clipping.

**Integration:** schemas/errors; engine-provider-orchestrator; cancel during init/playback; single/multi-line; worklet/fallback parity; disposal; repeated activation; stale session.

**Browser:** real AudioContext/PCM, voiced intervals, pitch/timing, completion/cancel/errors, every claimed language/music profile, no stale loading.

**Physical device:** Android OS/browser, speaker/headphones, interruptions, background/foreground, long text, thermal/memory, audible output/artifacts; offline cold start if claimed.

**Signal metrics:** peak/true peak, RMS/loudness method, DC, clipping/non-finite count, gaps, F0/voicing, HNR method, spectral/formant trajectory, onset/offset/syllable timing, underruns and time-to-first-audio. Thresholds predeclared from baseline/listening/device/expert evidence.

**Music metrics:** forbidden swara/grammar, pakad alignment, tonic pitch/intonation, tala cycle/matra, sam resolution and ornament continuity. Scale membership alone is not raga validation.

**Listening protocol:** preregister corpus/build, device/output/loudness, listener qualifications, blinded randomized order, scales/anchors, thresholds/statistical method, rights/retention. Evaluate pronunciation, intelligibility, raga/tala, vowel/consonant continuity, feminine timbre, phrasing/expression, buzz/clicks/robotic repetition/fatigue. Use qualified Sanskrit/Vedic/Hindi/music/acoustic reviewers. Developer opinion/non-silent test is not expert validation. Failed criteria require correction/retest.

No natural/human-like/professional/validated female-singing claim until corpora/acoustic tests pass, physical Android output is reviewed, experts approve and blinded listening meets predeclared threshold. CI/deploy/one audible sound is not a substitute.

## 19. Performance/privacy/security/rights
No blocking network/disk/heavy parsing/unbounded allocations in audio callback. Precompute control blocks; bound queues/text; measure CPU/memory/latency/dropped frames/underruns. If real-time DSP too expensive, consider offline rendering and declare latency/memory trade-off. Never drop phonemes/notes silently.

Text/audio local; no analytics transmission, identity inference or identifiable imitation. Reference audio needs rights/consent and is not committed or used for cloning. Corpus/notation/recording licenses recorded. Logs exclude raw text/audio. Future storage/export/upload needs separate approval and deletion/retention plan. Safe DOM only; no eval/untrusted HTML. Validate media type/size/object URLs. Accessibility and correct UI language metadata are release requirements; UI language differs from text language.

## 20. Implementation order
**Phase 0 Runtime:** canonical completion contract, truthful readiness, cleanup/cancel, single/multi-line and browser/deploy smoke tests. Exit: no P0/P1 contract blocker and browser paths pass.

**Phase 1 Language:** Unicode, Sanskrit G2P/sandhi/pada/chandas, Hindi G2P/morphology/schwa, reviewed corpora. Exit: corpus/rule/unsupported tests and expert review.

**Phase 2 Music:** syllable timing, raga profiles, tala/laya, pitch/gesture. Exit: deterministic tests, expert review, integrated audio for each claimed profile.

**Phase 3 Acoustics:** glottal source, dynamic tract, consonants, breath/source/filter, stability. Exit: signal/perceptual baseline.

**Phase 4 Expression:** meend/gamak/andolan/vibrato, dynamics, blinded listening. Exit: predeclared thresholds pass.

**Phase 5 Mobile/release:** Android matrix, speaker listening, performance/memory/interruption/thermal/offline, accessibility/privacy/security/deploy/rollback. Exit: reproducible evidence tied to release commit.

## 21. Repository mapping
| Path | Target evolution |
|---|---|
| index.html | truthful readiness, scoped language metadata, validated choices |
| text-to-singing-engine.js | versioned completion/stale-session/cancel contract |
| local-female-singing-provider.js | strict validation and truthful capabilities |
| vocal-singing-engine.js | remove implicit fixed melody; delegate modules |
| sanskrit-pronunciation-engine.js | profiles/rule provenance/sandhi/Vedic gating |
| hindi-pronunciation-engine.js | morphology/lexicon schwa |
| female-vocal-tract-engine.js | area trajectories/waveguide/nasal/radiation tests |
| female-voice-character-engine.js | pitch shift is not feminine voice source |
| female-voice-profile-analyzer.js | feature analyzer only, no identity claim |

No interface is complete until callers/tests are updated.

## 22. Requirement register
Initial capability status is NOT_VERIFIED unless separate reproducible evidence exists.

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| SCOPE-01 | Sanskrit/Hindi only | UI/API/provider assertions | LOCKED |
| SCOPE-02 | no pretrained/neural/cloud voice | source/dependency/runtime audit | REQUIRED |
| RESEARCH-01 | researched, scope-complete algorithms | source/decision record, math/bounds, expert review | NOT_VERIFIED |
| GRANTHA-01 | applicable grantha/tradition rules codified | exact passage provenance + rule code + positive/negative fixtures | NOT_VERIFIED |
| CODE-INTEGRITY-01 | zero fake production code | static audit + runtime/integration tests; mocks isolated | REQUIRED |
| FILE-COMPLETE-01 | every production file implements its declared responsibility | API/call-graph/tests/failure/cleanup review | NOT_VERIFIED |
| TEXT-01 | source/span preservation | Unicode corpus | NOT_VERIFIED |
| LANG-SA-01 | Sanskrit phoneme/akshara | reviewed corpus | NOT_VERIFIED |
| LANG-SA-02 | sandhi/pada | rule trace/fixtures | NOT_VERIFIED |
| LANG-SA-03 | Vedic profile | marks + branch expert | NOT_VERIFIED |
| LANG-HI-01 | Hindi G2P | reviewed corpus | NOT_VERIFIED |
| LANG-HI-02 | schwa | morphology/exception evaluation | NOT_VERIFIED |
| PROSODY-01 | syllable/metre | alignment corpus | NOT_VERIFIED |
| MUSIC-RAGA-01 | raga grammar | positive/negative transitions | NOT_VERIFIED |
| MUSIC-TALA-01 | tala/laya | cycle/matra/sam/vibhag | NOT_VERIFIED |
| GESTURE-01 | ornament trajectories | continuity/expert review | NOT_VERIFIED |
| VOICE-SOURCE-01 | glottal source | waveform/F0/spectrum/listening | NOT_VERIFIED |
| VOICE-TRACT-01 | dynamic tract | waveguide/formant tests | NOT_VERIFIED |
| ARTIC-01 | consonants | phoneme fixtures | NOT_VERIFIED |
| PCM-01 | safe PCM | finite/peak/DC/clipping | NOT_VERIFIED |
| RUNTIME-01 | completion | engine/provider/orchestrator | NOT_VERIFIED |
| RUNTIME-02 | worklet/fallback | browser parity/failure | NOT_VERIFIED |
| MOBILE-01 | Android | physical device evidence | NOT_VERIFIED |
| QUALITY-01 | feminine timbre | preregistered listening | NOT_VERIFIED |
| QUALITY-02 | pronunciation/raga | expert sign-off | NOT_VERIFIED |
| RELEASE-01 | production | security/accessibility/performance/deploy/rollback | NOT_VERIFIED |

Statuses: NOT_STARTED, IN_PROGRESS, BLOCKED, NOT_VERIFIED, VERIFIED, LOCKED. VERIFIED requires all applicable reproducible evidence tied to commit/version.

## 23. Scientific source register
These sources inform design; they do not validate this app. Code must record exact rule/profile scope and exceptions.

1. Unicode Consortium, Devanagari/Vedic Extensions: https://unicode.org/versions/Unicode18.0.0/core-spec/chapter-12/
2. Unicode Vedic Extensions chart: https://unicode.org/Public/18.0.0/charts/nameslist/1cd0/
3. Arora, Gessler, Schneider (2020), Hindi/Punjabi orthographic schwa G2P, ACL: https://aclanthology.org/2020.acl-main.696/
4. Narasimhan, Sproat, Kiraz (2004), Schwa-deletion in Hindi TTS: https://doi.org/10.1023/B:IJST.0000037075.71599.62
5. Pandey (1990), Hindi Schwa deletion, Lingua: https://doi.org/10.1016/0024-3841(90)90067-U
6. Ganguli and Rao (2018), allied raga pairs, TISMIR: https://doi.org/10.5334/tismir.11
7. ISMIR tutorial, Hindustani music/raga similarity: https://mtg.github.io/IAM-tutorial-ismir22/indian_art_music/hindustani-music.html
8. CompMusic, Tāl in Hindustani Music: https://compmusic.upf.edu/examples-taal-hindustani
9. Hindustani tempo/rhythm corpus study: https://doi.org/10.3389/fdigh.2017.00020
10. Liljencrants-Fant and linear-filter glottal flow models: https://pubmed.ncbi.nlm.nih.gov/34470270/
11. Time-domain simulation of sound propagation in soft-walled airways: https://pmc.ncbi.nlm.nih.gov/articles/PMC4257962/
12. Formant frequency tuning in singing, Journal of Voice: https://doi.org/10.1016/S0892-1997(05)80150-X
13. Android audio latency guidance: https://source.android.com/docs/core/audio/latency/app
14. Android AudioTrack: https://developer.android.com/reference/android/media/AudioTrack
15. Macdonell (1910), Vedic Grammar/accent: https://pure.mpg.de/rest/items/item_406956_5/component/file_406955/content

## 24. Completion statement
Target is a deterministic local model-free-in-the-learned/neural-sense singing system with explicit analytical acoustic models. Scope is Sanskrit/Hindi only. This blueprint does not prove Sanskrit sandhi, all Vedic recitation, complete Hindi G2P, all major ragas, tala, ornaments, natural feminine timbre, Android playback or expert validation are implemented. No release may claim natural, raga-authentic, Vedic-authentic or complete singing until relevant requirements are VERIFIED with reproducible evidence tied to release commit.
