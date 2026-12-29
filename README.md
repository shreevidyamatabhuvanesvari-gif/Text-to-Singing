# Text-to-Singing

> **मुख्य उद्देश्य: एक अत्यंत उन्नत, वास्तविक रूप से कार्यशील, सक्रिय, विश्वसनीय और उपयोगकर्ता-केंद्रित डिजिटल गायन ऐप बनाना।**

Text-to-Singing का उद्देश्य लिखित पाठ को समझकर उसे सही उच्चारण, उचित स्वर-विस्तार, संगीत-संगति और अभिव्यक्ति के साथ डिजिटल गायन में बदलना है। यह केवल text-to-audio converter या ध्वनि उत्पन्न करने वाला demo नहीं होना चाहिए। यह एक संपूर्ण application होना चाहिए जिसमें उपयोगकर्ता पाठ दे, सिस्टम उसकी भाषा और संरचना समझे, गायन की योजना बनाए, वास्तविक audio उत्पन्न करे, playback पूरा करे और सफलता या त्रुटि की सही जानकारी दे।

**वर्तमान स्थिति (29 दिसंबर 2026; main HEAD fca38b7a1f65c895c2fe2c238b68759081bbe8f1):** परियोजना prototype/R&D अवस्था में है। Main में local browser DSP, शुरुआती Sanskrit/Hindi pronunciation modules, local provider/orchestrator, vocal-tract approximation तथा Node/Playwright Chromium tests हैं। Versioned audio-completion contract main में है और main CI run #60 सफल हुआ। यह Android physical-speaker playback, natural female-style singing, पूर्ण भाषा-समर्थन या expert listening quality का प्रमाण नहीं है।

---

## विषय-सूची

1. परियोजना का उद्देश्य और मूलभूत सिद्धांत
2. पूर्ण ऐप का उत्पाद-दृष्टिकोण
3. सफलता और स्वीकृति के मानदंड
4. वर्तमान ऐप की स्थिति
5. मौजूदा तकनीकी संरचना
6. वर्तमान engine और research foundations
7. भाषा और उच्चारण की आवश्यकताएँ
8. संगीत और गायन की आवश्यकताएँ
9. पूर्ण user workflow और runtime व्यवहार
10. ज्ञात P1 समस्या और तकनीकी blockers
11. स्थानीय रूप से ऐप चलाना
12. वर्तमान परीक्षण व्यवस्था और गुणवत्ता सत्यापन
13. सुरक्षा, privacy, consent और content rights
14. Performance, accessibility और compatibility
15. Deployment, release और संचालन
16. विकास का चरणबद्ध roadmap
17. योगदान और code-change प्रक्रिया
18. Repository status, limitations और license
19. उपयोगी links

## 1. परियोजना का उद्देश्य और मूलभूत सिद्धांत

### 1.1 मूलभूत डिज़ाइन सिद्धांत

> पहले हम गायिका की आवाज़ बनाने का प्रयास नहीं करेंगे। हम पहले यह समझेंगे कि गायिका आवाज़ बनाती कैसे है। फिर उसी प्रक्रिया का गणितीय मॉडल बनाएँगे। यही अंतर साधारण Text-to-Audio और एक वास्तविक Singing Engine के बीच है।

### 1.2 दीर्घकालीन लक्ष्य-सूत्र

> प्रत्येक वर्ण का शुद्ध उच्चारण + प्रत्येक स्वर का उचित विस्तार + प्रत्येक संगीत नियम का पालन + एक गतिशील, प्रशिक्षित गायिका का स्वर-तंत्र = प्राकृतिक एवं अभिव्यक्तिपूर्ण डिजिटल गायन।

यह परियोजना का स्वीकृत **डिज़ाइन लक्ष्य** है, मौजूदा implementation की उपलब्धि का दावा नहीं। इस लक्ष्य के लिए भाषाविज्ञान, ध्वनिविज्ञान, भारतीय संगीतशास्त्र, स्वर-शरीर-विज्ञान, digital signal processing, software engineering और वास्तविक श्रवण-मूल्यांकन को एक साथ विकसित करना होगा।

### 1.3 “अत्यंत उन्नत” का सही अर्थ

इस परियोजना में अत्यंत उन्नत होने का अर्थ अधिक code, अधिक dependencies, जटिल architecture या आकर्षक UI नहीं है। इसका अर्थ है:

- भाषा और उच्चारण की गहरी, नियम-आधारित समझ।
- संगीत और गायन-परंपरा के नियमों का सही उपयोग।
- स्वर उत्पन्न होने की प्रक्रिया का वैज्ञानिक, नियंत्रित और परीक्षण-योग्य मॉडल।
- वास्तविक और स्थिर audio playback।
- स्पष्ट application state, readiness और error recovery।
- सुलभ, responsive और उपयोगकर्ता-केंद्रित अनुभव।
- मापी हुई performance, privacy, security और निरंतर maintenance।

एक छोटा workflow जो शुरू से अंत तक सही काम करे, अनेक अधूरी सुविधाओं वाले बड़े demo से अधिक मूल्यवान है।

### 1.4 विकास की प्राथमिकता

1. वास्तविक उपयोगकर्ता के लिए end-to-end functionality।
2. भाषाई और संगीतात्मक शुद्धता।
3. प्राकृतिक, स्थिर और अभिव्यक्तिपूर्ण गायन की गुणवत्ता।
4. runtime reliability, recovery और accessibility।
5. privacy, security और content rights।
6. मापी हुई performance, compatibility और maintenance।

## 2. पूर्ण ऐप का उत्पाद-दृष्टिकोण

पूर्ण उत्पाद का लक्ष्य एक ऐसा गायन कार्यक्षेत्र है जिसमें उपयोगकर्ता को केवल text box और play button न मिले, बल्कि पाठ से अंतिम सुनाई देने वाले गायन तक का विश्वसनीय अनुभव मिले।

### 2.1 लक्ष्य उपयोगकर्ता-प्रवाह

1. **ऐप शुरू हो:** application shell, आवश्यक modules और configuration की जाँच हो।
2. **Readiness जाँची जाए:** आवश्यक audio APIs, provider registration और playback readiness सत्यापित हों।
3. **भाषा चुनी जाए:** केवल वही भाषाएँ दिखाई जाएँ जो वास्तव में समर्थित और परीक्षणित हों।
4. **पाठ दिया जाए:** उपयोगकर्ता text लिखे या paste करे; मूल पाठ सुरक्षित रहे।
5. **भाषाई विश्लेषण हो:** वर्ण, स्वर, मात्रा, व्यंजन-समूह, syllables, विराम और prosody पहचाने जाएँ।
6. **संगीत योजना बने:** लागू गायन-शैली के अनुसार स्वर, pitch movement, अवधि, लय और phrase planning हो।
7. **Vocal synthesis हो:** स्रोत-ध्वनि, articulation, vocal-tract और voice-character processing लागू हों।
8. **Playback हो:** audio बिना अनपेक्षित रुकावट, clipping या resource leak के सुने जाने योग्य हो।
9. **प्रगति दिखे:** वर्तमान पंक्ति, session state और actionable status प्रदर्शित हों।
10. **समापन या recovery हो:** completion, cancellation और error में स्पष्ट अंतर हो; उपयोगकर्ता सुरक्षित रूप से पुनः प्रयास कर सके।

यह लक्ष्य-आधारित workflow है। इसके सभी चरण वर्तमान code में पूर्ण रूप से implemented नहीं हैं।

### 2.2 अपेक्षित उत्पाद-क्षमताएँ और उनकी वर्तमान स्थिति

| क्षमता | पूर्ण ऐप में अपेक्षा | वर्तमान स्थिति |
|---|---|---|
| Text input | समर्थित script/language के text का सुरक्षित input | Sanskrit/Hindi text editor मौजूद |
| Language handling | प्रत्येक भाषा की पृथक pronunciation rules | Sanskrit-केंद्रित tokenizer; Hindi rules अधूरे |
| Syllable/prosody | syllable, duration, stress और pause planning | सीमित आधार; पूर्ण prosody engine नहीं |
| Musical planning | swara, raga, taal, laya और style-aware planning | fixed आठ-step default melody; पूर्ण raga/taal engine नहीं |
| Vocal synthesis | नियंत्रित और अभिव्यक्तिपूर्ण singing source | स्थानीय DSP/source-filter foundation |
| Voice character | स्पष्ट, नियंत्रित और validated voice characteristics | तीन DSP presets; मानव-समानता प्रमाणित नहीं |
| Voice profile | consent-based local profile workflow | analyzer API मौजूद; UI workflow नहीं |
| Playback | reliable start, completion, cancellation और recovery | integration completion mismatch मौजूद |
| Visual media | optional photo/video display और current-line presentation | photo/video preview और fullscreen UI मौजूद |
| Audio upload | consent-based recording/import where justified | मौजूदा UI में उपलब्ध नहीं |
| Audio export | generated file export, format और download lifecycle | मौजूदा code में उपलब्ध होने की पुष्टि नहीं |
| Accompaniment | यदि product scope में तय हो तो ताल/वाद्य layers | वर्तमान engine voice-only है |
| Diagnostics | उपयोगकर्ता और developer के लिए सुरक्षित runtime diagnostics | सीमित readiness/module status जानकारी |
| Release operation | browser matrix, deployed smoke tests और rollback | औपचारिक release gates अभी स्थापित नहीं |

Audio export, accounts, cloud sync, remote voice services या accompaniment जैसी सुविधाएँ केवल “advanced” दिखने के लिए नहीं जोड़ी जाएँगी। प्रत्येक के लिए स्पष्ट user need, privacy impact, architecture और acceptance criteria तय करना आवश्यक है।

## 3. सफलता और स्वीकृति के मानदंड

कोई सुविधा तभी पूर्ण मानी जाएगी जब उसका घोषित उपयोगकर्ता-प्रवाह वास्तविक वातावरण में काम करे।

### 3.1 Core end-to-end acceptance

- समर्थित input खाली, malformed या अनुपयुक्त होने पर सही validation message मिले।
- चुनी हुई भाषा session के दौरान स्थिर रहे।
- मूल text अनचाहे Unicode normalization या rewriting से न बदले।
- प्रत्येक समर्थित पंक्ति का processing और audio completion क्रमबद्ध हो।
- सफल audio completion के बाद ही ऐप success state दिखाए।
- cancellation को success या failure के रूप में गलत न दिखाया जाए।
- engine/provider failure पर session साफ़ रूप से समाप्त हो और उपयोगकर्ता पुनः प्रयास कर सके।
- पुराने session का asynchronous result नए session की स्थिति को न बदले।
- सभी audio nodes, event listeners, timers और object URLs उचित lifecycle पर release हों।

### 3.2 Singing quality acceptance

- उच्चारण भाषाई रूप से समझने योग्य और संदर्भानुकूल हो।
- दीर्घ/ह्रस्व स्वर और व्यंजन-ध्वनियाँ उचित हों।
- स्वर-स्थिरता और pitch movement नियंत्रित हों।
- phrase timing और विराम भाषा/रचना के अनुकूल हों।
- घोषित राग/ताल/style का पालन विशेषज्ञों द्वारा जाँचा गया हो।
- naturalness का दावा structured listening evaluation से समर्थित हो।

### 3.3 Non-functional acceptance

- startup और first-audible-output latency मापी जाए।
- CPU, memory और long-text behavior पर सीमा तय हो।
- UI keyboard, screen reader, touch और responsive layouts में उपयोगी हो।
- browser compatibility घोषित matrix के आधार पर जाँची जाए।
- user content बिना अनुमति remote service पर न जाए।
- deployment के बाद भी वास्तविक workflow smoke-tested हो।

किसी module का load होना, page का खुलना, self-test pass होना, build/deployment सफल होना या एक sound निकलना पूरे ऐप की सफलता का प्रमाण नहीं है।

## 4. वर्तमान ऐप की स्थिति

Implementation विवरण main HEAD fca38b7a1f65c895c2fe2c238b68759081bbe8f1 और 29 दिसंबर 2026 तक उपलब्ध source/CI metadata पर आधारित है। पुराने source snapshots को वर्तमान runtime स्थिति न मानें।

### 4.1 मौजूदा UI

मौजूदा index.html में:

- Sanskrit और Hindi भाषा चयन।
- देवनागरी text editor।
- मूल पंक्तियों का line-break आधार पर preview और orchestration।
- स्थानीय फोटो/वीडियो चयन।
- 9:16 media display।
- Fullscreen/immersive display।
- गायन के समय current line दिखाने का क्षेत्र।
- status तथा error messages।
- session से बाहर आने/cancel करने के लिए Escape और display interaction।

वीडियो preview muted है। चुनी हुई फोटो या वीडियो गायन का audio source नहीं है। यह media preview सुविधा है, audio-upload या accompaniment feature नहीं।

### 4.2 मौजूदा technical base

| क्षेत्र | वर्तमान आधार | सीमा |
|---|---|---|
| Runtime | Browser JavaScript और Web Audio API | browser permission/API support पर निर्भर |
| Provider | Local singing provider | completion mismatch के कारण line failure हो सकता है |
| Orchestration | Sanskrit/Hindi provider contract और line sequencing | provider result में explicit completed true अपेक्षित |
| Text tokenizer | Devanagari/Sanskrit-केंद्रित | Hindi phonology अलग से पूर्ण नहीं |
| Vowel profiles | 12 स्वर-प्रोफ़ाइल और formant parameters | निश्चित acoustic approximation |
| Vocal tract | 20-section waveguide model | जैविक vocal tract का पूर्ण मॉडल नहीं |
| Voice character | तीन DSP presets | pitch/formant/spectral processing; human-quality प्रमाण नहीं |
| Voice profile analysis | स्थानीय audio data से pitch/resonance features | analyzer API मौजूद; UI में recording/upload workflow नहीं |
| Melody | fixed आठ-step default pattern | स्वतंत्र raga/taal planning नहीं |
| Accompaniment | voice-only engine status | tabla/tanpura/instrument layers नहीं |

### 4.3 मौजूदा implementation और लक्ष्य में अंतर

- वर्तमान code में कुछ phonetic processing है; complete language understanding नहीं।
- वर्तमान code में melody है; complete musicological system नहीं।
- वर्तमान code में vocal-tract approximation है; पूर्ण गायिका physiology नहीं।
- वर्तमान code में DSP presets हैं; validated individual singer model नहीं।
- वर्तमान UI में media preview है; audio editing/recording system नहीं।
- वर्तमान provider registration है; reliable successful completion अभी contract defect से बाधित है।

इस अंतर को README और release claims में स्पष्ट रखना अनिवार्य है।

## 5. मौजूदा तकनीकी संरचना

### 5.1 Repository map

~~~
Text-to-Singing/
├── AGENTS.md
├── README.md
├── index.html
└── assets/
    └── js/
        └── engines/
            ├── female-vocal-tract-engine.js
            ├── female-voice-character-engine.js
            ├── female-voice-profile-analyzer.js
            ├── local-female-singing-provider.js
            ├── text-to-singing-engine.js
            └── vocal-singing-engine.js
~~~

### 5.2 Module responsibilities

| File | जिम्मेदारी |
|---|---|
| index.html | UI, language selection, text input, media preview, fullscreen और user-visible status |
| text-to-singing-engine.js | provider registration, line splitting, session orchestration, cancellation और completion/error handling |
| local-female-singing-provider.js | local vocal engine को provider interface से जोड़ना |
| vocal-singing-engine.js | Devanagari tokenization, singing plan, glottal-source/filter synthesis और Web Audio rendering |
| female-vocal-tract-engine.js | vowel-area profiles और waveguide आधारित vocal-tract filtering |
| female-voice-character-engine.js | pitch shifting और spectral shaping |
| female-voice-profile-analyzer.js | local audio से pitch, periodicity और resonance features |

### 5.3 Target architecture

~~~mermaid
flowchart TD
    A[User text] --> B[Unicode and language validation]
    B --> C[Language-specific phonetic analysis]
    C --> D[Syllable and prosody planning]
    D --> E[Musical planning]
    E --> F[Vocal source and tract synthesis]
    F --> G[Voice character and expression]
    G --> H[Audio rendering and playback]
    H --> I[Provider result contract]
    I --> J[Session orchestrator]
    J --> K[UI state and user feedback]
~~~

यह लक्ष्य-आधारित architecture है। स्वतंत्र musical planning, advanced prosody और सभी language-specific processing अभी पूर्ण modules के रूप में उपलब्ध नहीं हैं।

## 6. वर्तमान engine और research foundations

### 6.1 Vocal singing engine

मुख्य engine में Devanagari/Sanskrit-केंद्रित tokenizer, स्वर-प्रोफ़ाइल, consonant noise profiles, singing plan और Web Audio synthesis का आधार है। Vowel profiles में formant frequencies तथा bandwidths शामिल हैं।

### 6.2 Vocal tract

female-vocal-tract-engine.js में 20-section waveguide model और 12 vowel-area profiles हैं। Reflection coefficients नियंत्रित सीमा में रखे जाते हैं। यह Kelly–Lochbaum से प्रेरित numerical acoustic approximation है।

### 6.3 Voice character

female-voice-character-engine.js के तीन presets spectral shaping और pitch processing करते हैं। Preset का नाम या pitch shift वास्तविक महिला-स्वर, किसी व्यक्ति की पहचान या trained singer जैसा output प्रमाणित नहीं करता।

### 6.4 Voice profile analyzer

female-voice-profile-analyzer.js स्थानीय audio samples से pitch, periodicity और spectral/resonance features निकाल सकता है। यह feature analyzer है, speaker gender/identity classifier या voice cloning engine नहीं।

### 6.5 Local/offline processing

समीक्षित engine/provider path स्थानीय Web Audio synthesis पर आधारित है और उसमें remote neural voice API का उपयोग नहीं मिला। लेकिन पूरी website का offline उपलब्ध होना अलग विषय है: HTML और सभी आवश्यक assets पहले load होने चाहिए। पूर्ण offline claim deployed offline परीक्षण के बाद ही किया जाएगा।

## 7. भाषा और उच्चारण की आवश्यकताएँ

एक ही Devanagari script में लिखे जाने पर भी संस्कृत और हिंदी का उच्चारण एक जैसा नहीं होता।

### 7.1 संस्कृत pronunciation engine — वर्तमान implementation

अलग Sanskrit orthographic analysis module `assets/js/engines/sanskrit-pronunciation-engine.js` जोड़ा गया है। यह स्वतंत्र स्वर, मात्रा, व्यंजन-अक्षर, ह्रस्व/दीर्घ संकेत, अनुस्वार, चन्द्रबिन्दु, विसर्ग, विराम, स्रोत-पाठ mapping और कुछ वैदिक चिह्नों को पहचानता/संरक्षित करता है। Sanskrit planning इसी module से routed है; Hindi का मौजूदा path अलग रखा गया है।

**सीमाएँ:** यह अभी पूर्ण phonological syllabifier या पूर्ण Sanskrit pronunciation engine नहीं है। Sandhi resolution, छंद-आधारित prosody, वैदिक शाखा-विशिष्ट स्वर-पाठ और विशेषज्ञ/श्रवण सत्यापन अभी शेष हैं। वैदिक चिह्न मिलने पर संबंधित recitation profile उपलब्ध न होने के कारण engine स्पष्ट error देता है; उन्हें साधारण melody में चुपचाप नहीं बदलता।

### 7.1 आवश्यक linguistic distinctions

- स्वतंत्र स्वर और मात्रा।
- ह्रस्व/दीर्घ स्वर।
- व्यंजन, aspiration और consonant clusters।
- हलन्त तथा conjuncts।
- नुक़्ता और borrowed sounds।
- अनुस्वार, चन्द्रबिन्दु और विसर्ग।
- syllabification और word boundaries।
- sandhi और context-sensitive pronunciation।
- Hindi schwa deletion और उसके अपवाद।
- sentence/phrase pauses और prosody।

### 7.2 अलग traditions

निम्न को एक समान rule set में नहीं मिलाना चाहिए:

- Classical/Sanskrit pronunciation।
- Vedic recitation और उसके विशिष्ट स्वर/उच्चारण नियम।
- सामान्य आधुनिक हिंदी।
- भजन और devotional singing।
- खयाल तथा अन्य raga-based classical styles।
- केवल संस्कृत और हिंदी की संबंधित उच्चारण/गायन-परंपराएँ; अन्य भाषाएँ scope से बाहर हैं।

संस्कृत/हिंदी के भीतर प्रत्येक नई वैदिक पाठ-परंपरा, राग या गायन-शैली के लिए अलग specification, विश्वसनीय स्रोत, examples, exceptions और evaluation corpus आवश्यक होगा।

## 8. संगीत और गायन की आवश्यकताएँ

संगीतात्मक correctness के लिए केवल pitch sequence पर्याप्त नहीं है।

लागू होने पर इन concepts को स्पष्ट model करना होगा:

- स्वर और श्रुति।
- राग, आरोह-अवरोह, पकड़, चलन और न्यास।
- मींड, गमक और शैली-विशिष्ट अलंकार।
- ताल, लय और मात्राएँ।
- छंद, syllable timing और phrase structure।
- रचना के अनुसार भाव, विराम और melodic contour।

वर्तमान engine में fixed आठ-step default melody है। इसे raga engine, shruti-accurate system या tradition-authentic singing नहीं कहा जा सकता।

किसी शैली को supported घोषित करने से पहले उसके rules और exceptions को संगीत-स्रोतों तथा जानकार विशेषज्ञों से सत्यापित करना होगा।

## 9. पूर्ण user workflow और runtime व्यवहार

### 9.1 Application lifecycle

पूर्ण ऐप को वास्तविक runtime states का उपयोग करना चाहिए, उदाहरण के लिए:

- initializing — आवश्यक modules और runtime तैयार हो रहे हैं।
- ready — उपयोगकर्ता का अनुरोधित कार्य शुरू करने की आवश्यकताएँ सत्यापित हैं।
- busy — text planning या processing चल रही है।
- playing — audio output चल रहा है।
- degraded — ऐप खुला है, लेकिन कुछ capabilities उपलब्ध नहीं।
- cancelling — session सुरक्षित रूप से रोका जा रहा है।
- completed — पूरा अनुरोधित audio workflow सफलतापूर्वक समाप्त हुआ।
- failed — उपयोगी error code और recovery जानकारी सहित failure।
- disposed — audio/runtime resources बंद कर दिए गए हैं।

ये target states हैं; वर्तमान UI में यह पूरा formal state machine लागू होने का दावा नहीं है।

### 9.2 Readiness का अर्थ

ऐप को केवल JavaScript module load होने पर ready नहीं कहना चाहिए। Singing action के लिए आवश्यक checks में शामिल होना चाहिए:

- provider module load और registration;
- आवश्यक Web Audio APIs का support;
- AudioContext creation/resume और वास्तविक running state;
- आवश्यक worklet/fallback availability;
- सही provider capabilities और configuration;
- संबंधित self-tests तथा runtime preflight।

Application shell उपलब्ध हो सकता है, जबकि singing engine तैयार न हो। UI को इन दोनों स्थितियों का स्पष्ट अंतर दिखाना चाहिए।

### 9.3 Session और completion contract

Engine, provider, orchestrator और UI को एक ही documented contract मानना चाहिए। Invalid या incompatible result को contract error मानकर सुरक्षित रूप से रोकें और failure report करें; उसे चुपचाप success में न बदलें।

- success तभी जब audio और आवश्यक processing वास्तव में समाप्त हो;
- cancellation अलग result हो;
- error structured और actionable हो;
- timeout और duplicate completion सुरक्षित रूप से संभाले जाएँ;
- एक पुराने session का result नए session को प्रभावित न करे;
- सभी terminal paths पर cleanup हो।

Versioned completion contract main में जोड़ा गया है। Automated contract और Chromium validation उपलब्ध हैं; deployed-origin तथा physical-device validation अलग शेष हैं।

## 10. वर्तमान तकनीकी blockers और अपूर्ण क्षमताएँ

### P0 — Phase 0 completion contract: automated validation उपलब्ध, पूर्ण gate अभी VERIFIED नहीं

Engine, local provider और text-to-singing orchestrator के बीच versioned completion contract commit 132f0f6 से main ancestry में है। Main HEAD fca38b7 का push CI run #60 29 दिसंबर 2026 को SUCCESS हुआ; contract/scope/Sanskrit/Hindi tests और Chromium AudioWorklet/fallback browser job सफल रहे। PR #6 का नवीनतम run #66 भी SUCCESS हुआ, जिसमें music-planner tests शामिल थे; PR #6 अभी Draft/Open और unmerged है।

CI graph/output tests physical speaker loopback, Android device behavior, female timbre perception या naturalness प्रमाणित नहीं करते। Deployed-origin smoke/playback, physical Android Chrome playback, interruption/repeated activation तथा device-level end-to-end completion की पुष्टि शेष है। इसलिए Gate 0 IN_PROGRESS है।

### अन्य प्रमुख gaps

- Sanskrit contextual sandhi, व्यापक phoneme/akshara coverage और Vedic śākhā/recension-specific recitation।
- Hindi schwa deletion/retention का morphology/dialect-aware lexicon और reviewed corpus।
- पूर्ण raga grammar, style/gharana distinctions, chandas/prosody alignment, tala/laya planning और gesture realization।
- Glottal source, dynamic vocal tract, consonant articulation, breath और PCM renderer का वैज्ञानिक/सीमाबद्ध विस्तार।
- Expert listening evaluation और natural female-style singing का प्रमाण।
- Android physical-device तथा व्यापक browser/device support matrix।
- Accessibility, performance, security/privacy, deployment smoke tests और rollback evidence।

## 11. स्थानीय रूप से ऐप चलाना

### 11.1 आवश्यकताएँ

- आधुनिक browser जिसमें JavaScript ES modules और Web Audio API उपलब्ध हों।
- AudioWorklet support वांछनीय है; fallback path को भी अलग जाँचना चाहिए।
- Python 3 जैसा static HTTP server।
- Node.js 22 और npm — automated test tooling के लिए।
- AudioContext को user gesture से resume/start करने की browser अनुमति।

Application अभी static browser app है और इसके लिए bundler/build command नहीं है। Automated testing के लिए package.json में Node contract tests और Playwright 1.66.1 आधारित Chromium tests के scripts हैं। Playwright केवल development/test dependency है, production audio engine dependency नहीं।

### 11.2 Repository clone करें

~~~bash
git clone https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing.git
cd Text-to-Singing
~~~

### 11.3 Local HTTP server चलाएँ

Linux/macOS:

~~~bash
python3 -m http.server 8000
~~~

Windows:

~~~powershell
py -m http.server 8000
~~~

Browser में खोलें:

http://localhost:8000/

ES modules और dynamic imports की विश्वसनीय जाँच के लिए HTTP server उपयोग करें; केवल file:// से खोलना उचित परीक्षण पद्धति नहीं है।

### 11.4 मौजूदा UI का प्रयोग

1. Sanskrit या हिंदी चुनें।
2. Text editor में समर्थित देवनागरी पाठ लिखें या paste करें।
3. चाहें तो gallery से फोटो/वीडियो चुनें; यह केवल visual preview है।
4. “फुल स्क्रीन + गायन” दबाएँ।
5. UI provider readiness की जाँच करता है। आवश्यक provider/engine उपलब्ध न हो तो status/error दिखना चाहिए।
6. Immersive session से बाहर आने या cancellation के लिए Escape या display पर tap करें।

**स्थिति:** completion-contract implementation main ancestry में है। Main HEAD fca38b7 का run #60 SUCCESS है। Deployed-origin/physical Android playback और listening validation अलग शेष हैं; CI सफलता naturalness या mobile support का प्रमाण नहीं है।

### 11.5 Automated test setup

Repository की root directory में dependencies स्थापित करें:

~~~bash
npm install --no-package-lock --no-audit --no-fund
npx playwright install chromium
~~~

Chromium browser test के लिए port 4173 पर local HTTP server शुरू करें:

Linux/macOS:

~~~bash
python3 -m http.server 4173 --bind 127.0.0.1
~~~

Windows:

~~~powershell
py -m http.server 4173 --bind 127.0.0.1
~~~

दूसरे terminal में चलाएँ:

~~~bash
npm run test:contract
npm run test:browser
~~~

npm run test:browser पहले से चल रहे server को http://127.0.0.1:4173 पर उपयोग करता है। npm run test:all दोनों suites चलाता है और उसे भी यही server चाहिए। GitHub Actions अपना server और Chromium environment स्वयं शुरू करता है।

Browser suite AudioWorklet, oscillator fallback, non-silent Web Audio graph output, दो पंक्तियों के क्रम, voice-character DSP stage activation और Escape cancellation जाँचती है। यह microphone/speaker loopback, मानव द्वारा सुनी गई आवाज़, महिला-स्वर की पहचान या naturalness की subjective पुष्टि नहीं करती।

## 12. वर्तमान परीक्षण व्यवस्था और गुणवत्ता सत्यापन

### 12.1 मौजूदा परीक्षण स्थिति

- Engine modules में self-test functions मौजूद हैं।
- Local provider import के समय मुख्य vocal singing engine self-test चलाता है; उसके विफल होने पर provider registration रोक दी जाती है।
- Main engine का self-test voice-profile analyzer self-test भी invoke करता है।
- Provider import पर मुख्य engine self-test चलने की व्यवस्था है; यह provider registration से पहले का module-level gate है, वास्तविक browser playback/completion test नहीं।
- Vocal-tract और voice-character modules में भी self-test functions हैं; उनकी मौजूदगी अपने-आप उनके runtime में चलने का प्रमाण नहीं।
- कुछ self-tests numerical/source-level checks हैं, वास्तविक browser audio graph या perceptual singing quality का पूर्ण प्रमाण नहीं।
- Waveguide connection से संबंधित एक source-level test helper के hard-coded true पर निर्भर है; इसे वास्तविक graph/connection test से बदलना चाहिए।
- Repository में package.json, Node contract suite और Playwright/Chromium browser suite हैं। ये `main` में merge किए गए test harness का हिस्सा हैं।
- tests/browser/audio-playback.spec.mjs AudioWorklet और oscillator fallback पर non-silent audio graph output, multi-line order और cancellation जाँचती है।
- GitHub Actions workflow में contract तथा browser jobs configured हैं; इस test harness के नए commit का CI result अभी pending है।
- Browser graph में non-silent samples मिलना वास्तविक speaker loopback या महिला गायन की naturalness का प्रमाण नहीं है। Perceptual listening evaluation अलग से आवश्यक है।

### 12.2 आवश्यक test layers

| Test layer | आवश्यक प्रमाण |
|---|---|
| Unit | tokenizer, phonetic rules, vowel profiles, DSP bounds और duration planning |
| Contract | engine/provider/orchestrator result shape, error semantics और session state |
| Integration | single-line, multi-line, cancellation, timeout और fallback |
| Browser | Chromium AudioWorklet/fallback, non-silent output, multi-line order, cancellation और UI completion |
| Linguistic | वास्तविक शब्द, वाक्य, भाषा-विशिष्ट नियम और exceptions |
| Musicological | raga/taal/style rules और विशेषज्ञ समीक्षा |
| Listening | pronunciation, stability, naturalness, expression और style fidelity |
| Performance | startup, first audible output, latency, CPU, memory और long text |
| Release | deployed origin, asset loading, cache, accessibility, privacy और rollback readiness |

### 12.3 Manual smoke-test checklist

हर browser validation में कम-से-कम जाँचें:

- [ ] पेज और सभी आवश्यक modules load हों।
- [ ] Sanskrit/Hindi selection सही काम करे।
- [ ] खाली और invalid text पर उचित message मिले।
- [ ] समर्थित text का मूल रूप सुरक्षित रहे।
- [ ] एक-पंक्ति audio का वास्तविक playback हो।
- [ ] कई पंक्तियाँ सही क्रम में पूरी हों।
- [ ] completion केवल वास्तविक समाप्ति के बाद दिखे।
- [ ] cancellation के बाद audio रुक जाए और UI सही state में लौटे।
- [ ] unsupported AudioWorklet पर fallback सही हो।
- [ ] import/provider/audio failure पर actionable error दिखे।
- [ ] repeated click या नया session पुराने session को corrupt न करे।
- [ ] fullscreen exit, page navigation और media cleanup सुरक्षित हों।

ये भविष्य के validation steps हैं; checklist में होना इनके पहले से pass होने का प्रमाण नहीं है।

### 12.4 रिपोर्टिंग का नियम

हर validation report में exact command/procedure, browser/device, result और skipped paths लिखें। Build success, deployment success, module self-test और listening evaluation को अलग-अलग report करें।

## 13. सुरक्षा, privacy, consent और content rights

- User text, voice recordings, voice profiles और generated audio को संभावित संवेदनशील डेटा मानें।
- बिना स्पष्ट सूचित अनुमति user content को remote service पर न भेजें।
- किसी वास्तविक व्यक्ति की पहचान योग्य voice imitation के लिए आवश्यक अधिकार और उस व्यक्ति की informed consent होनी चाहिए।
- Private recordings को commits, logs, screenshots और public test fixtures में न रखें।
- Audio samples, datasets, lyrics, fonts और model assets की license/provenance जाँचें।
- User-provided files के type और size को validate करें।
- Object URLs, audio nodes, listeners और buffers को terminal state पर release करें।
- Diagnostics में raw user text, recordings, voice profiles, generated audio और access tokens log न करें।
- Source-level inspection को penetration test या संपूर्ण security audit का विकल्प न मानें।

समीक्षित UI में text rendering के लिए textContent का उपयोग दिखा और निरीक्षित files में eval/direct innerHTML usage नहीं मिला। यह सीमित source-level observation है, संपूर्ण security certification नहीं।

## 14. Performance, accessibility और compatibility

### 14.1 Performance

इन metrics को वास्तविक baseline के साथ मापें:

- application startup time;
- provider readiness time;
- first audible output तक का समय;
- per-line और full-session processing latency;
- CPU और memory use;
- audio continuity, clipping और dropout;
- long text और repeated session behavior।

अनुमानित या मनमाने performance claims न करें। Targets उपयोगकर्ता की जरूरत और मापे गए baseline से तय हों।

### 14.2 Accessibility

- सभी controls keyboard से accessible हों।
- Focus order और visible focus स्पष्ट हो।
- Screen readers के लिए control names और status updates उपलब्ध हों।
- Contrast, text scaling, touch targets और responsive layouts जाँचे जाएँ।
- Long-running action के दौरान progress और cancel स्थिति समझ में आए।
- चुनी भाषा और प्रदर्शित current line के language metadata में संगति हो।

### 14.3 Browser support

अभी repository में official browser/device support matrix प्रकाशित नहीं है। किसी browser या device को supported घोषित करने से पहले उस पर वास्तविक playback, fallback और cancellation परीक्षण करना होगा। Android Chrome का listening test PR #1 के विवरण में शेष बताया गया था।

## 15. Deployment, release और संचालन

वर्तमान repository static browser application है; application bundler/build pipeline नहीं है। Main में package.json, Playwright config और .github/workflows/audio-completion-contract.yml tracked हैं। GitHub Actions contract और Chromium browser validation चलाती है।

28 दिसंबर 2026 के run #27 ने source commit 151d5d8d9dd8901efdab5db9907b65acdfd176b2 के लिए build/deployment success दिखाया था:

[GitHub Pages deployment run #27](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/actions/runs/52295485718)

यह ऐतिहासिक Pages deployment सफलता है; इससे वर्तमान browser playback, singing quality, uptime, monitoring या production support प्रमाणित नहीं होता।

### 15.1 Release से पहले अनिवार्य checks

- [ ] सभी आवश्यक modules और assets सही load हों।
- [ ] Deployed code intended commit/version से मेल खाता हो।
- [ ] Provider registration और runtime readiness सत्यापित हों।
- [ ] Single-line और multi-line playback deployed origin पर सफल हों।
- [ ] Cancellation तथा error recovery काम करें।
- [ ] Browser/device support matrix पर tests पूरे हों।
- [ ] Pronunciation और musicological review हो।
- [ ] Listening quality claims के लिए evidence हो।
- [ ] Accessibility, privacy और security review पूरा हो।
- [ ] Known limitations और release notes प्रकाशित हों।
- [ ] Rollback path स्पष्ट हो।

जब कोई gate पूरा नहीं है, release या feature को experimental कहना चाहिए। Monitoring, uptime और incident response की सुविधा तभी घोषित करें जब वह वास्तव में स्थापित हो।

## 16. वास्तविक ऐप पूर्णता कार्यक्रम और प्रमाण-आधारित gates

इस roadmap का उद्देश्य घोषित release scope को वास्तविक, एकीकृत, परीक्षणित और समर्थित ऐप में बदलना है। हर चरण के लिए code, test और reproducible evidence आवश्यक है। किसी feature का इस सूची में होना उसके लागू होने का प्रमाण नहीं है।

### 16.1 100% पूर्णता की परिभाषा

"100% पूर्ण" का अर्थ है: उस release के लिए घोषित और versioned product scope की हर core capability implemented, integrated, tested और घोषित browser/device पर समर्थित हो। इसका अर्थ locked Sanskrit/Hindi scope के भीतर घोषित सभी क्षमताएँ हैं; हर राग या वैदिक पाठ-परंपरा का समर्थन अलग से सत्यापित होगा।

Release को पूर्ण तभी कहें जब समर्थित भाषाएँ, scripts, singing styles, workflows और browser/device matrix प्रकाशित हों; सभी core workflows end-to-end सफल हों; कोई release-blocking defect खुला न हो; सभी लागू gates VERIFIED हों; हर परिणाम release commit से जुड़ा reproducible evidence रखता हो; और README की स्थिति वास्तविक implementation से मेल खाती हो।

### 16.2 चरण 0 — Audio completion contract (P0 blocker)

प्रारंभिक audit में engine natural-end पर केवल { status: "ended" } देता था, जबकि provider/orchestrator completed === true माँगते थे। Versioned completion-contract implementation commit 132f0f6 main ancestry में है। Main HEAD fca38b7 का GitHub Actions run #60 SUCCESS हुआ। यह automated contract/Chromium validation है; deployed-origin तथा physical Android playback/UX validation शेष होने के कारण Gate 0 को अभी IN_PROGRESS रखें। PR #1 का adaptive source परिवर्तन अलग PR #1 में unmerged है और उसे इस completion-contract commit का हिस्सा न बताएं।

**काम:** engine, provider और orchestrator के लिए एक versioned result schema लागू करें; natural completion, cancellation और failure के अलग terminal states रखें; AudioWorklet और oscillator fallback दोनों में समान contract लागू करें; duplicate completion, stale session, cancellation race, timeout और interrupted AudioContext सुरक्षित संभालें; provider केवल वास्तविक audio completion पर line complete करे; orchestrator सभी lines पूर्ण होने के बाद ही session complete करे।

**स्वीकृति परीक्षण:** success, failure, cancellation, duplicate completion, invalid result, fallback और multi-line integration के automated tests; साथ में हर घोषित browser पर audible playback और natural completion का प्रमाण।

<badge color="warning">IN PROGRESS — implementation main में merge; post-merge CI/deployment और device validation शेष</badge>

### 16.2.1 चरण 0 implementation branch

- Merged implementation: [commit 132f0f6](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/commit/132f0f6c89dc3530f0410d87bee0fe2ec3041c51)
- Original implementation branch: [fix/audio-completion-contract-20261228](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/tree/fix/audio-completion-contract-20261228)
- Regression suite: `node --test tests/audio-completion-contract.test.mjs`
- GitHub Actions workflow: `.github/workflows/audio-completion-contract.yml`
- Added checks cover both natural-end code paths, canonical provider success/cancellation results, valid one-line and sequential multi-line orchestration, legacy/contradictory results, and provider rejection.
- Main HEAD fca38b7 push run #60 (https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/actions/runs/52483370204) completed SUCCESS; both contract and Chromium browser jobs passed. Physical Android/deployed-origin and perceptual validation remain separate.
- New regression cases cover source version, jitter/shimmer DSP, versioned engine/provider/orchestrator results, root-cause propagation, and cache-busted imports.
- Chromium tests execute a real browser AudioContext/AudioWorklet graph and verify non-silent samples, multi-line completion and cancellation. They do not capture physical speaker output, assess the perceived voice as female, or measure naturalness. Gate 0 remains IN_PROGRESS until post-merge CI, deployed playback and declared device targets are verified.

### 16.3 चरण 1 — Sanskrit और Hindi pronunciation engines अलग करना

एक shared Devanagari tokenizer दोनों भाषाओं का पूर्ण pronunciation engine नहीं है।

**Sanskrit:** घोषित classical pronunciation standard, स्वर/मात्रा, ह्रस्व-दीर्घ, व्यंजन समूह, विराम, अनुस्वार, चंद्रबिंदु, विसर्ग, संधि और अपवाद। Vedic accent/recitation शामिल है या नहीं, स्पष्ट करें।

**Hindi:** घोषित register/dialect, schwa deletion/retention, conjuncts, nukta/loan sounds, nasalization, aspiration, borrowed words, word boundaries और context-dependent exceptions।

**काम:** shared interface के पीछे पृथक language adapters और rule sets; grapheme-to-phonetic-event mapping; authoritative references और exception register; representative word/sentence/edge-case corpora; unsupported या ambiguous input के स्पष्ट diagnostics।

**स्वीकृति:** प्रत्येक भाषा के लिए अलग unit/regression corpus, end-to-end audio tests और qualified language reviewer की स्वीकृति। UI में language option होना पूर्ण भाषा समर्थन का प्रमाण नहीं है।

### 16.4 चरण 2 — Prosody और वास्तविक music-planning engine

Linguistic prosody और musical composition अलग लेकिन जुड़े planning stages हों। Music planner validated syllable/phonetic plan consume करे।

आवश्यक capabilities, केवल चुने हुए supported style के दायरे में: syllable duration, phrase boundaries, stress/intonation और pause planning; tonic/reference pitch, swara mapping, shruti और pitch movement; raga grammar (aroha/avaroha, chalan, pakad, nyas, characteristic/prohibited movements और exceptions); tala cycle, matra, sam, subdivisions, laya और phrase alignment; लागू होने पर chhanda/meter; तथा meend, gamak, murki, khatka जैसे ornaments, जब implementation और validation हो।

Fixed melody या scale को raga engine न कहें। Unsupported style पर स्पष्ट diagnostic दें, भ्रामक output नहीं।

**स्वीकृति:** deterministic plan tests, rule-boundary tests, expert-reviewed reference phrases और प्रत्येक advertised style के integrated playback/listening tests।

### 16.5 चरण 3 — Vocal synthesis और perceptual quality

Source excitation, vocal-tract filtering, articulation, breath/phonation, register, resonance, vibrato और character DSP को स्पष्ट assumptions और interfaces वाले components में विकसित करें।

**स्वीकृति प्रक्रिया:** हर supported language/style के लिए versioned test corpus; difficult phonemes, transitions, pauses और edge cases; loudness-matched, randomized और blind listening sessions; pronunciation/style के लिए qualified experts; intelligibility/naturalness/artifacts के लिए representative listeners; पहले से परिभाषित rating scales, sample size और acceptance thresholds; anonymized scores और evaluator qualifications; consented/licensed reference audio।

बिना evaluation evidence के "natural", "human-like", "trained female voice" या universal quality का दावा न करें। Thresholds evaluation से पहले तय करें।

### 16.6 चरण 4 — Browser और device validation

Versioned support matrix बनाएँ। किसी browser/device को supported तभी घोषित करें जब उस पर वास्तविक end-to-end परीक्षण सफल हो। हर target पर load/import, AudioContext user gesture/resume/interruption, AudioWorklet/fallback, audible output, natural completion, one-line/multi-line order, cancellation, repeated activation, error recovery, disposal, long text, CPU/memory, clipping, keyboard, screen reader, responsive layout और zoom जाँचें। Browser/version, OS/device, sample rate, test case, परिणाम और limitations record करें।

### 16.7 चरण 5 — Production reliability और release

Critical workflow के automated unit, contract, integration और browser regression tests; failing checks पर merge/release रोकने वाला CI; dependency/license, security, privacy, consent और file-input review; accessibility/performance targets; staging smoke tests; deployed commit, asset paths, cache versions और actual audio playback की पुष्टि; release notes, supported scope, known issues, rollback steps; post-deploy smoke test और evidence अनिवार्य हों।

Monitoring, uptime या incident response का दावा तभी करें जब ये operational capabilities मौजूद और परीक्षणित हों।

### 16.8 Gate status — वर्तमान audit snapshot

| Gate | आवश्यक प्रमाण | 28 Dec 2026 स्थिति |
|---|---|---|
| 0. Audio completion contract | contract, unit, integration, browser tests | **IN_PROGRESS** — implementation merged; main HEAD run #60 SUCCESS; deployed-origin and physical-device validation pending |
| 1. Sanskrit/Hindi engines | पृथक specs, corpora, expert review | **NOT STARTED** |
| 2. Prosody/music planner | rule tests, expert review, integrated output | **NOT STARTED** |
| 3. Vocal/perceptual quality | model validation, blind listening report | **NOT STARTED** |
| 4. Browser/device matrix | per-environment end-to-end evidence | **IN_PROGRESS** — Linux Chromium CI on main run #60 passed; Android/target-device matrix and deployed smoke tests शेष |
| 5. Production release | CI, security, accessibility, staging, rollback | **NOT STARTED** |

ये status code snapshot के audit पर आधारित हैं। इन्हें तभी बदलें जब काम वास्तव में किया जाए और reproducible evidence उसी commit/version से जुड़ा हो। Source inspection या documentation update से gate VERIFIED नहीं होता।

### 16.9 Roadmap exit rule

हर चरण के लिए implementation PR, tests, review evidence और README status update आवश्यक हैं। चरण 0 पूरा हुए बिना आगे की features working core app का विकल्प नहीं हैं। चरण 0–5 के सभी लागू gates VERIFIED होने से पहले release को "100% complete" न कहें।

## 17. योगदान और code-change प्रक्रिया

Code या architecture बदलने से पहले AGENTS.md पढ़ना आवश्यक है। इसमें 25 sections हैं। सामान्य engineering नियमों के साथ Section 23 में Text-to-Singing के स्वीकृत मूल गायन-डिज़ाइन सिद्धांत और product-specific non-negotiable invariants दिए गए हैं। इनमें भाषा/संगीत/स्वर-मॉडल की पृथक जिम्मेदारियाँ, वर्तमान UI media preview की सीमाएँ, केवल संस्कृत और हिंदी का अपरिवर्तनीय language lock तथा इसे बदलने के लिए ठीक ✍️ Anjali Awasthi हस्ताक्षर की अनिवार्यता शामिल है।

सामान्य प्रक्रिया:

1. लागू AGENTS.md निर्देश और README पढ़ें।
2. branch, HEAD, file state और existing diff जाँचें।
3. user problem और observable acceptance criteria तय करें।
4. target modules, callers, dependencies और existing tests पढ़ें।
5. smallest coherent implementation करें।
6. focused tests तथा आवश्यक integration/browser checks चलाएँ।
7. अंतिम diff, security implications और documentation review करें।
8. commit में बदलाव तथा वास्तव में किए गए validation का विवरण दें।

बिना आवश्यकता dependencies, backend, accounts, analytics, remote APIs या generated assets न जोड़ें। बड़े या risky code changes के लिए focused branch और review योग्य commits प्राथमिकता हों।

## 18. Repository status, limitations और license

### 18.1 Snapshot status

| विषय | निरीक्षण की स्थिति |
|---|---|
| Default branch | main |
| मुख्य UI | index.html |
| Runtime | JavaScript और browser Web APIs |
| UI language choices | Sanskrit और Hindi |
| Audio path | Local Web Audio DSP |
| Package manifest | package.json — pinned Playwright test dependency |
| Tracked custom test workflow | audio-completion-contract.yml — contract और Chromium jobs |
| Automated functional suite | Node contract tests + Chromium browser audio integration tests |
| Browser/device support matrix | व्यापक matrix प्रकाशित नहीं; CI केवल Linux Chromium को जाँचती है |
| Complete raga/taal engine | उपलब्ध नहीं |
| Audio upload UI | उपलब्ध नहीं |
| Audio export workflow | उपलब्ध होने की पुष्टि नहीं |
| Main blocker | Device/deployed validation, language/music completeness and perceptual singing quality |
| Release classification | Experimental / research prototype |

### 18.2 Open Pull Request

[Pull Request #1](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/pull/1) 29 दिसंबर 2026 के audit में Open/Draft और unmerged है। इसमें vocal-singing-engine.js के adaptive harmonic-noise source बदलाव प्रस्तावित हैं। इन्हें main की वर्तमान सुविधा न मानें; merge से पहले current main और DSE-SPEC v1.1.0 के विरुद्ध पूरा source/test audit आवश्यक है।

### 18.3 License

Audit snapshot में स्पष्ट LICENSE file या प्रकाशित repository license metadata नहीं मिला। इसलिए code के reuse, redistribution और commercial use के अधिकार स्वतः मानकर न चलें। योगदान या वितरण से पहले repository owner से license/अनुमति स्पष्ट करें।

## 19. उपयोगी links

- [GitHub Repository](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing)
- [AGENTS.md — विकास और engineering नियम](AGENTS.md)
- [मुख्य UI](index.html)
- [Vocal Singing Engine](assets/js/engines/vocal-singing-engine.js)
- [Text-to-Singing Orchestrator](assets/js/engines/text-to-singing-engine.js)
- [Local Singing Provider](assets/js/engines/local-female-singing-provider.js)
- [Vocal Tract Engine](assets/js/engines/female-vocal-tract-engine.js)
- [Voice Character Engine](assets/js/engines/female-voice-character-engine.js)
- [Voice Profile Analyzer](assets/js/engines/female-voice-profile-analyzer.js)
- [GitHub Issues](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/issues)
- [Pull Requests](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/pulls)

---

## अंतिम दृष्टि

Text-to-Singing का लक्ष्य ऐसा डिजिटल गायन तंत्र बनाना है जो केवल ध्वनि न निकाले, बल्कि भाषा को समझे, उच्चारण का सम्मान करे, संगीत के नियमों का पालन करे, स्वर-तंत्र की प्रक्रिया का वैज्ञानिक मॉडल बनाए और उपयोगकर्ता को वास्तविक तथा भरोसेमंद गायन अनुभव दे।

**पहली प्राथमिकता अधिक features जोड़ना नहीं, बल्कि मौजूदा मुख्य workflow को पूरी तरह कार्यशील और विश्वसनीय बनाना है।** उसके बाद भाषा, संगीत, स्वर-शरीर-विज्ञान, प्राकृतिकता, personalization और release quality को चरणबद्ध रूप से विकसित और प्रमाणित किया जाएगा।

**Audit reference:** GitHub repository/branch/commit/PR/Actions metadata और source files का audit, 29 दिसंबर 2026; main HEAD fca38b7a1f65c895c2fe2c238b68759081bbe8f1; docs/spec branch HEAD d6fa872dcde5a98267f474e132f8505e1708d06a (इस PR के edits से पहले)। Main run #60 और PR #6 run #66 उसी तारीख को SUCCESS थे। यह GitHub API/source inspection है; local working-tree और device playback इस audit में उपलब्ध नहीं थे।


## 🔒 अपरिवर्तनीय भाषा-दायरा (Product Scope Lock)

इस ऐप में केवल दो भाषाएँ होंगी:

1. **संस्कृत:** सभी लक्षित श्लोक, मंत्र, स्तोत्र और वैदिक ऋचाएँ। वैदिक उदात्त, अनुदात्त, स्वरित, स्वर-चिह्न और पाठ-परंपराओं का समर्थन अलग validation के बाद ही घोषित होगा।
2. **हिंदी:** प्रमुख हिंदुस्तानी रागों के हिंदी गीत/रचनाएँ। प्रत्येक राग, ताल, लय और गायन-शैली के नियम अलग विकसित और सत्यापित होंगे।

यहाँ “सार्वभौमिक टेक्स्ट” का अर्थ केवल संस्कृत की इन पाठ-श्रेणियों और हिंदी के प्रमुख रागों के गीतों से है—सभी भाषाओं से नहीं। अंग्रेज़ी, उर्दू या कोई अन्य तीसरी भाषा/लिपि/भाषाई मोड इस ऐप के दायरे में नहीं होगा।

इस लॉक को बदलने का निर्देश तभी मान्य होगा जब स्पष्ट scope-change निर्देश के साथ ठीक यह हस्ताक्षर हो: **✍️ Anjali Awasthi**। इसके बिना कोई सामान्य अनुरोध, issue, PR या contributor approval भाषा-दायरा नहीं बदल सकता। हस्ताक्षर मिलने पर भी बदलाव reviewed commit, tests और दोनों दस्तावेज़ों में दर्ज होगा।

यह लक्ष्य-सीमा है, वर्तमान क्षमता का दावा नहीं। सभी संस्कृत/वैदिक पाठ और सभी हिंदी राग अभी implemented एवं validated हैं—ऐसा नहीं माना जाएगा।


## 20. Normative engineering specification and mandatory compliance

इस repository की normative architecture, interfaces, scientific constraints, implementation phases और release gates का स्रोत [Digital Singing Engine Specification](docs/architecture/DIGITAL-SINGING-ENGINE-SPEC.md), ID TTS-DSE-SPEC-001, Version 1.1.0 है। हर contributor, reviewer और coding agent को code/design change से पहले पूरा current specification, root AGENTS.md, यह README और संबंधित source/tests पढ़ने होंगे। README वर्तमान implementation का वर्णन करता है; वह normative specification को बदल या कमजोर नहीं कर सकता।

### 20.1 तीन अनिवार्य compliance requirements

- **RESEARCH-01 — Scientific research:** हर non-trivial linguistic, musical, acoustic या DSP algorithm के लिए relevant primary/peer-reviewed/authoritative sources, algorithm rationale, equations/units/assumptions/bounds, exceptions/uncertainty, computational/runtime constraints, वास्तविक positive/negative/edge tests और जहाँ आवश्यक हो qualified expert review दर्ज होना चाहिए। किसी सीमित heuristic को पूर्ण domain engine न कहें।
- **GRANTHA-01 — Grantha/tradition codification:** लागू शास्त्रीय/परंपरागत नियम केवल README/comment में नाम लिखने से implemented नहीं होते। उन्हें executable code या versioned profile data में Rule ID/version सहित लागू करें। प्रत्येक नियम के लिए grantha/author-attribution, exact chapter/sutra/verse/page, edition/editor/publisher/year/URL, लागू śākhā/recension/gharana/context, scoped interpretation, variants/exceptions/disputes, rights/licence, expert review record और positive/negative/exception/ambiguity tests रखें। विरोधी परंपराओं को मिलाकर सार्वभौमिक नियम न गढ़ें।
- **CODE-INTEGRITY-01 — 0% fake production code:** production path में stubs, placeholders, empty/no-op functions, hard-coded fake output, fake readiness/completion/diagnostics, always-true self-tests, swallowed errors, disconnected modules या production bundle में test mocks स्वीकार्य नहीं हैं। अधूरी क्षमता स्पष्ट UNSUPPORTED diagnostic दे; UI उसे सक्रिय feature न बताए। प्रत्येक production file के वास्तविक callers/imports, lifecycle, validation, bounds, failure/cancellation/cleanup और behavior tests प्रमाणित हों।

### 20.2 Requirement register और status

सभी Requirement IDs और status values Specification Section 22 में रखे जाते हैं। NOT_VERIFIED/NOT_STARTED को VERIFIED न मानें। हर PR में लागू DSE-SPEC sections, Requirement IDs, वास्तविक परीक्षण परिणाम, अनुपलब्ध device/listening checks और शेष जोखिम दर्ज हों।
