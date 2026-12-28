# Text-to-Singing

> **मुख्य उद्देश्य: एक अत्यंत उन्नत, वास्तविक रूप से कार्यशील, सक्रिय और भरोसेमंद Text-to-Singing ऐप बनाना।**

Text-to-Singing का दीर्घकालीन लक्ष्य लिखित पाठ को सही उच्चारण, उचित स्वर-विस्तार, संगीत-संगति और मानवीय अभिव्यक्ति के साथ डिजिटल गायन में बदलना है। परियोजना का उद्देश्य केवल आवाज़ या कोई ध्वनि उत्पन्न करना नहीं है। उद्देश्य ऐसा संपूर्ण उत्पाद बनाना है जिसे उपयोगकर्ता वास्तव में चला सके—जहाँ पाठ देने से लेकर गायन सुनने, प्रक्रिया पूरी होने, त्रुटि से उबरने और परिणाम दोबारा प्राप्त करने तक हर चरण विश्वसनीय हो।

**वर्तमान स्थिति:** यह परियोजना अभी प्रोटोटाइप और अनुसंधान-विकास के चरण में है। मौजूदा repository में स्थानीय browser-based DSP और acoustic modelling के आधारभूत modules मौजूद हैं, लेकिन end-to-end completion में एक महत्वपूर्ण integration समस्या तथा भाषा, संगीतशास्त्र, प्राकृतिकता और release-validation से जुड़े कार्य शेष हैं। इसे अभी production-ready, सर्वभाषी, राग-प्रमाणित या मानव-गायिका के समकक्ष प्रणाली नहीं माना जाना चाहिए।

---

## 1. हमारा उद्देश्य और मूलभूत डिज़ाइन सिद्धांत

### 1.1 मूलभूत सिद्धांत

> पहले हम गायिका की आवाज़ बनाने का प्रयास नहीं करेंगे। हम पहले यह समझेंगे कि गायिका आवाज़ बनाती कैसे है। फिर उसी प्रक्रिया का गणितीय मॉडल बनाएँगे। यही अंतर साधारण Text-to-Audio और एक वास्तविक Singing Engine के बीच है।

### 1.2 दीर्घकालीन लक्ष्य-सूत्र

> प्रत्येक वर्ण का शुद्ध उच्चारण + प्रत्येक स्वर का उचित विस्तार + प्रत्येक संगीत नियम का पालन + एक गतिशील, प्रशिक्षित गायिका का स्वर-तंत्र = प्राकृतिक एवं अभिव्यक्तिपूर्ण डिजिटल गायन।

यह हमारा स्वीकृत **डिज़ाइन लक्ष्य** है, वर्तमान तकनीकी उपलब्धि का दावा नहीं। इसे हासिल करने के लिए भाषाविज्ञान, ध्वनिविज्ञान, संगीतशास्त्र, स्वर-शरीर-विज्ञान, डिजिटल signal processing, सॉफ्टवेयर इंजीनियरिंग और वास्तविक श्रवण-मूल्यांकन को साथ लेकर चलना होगा।

### 1.3 “अत्यंत उन्नत” का अर्थ

इस परियोजना में उन्नत होने का अर्थ अधिक code, अधिक dependencies या केवल आकर्षक UI नहीं है। इसका अर्थ है:

- भाषा और उच्चारण की गहरी समझ।
- संगीत और गायन-परंपराओं के नियमों का सही उपयोग।
- आवाज़ बनने की प्रक्रिया का वैज्ञानिक और परीक्षण-योग्य गणितीय मॉडल।
- विश्वसनीय audio engine और स्पष्ट runtime state।
- उपयोगकर्ता के लिए पूरा, सुलभ और त्रुटि-सहिष्णु workflow।
- मापी हुई performance, सुरक्षा, गोपनीयता और निरंतर सुधार।

अधूरी सुविधाओं की लंबी सूची की तुलना में एक छोटा, लेकिन शुरू से अंत तक सही काम करने वाला workflow अधिक महत्वपूर्ण है।

## 2. ऐप की सफलता का मानदंड

किसी सुविधा को तभी सफल माना जाएगा जब उसका वास्तविक उपयोगकर्ता-प्रवाह काम करे:

1. उपयोगकर्ता समर्थित भाषा का पाठ दे सके।
2. सिस्टम भाषा और लिखित संरचना को सही समझे।
3. शब्दों, अक्षरों, मात्राओं और विरामों के लिए उचित उच्चारण और अवधि-योजना बने।
4. चुनी गई संगीत-शैली के अनुसार स्वर, लय और phrase planning हो।
5. audio engine ध्वनि को स्थिर रूप से render और play करे।
6. ऐप सही completion, error, cancellation और recovery व्यवहार दिखाए।
7. उपयोगकर्ता परिणाम सुन सके और समर्थित workflow को विश्वसनीय ढंग से दोहरा सके।

इसके अतिरिक्त, सफलता का मूल्यांकन इन मानकों पर होगा:

- उच्चारण की शुद्धता और समझने की क्षमता।
- स्वर की स्थिरता, प्राकृतिकता और अभिव्यक्ति।
- राग/ताल/शैली के नियमों का पालन, जहाँ वे समर्थित हों।
- अलग-अलग वाक्यों और लंबे पाठ पर विश्वसनीयता।
- पहली सुनाई देने वाली ध्वनि तक का समय, processing latency, CPU और memory।
- accessibility, responsive UI, privacy और security।

किसी module का load होना, self-test का pass होना, static page खुलना या एक sound उत्पन्न होना अपने-आप में ऐप की सफलता का प्रमाण नहीं है।

## 3. वर्तमान ऐप में क्या उपलब्ध है?

नीचे दी गई स्थिति main के code snapshot 151d5d8d9dd8901efdab5db9907b65acdfd176b2 के source-level निरीक्षण पर आधारित है। इसके बाद main पर किए गए commits दस्तावेज़ी बदलाव थे; संबंधित engine और UI स्रोतों के blob SHA उसी code snapshot के अनुरूप मिले।

| क्षेत्र | repository में वर्तमान आधार | स्थिति / सीमा |
|---|---|---|
| भाषा चयन | UI में संस्कृत और हिंदी चयन | दोनों भाषाएँ घोषित हैं; उनकी pronunciation quality समान रूप से सत्यापित नहीं |
| पाठ इनपुट | देवनागरी पाठ के लिए editor | मूल पाठ को बदलने के बजाय ज्यों का त्यों भेजने का प्रयास |
| बहु-पंक्ति पाठ | line-break आधारित orchestration | completion contract दोष के कारण विश्वसनीय multi-line completion बाधित हो सकता है |
| स्थानीय synthesis | Web Audio API आधारित engine | browser runtime पर निर्भर; वास्तविक playback validation आवश्यक |
| Sanskrit tokenizer | स्वर, मात्राएँ, हलन्त/व्यंजन-समूह, कुछ ध्वनि-चिह्न | Sanskrit-केंद्रित आधार; Hindi phonology अलग से पूर्ण नहीं |
| Vowel acoustics | 12 स्वर-प्रोफ़ाइल और formant parameters | approximation; प्रत्येक गायिका की सार्वभौमिक anatomical profile नहीं |
| Vocal tract | 20-section waveguide model | Kelly–Lochbaum से प्रेरित acoustic approximation |
| Voice character | तीन DSP presets | pitch/formant/spectral processing; मानव-गायिका की नकल का प्रमाण नहीं |
| Voice profile analysis | स्थानीय audio data से pitch/resonance features | analyzer API मौजूद; UI में recording/upload workflow नहीं |
| Media preview | फोटो और वीडियो चयन; 9:16 display | केवल दृश्य preview; यह audio input या accompaniment नहीं |
| Fullscreen | immersive/fullscreen गायन कार्यक्षेत्र | browser permission/API पर निर्भर |
| वाद्य-संगत | engine status में voice-only output | tabla, tanpura या अन्य accompaniment engine उपलब्ध नहीं |

### 3.1 वर्तमान UI में उपयोगकर्ता क्या कर सकता है?

मौजूदा index.html में:

- संस्कृत या हिंदी का चयन।
- पाठ लिखना या paste करना।
- फोटो या वीडियो चुनकर 9:16 media display में preview करना।
- “फुल स्क्रीन + गायन” नियंत्रण दबाकर उपलब्ध स्थानीय provider के माध्यम से गायन शुरू करने का प्रयास।
- Immersive display में वर्तमान पंक्ति देखना।
- Escape या display पर tap करके चल रहे session से बाहर आना/cancel करना।

वीडियो preview muted है। चुनी गई फोटो/वीडियो गायन का audio source नहीं है। Audio recording upload या user voice recording का UI अभी उपलब्ध नहीं है।

### 3.2 वर्तमान ऐप को पूर्ण घोषित क्यों नहीं किया गया है?

Engine, provider और orchestrator में completion contract की असंगति है। इसका विस्तृत विवरण अनुभाग 8 में दिया गया है। जब तक यह defect ठीक करके browser में end-to-end सत्यापित नहीं होता, तब तक पूरे गायन workflow को विश्वसनीय रूप से पूर्ण घोषित नहीं किया जा सकता।

## 4. तकनीकी संरचना और modules

Repository की मौजूदा संरचना:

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

### 4.1 मुख्य files की जिम्मेदारी

| File | जिम्मेदारी |
|---|---|
| index.html | UI, भाषा चयन, text editor, media preview, fullscreen और user-visible status |
| text-to-singing-engine.js | provider registration, line splitting, session orchestration और completion/error handling |
| local-female-singing-provider.js | स्थानीय singing engine को provider contract से जोड़ना |
| vocal-singing-engine.js | देवनागरी events, singing plan, vocal-source synthesis और Web Audio rendering |
| female-vocal-tract-engine.js | vowel area profiles और waveguide-आधारित vocal-tract filtering |
| female-voice-character-engine.js | pitch-shift तथा spectral shaping से voice character processing |
| female-voice-profile-analyzer.js | स्थानीय audio samples से pitch, periodicity और resonance-संबंधी features |

### 4.2 इच्छित processing pipeline

~~~mermaid
flowchart TD
    A[उपयोगकर्ता का पाठ] --> B[भाषा और Unicode जाँच]
    B --> C[Phonetic analysis और syllable planning]
    C --> D[Prosody और duration planning]
    D --> E[Musical planning: swara, raga, taal, laya]
    E --> F[Vocal source और vocal-tract modelling]
    F --> G[Voice character और signal processing]
    G --> H[Web Audio rendering और playback]
    H --> I[Provider completion result]
    I --> J[Orchestrator और UI status]
    J --> K[सफलता, cancellation या actionable error]
~~~

यह परियोजना की लक्ष्य-आधारित architecture है। सभी blocks वर्तमान code में पूर्ण रूप से लागू हैं, ऐसा दावा नहीं है। विशेष रूप से स्वतंत्र raga/taal planning और उन्नत prosody अभी विकास का विषय हैं।

## 5. वर्तमान तकनीकी आधार का विवरण

### 5.1 भाषा और phonetic processing

vocal-singing-engine.js में Sanskrit-केंद्रित tokenizer निम्न संरचनाओं को पहचानने का आधार देता है:

- स्वतंत्र स्वर और मात्राएँ।
- व्यंजन और हलन्त।
- संयुक्ताक्षर/व्यंजन-समूह।
- नुक़्ता।
- अनुस्वार, चन्द्रबिन्दु और विसर्ग।
- punctuation तथा phrase pauses।
- कुछ व्यंजनों के लिए aspirated, plosive और sibilant noise profiles।

बारह vowel profiles में formant frequencies और bandwidth parameters दिए गए हैं। दीर्घ स्वरों और कुछ clusters के लिए duration adjustments भी हैं।

**सीमा:** साझा Devanagari tokenizer को Sanskrit और Hindi की संपूर्ण phonology नहीं माना जा सकता। हिंदी के schwa deletion, संदर्भ-आधारित उच्चारण, बोलियों और अपवादों का स्वतंत्र implementation तथा परीक्षण आवश्यक है।

### 5.2 Vocal source और acoustic modelling

मुख्य engine local Web Audio synthesis का उपयोग करता है। इसका LF (Liljencrants–Fant) से प्रेरित glottal-source/filter दृष्टिकोण एक गणितीय acoustic approximation है। यह कोई prerecorded singer sample या trained neural voice model नहीं है।

female-vocal-tract-engine.js में 20-section waveguide और 12 vowel-area profiles हैं। Reflection coefficients को सीमित सीमा में रखा जाता है, ताकि numerical instability कम हो।

यह उपयोगी research foundation है, पर संपूर्ण vocal-fold biomechanics, breath pressure, laryngeal motion, register transitions और हर गायिका की व्यक्तिगत anatomy का पूरा मॉडल नहीं।

### 5.3 Voice-character DSP

female-voice-character-engine.js में ये presets मौजूद हैं:

- soft-feminine
- clear-feminine
- gentle-feminine

यह module pitch shifting और spectral shaping का उपयोग करता है। यह synthesis pipeline का character-processing चरण है। केवल pitch shift या formant changes से वास्तविक महिला आवाज़, किसी विशिष्ट व्यक्ति की आवाज़ या प्रशिक्षित गायिका जैसा गायन प्रमाणित नहीं होता।

### 5.4 Voice profile analyzer

female-voice-profile-analyzer.js local typed-array या AudioBuffer प्रकार के audio input से features निकाल सकता है। इसमें pitch, periodicity, spectral और resonance-संबंधी measurements का आधार है; analysis अवधि सीमित है।

यह feature extraction है, speaker gender/identity verification या voice cloning system नहीं। मौजूदा UI में audio upload/recording control नहीं है; analyzer को application workflow से जोड़ना भविष्य का कार्य है।

### 5.5 Local processing और network dependency

समीक्षित singing engine और provider source local Web Audio processing पर आधारित हैं। मुख्य synthesis path में बाहरी neural voice API या remote audio generation service का उपयोग नहीं मिला। इसका यह अर्थ नहीं कि पूरी hosted website हर परिस्थिति में offline उपलब्ध है—HTML और runtime assets पहले load होने चाहिए। पूर्ण offline operation का दावा deployed/offline परीक्षण के बाद ही किया जाएगा।

## 6. चलाने और उपयोग करने का तरीका

### 6.1 आवश्यकताएँ

- आधुनिक browser जिसमें ES modules और Web Audio API उपलब्ध हों।
- AudioWorklet समर्थन वांछनीय है; fallback path भी अलग से परीक्षण योग्य होना चाहिए।
- Repository को स्थानीय रूप से serve करने के लिए Python 3 जैसा static HTTP server।
- Audio playback के लिए browser की user-gesture और AudioContext अनुमति/नीतियों का पालन।

अभी repository में package.json, npm scripts या औपचारिक build/test command उपलब्ध नहीं है। इसलिए npm install, npm run build या npm test को इस परियोजना के वर्तमान setup का हिस्सा न मानें।

### 6.2 Repository प्राप्त करें

~~~bash
git clone https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing.git
cd Text-to-Singing
~~~

### 6.3 स्थानीय HTTP server शुरू करें

Linux/macOS:

~~~bash
python3 -m http.server 8000
~~~

Windows पर Python launcher उपलब्ध हो तो:

~~~powershell
py -m http.server 8000
~~~

इसके बाद browser में यह पता खोलें:

http://localhost:8000/

ES modules और dynamic imports के लिए local HTTP server का उपयोग करें। केवल file:// से HTML खोलना विश्वसनीय परीक्षण-पद्धति नहीं है।

### 6.4 वर्तमान UI का उपयोग

1. Sanskrit या हिंदी चुनें।
2. editor में पाठ लिखें या paste करें।
3. चाहें तो gallery से फोटो/वीडियो चुनें। यह केवल दृश्य preview के लिए है।
4. “फुल स्क्रीन + गायन” दबाएँ।
5. UI provider readiness जाँचेगा। Engine/provider उपलब्ध न हो तो error/status संदेश दिखना चाहिए।
6. चल रहे immersive display से बाहर आने के लिए Escape या display पर tap करें।

**महत्वपूर्ण:** वर्तमान code snapshot में completion-contract mismatch के कारण provider audio engine के परिणाम को असफल मान सकता है। इसलिए यह निर्देश मौजूदा UI का तरीका बताता है, सफल गायन की गारंटी नहीं। विश्वसनीय उपयोग के लिए पहले अनुभाग 8 का blocker ठीक होना चाहिए।

## 7. संगीत और गायन संबंधी सीमाएँ

मौजूदा engine में fixed आठ-step pitch pattern का default आधार है। इसे स्वतंत्र राग प्रणाली नहीं माना जा सकता।

अभी निम्न क्षमताओं को पूर्ण/प्रमाणित घोषित नहीं किया गया है:

- सभी रागों का शुद्ध चलन, पकड़ और न्यास।
- श्रुति-स्तर पर सूक्ष्म pitch control।
- राग-विशिष्ट मींड, गमक, खटका, मुरकी और अन्य अलंकार।
- स्वतंत्र ताल, लय और छंद engine।
- रचना/पंक्ति के अर्थ पर आधारित भाव, stress और phrase shaping।
- संस्कृत वैदिक पाठ, भजन, सामान्य हिंदी, खयाल और अन्य शैलियों के अलग performance rules।
- वाद्य-संगत या पूर्ण संगीत arrangement।

संगीत नियमों को परंपरा और शैली के अनुसार अलग modules में विकसित करना होगा। केवल किसी राग का नाम चुनने देना, उस राग का सही गायन सिद्ध नहीं करता।

## 8. ज्ञात महत्वपूर्ण समस्या और प्राथमिकता

### P1 — Engine/provider completion contract mismatch

वर्तमान main code snapshot में यह integration समस्या पाई गई:

1. vocal-singing-engine.js के AudioWorklet natural-completion path और oscillator fallback path completeRun() को status ended जैसे परिणाम देते हैं।
2. completeRun() उसी result object को resolve करता है; उसमें completed: true नहीं जोड़ा जाता।
3. local-female-singing-provider.js singingEngine.sing() का परिणाम मिलने के बाद result.completed === true अपेक्षित करता है।
4. यह अपेक्षा पूरी न होने पर provider error throw करता है।
5. text-to-singing-engine.js भी provider result में completed === true अपेक्षित करता है।

**उपयोगकर्ता पर संभावित प्रभाव:** audio शुरू होकर सुनाई दे सकता है, फिर भी provider पंक्ति को failure मान सकता है। परिणामस्वरूप UI error दिखा सकती है और multi-line session पूरा नहीं हो सकता। इसलिए “ध्वनि सुनाई दी” और “ऐप ने पंक्ति सफलतापूर्वक पूरी दर्ज की”—दो अलग बातें हैं।

**प्राथमिक सुधार कार्य:**

- Engine, provider और orchestrator के लिए एक स्पष्ट result schema तय करना।
- सफल completion, cancellation और error के अलग-अलग परिणाम निर्धारित करना।
- AudioWorklet और oscillator fallback दोनों paths में वही schema लागू करना।
- Provider और orchestrator के बीच contract regression tests जोड़ना।
- Single-line और multi-line browser tests चलाना।
- Cancellation, repeated click, error और disposal cases सत्यापित करना।

जब तक यह P1 समस्या ठीक और वास्तविक browser में सत्यापित नहीं होती, application को पूर्णतः विश्वसनीय घोषित न करें।

### अन्य engineering gaps

- Sanskrit और Hindi के अलग language pipelines एवं linguistic test corpora।
- स्वतंत्र musical planner तथा raga/taal/style rules।
- Startup, readiness और वास्तविक AudioContext health का अधिक कठोर सत्यापन।
- Media file size limits और अधिक मजबूत resource handling।
- Browser/device compatibility matrix।
- Automated functional और browser test suite।
- Listening evaluation तथा गुणवत्ता का मापन।
- Release, monitoring और rollback की स्पष्ट व्यवस्था।

## 9. परीक्षण और गुणवत्ता सत्यापन

### 9.1 वर्तमान परीक्षण स्थिति

- Engine modules में self-test functions हैं; provider module import के समय मुख्य singing engine self-test चलाता है और उसके विफल होने पर provider registration रोकता है।
- Vocal-tract और voice-profile modules में भी अपने self-test checks हैं।
- कुछ self-tests numerical properties और source-level contracts जाँचते हैं। वे वास्तविक browser audio playback, सुनने की गुणवत्ता या हर module के live audio graph की पूर्ण पुष्टि नहीं करते।
- एक source-level check waveguide connection के लिए helper के hard-coded true परिणाम पर निर्भर है; इसे वास्तविक graph/connection test से बदलना आवश्यक है।
- Repository में package.json, dedicated automated functional-test suite या tracked CI test workflow नहीं मिला।
- Documentation commit के समय कोई browser playback या listening test इस README परिवर्तन के हिस्से के रूप में नहीं चलाया गया।

### 9.2 आवश्यक परीक्षण स्तर

| परीक्षण | क्या सत्यापित करना है |
|---|---|
| Unit tests | tokenizer, phonetic rules, duration, acoustic profiles और DSP parameters |
| Contract tests | engine/provider/orchestrator result schema और state transitions |
| Integration tests | single-line और multi-line synthesis, cancellation तथा fallback |
| Browser tests | AudioContext, AudioWorklet, playback, UI readiness और error recovery |
| Linguistic review | वास्तविक शब्द, वाक्य, उच्चारण और भाषा-विशिष्ट अपवाद |
| Musicological review | राग/ताल/शैली के नियम और उनकी सीमाएँ |
| Listening tests | प्राकृतिकता, स्पष्टता, स्थिरता, भाव और शैली-संगति |
| Performance tests | startup, first audible output, CPU, memory, long text और audio continuity |
| Release tests | deployed origin, assets, cache, accessibility, privacy और recovery |

### 9.3 गुणवत्ता संबंधी दावों का नियम

- Self-test पास होना human-quality singing का प्रमाण नहीं है।
- Static-site build पास होना audio engine का प्रमाण नहीं है।
- Browser में page खुलना successful playback का प्रमाण नहीं है।
- एक भाषा या एक sample पर अच्छा परिणाम universal support का प्रमाण नहीं है।
- हर घोषित capability के साथ उसके परीक्षण और सीमाएँ दर्ज होनी चाहिए।

## 10. सुरक्षा, गोपनीयता और content rights

- User text, recordings, voice profiles और generated audio को संवेदनशील data समझें।
- बिना स्पष्ट अनुमति user content को किसी remote service पर न भेजें।
- किसी वास्तविक व्यक्ति की पहचान योग्य voice imitation के लिए आवश्यक अधिकार और सूचित सहमति होना जरूरी है।
- Private recordings या voice profiles को Git commits, logs, screenshots या public test fixtures में न डालें।
- Audio samples, datasets, fonts, lyrics और model assets की license/provenance जाँचें।
- User-provided media के लिए file type, file size और resource cleanup नियम लागू करें।
- Logs में raw text, recordings, tokens या निजी जानकारी न रखें।
- Source-level inspection संपूर्ण security audit या penetration test का विकल्प नहीं है।

## 11. विकास के लिए प्राथमिक रोडमैप

### चरण 1 — End-to-end reliability

- P1 completion-contract mismatch ठीक करना।
- Engine/provider/orchestrator के लिए एक versioned result contract।
- Startup, provider readiness और AudioContext state जाँचना।
- Single-line, multi-line, cancellation और failure recovery tests।
- UI में वास्तविक readiness, progress, completion और errors।

**इस चरण की स्वीकृति:** समर्थित browser में पाठ देने से लेकर वास्तविक audio completion तक पूरा workflow विश्वसनीय रूप से सफल हो।

### चरण 2 — भाषा और उच्चारण engine

- Sanskrit और Hindi के पृथक phonetic rules।
- Syllabification, vowel length, conjuncts, aspiration, schwa, sandhi और prosody।
- Source-grounded language specifications।
- वास्तविक शब्दों/वाक्यों और exceptions का regression corpus।

**स्वीकृति:** घोषित भाषा के प्रतिनिधि corpus पर उच्चारण का विशेषज्ञ review और repeatable test results।

### चरण 3 — Musical intelligence

- Swara/shruti modelling।
- Raga-specific chalan, pakad, nyas और phrase planning।
- Taal, laya, chhanda और composition-aware timing।
- अलग गायन शैलियों के rules और exceptions।

**स्वीकृति:** केवल नाम-आधारित preset नहीं, बल्कि विशेषज्ञों द्वारा जाँचा गया संगीतात्मक व्यवहार।

### चरण 4 — Vocal physiology और expressive synthesis

- Breath/phonation/vocal-fold source dynamics।
- Vocal-tract articulation और time-varying resonance।
- Register transition, vibrato और phrase-level expression।
- वैज्ञानिक references और acoustic measurements के आधार पर model validation।

**स्वीकृति:** signal-level stability के साथ structured listening evaluation में स्पष्ट सुधार।

### चरण 5 — Voice profile workflow

- उपयोगकर्ता की सूचित सहमति से local recording/import workflow।
- Profile preview, validation और deletion।
- Profile को identity/gender classifier न बनाना।
- अनुमत voice data से ही personalization।

**स्वीकृति:** privacy, consent, data lifecycle और उपयोगकर्ता नियंत्रण सत्यापित हों।

### चरण 6 — Product quality और release

- Automated unit, integration और browser tests।
- स्पष्ट supported browser/device matrix।
- Responsive और accessible UI।
- Performance baselines और release targets।
- Deployment smoke test, rollback प्रक्रिया और स्पष्ट release notes।

**स्वीकृति:** पूरा deployed user workflow, documented support matrix और release gates सफल हों।

## 12. योगदान और कोड बदलने का तरीका

इस repository में कोड या architecture बदलने से पहले AGENTS.md पढ़ना अनिवार्य है। उसमें 23 अनुभागों में project mission, pre-change checks, architecture, phonetic correctness, musicology, audio lifecycle, testing, privacy, runtime readiness, data contracts, deployment और maintenance के नियम हैं।

योगदान का सामान्य क्रम:

1. मौजूदा branch, commit, file state और लागू निर्देश जाँचें।
2. जिस user problem को हल करना है और acceptance criteria क्या हैं, उन्हें स्पष्ट करें।
3. संबंधित modules, callers, dependencies और tests पढ़ें।
4. सबसे छोटा coherent implementation करें।
5. focused tests और आवश्यक integration/browser checks चलाएँ।
6. अंतिम diff और documentation जाँचें।
7. Commit में बदलाव और validation की वास्तविक स्थिति साफ़ लिखें।

बिना आवश्यकता नई dependency, service, backend, analytics या remote API न जोड़ें। बड़े या जोखिमपूर्ण code changes के लिए focused feature branch और review योग्य change set को प्राथमिकता दें।

## 13. Deployment और संचालन

यह repository वर्तमान में static browser application के रूप में संरचित है। package.json या repository में tracked custom build workflow उपलब्ध नहीं है। GitHub Pages का dynamic build-and-deployment run उपलब्ध रहा है, लेकिन उसे functional audio validation न समझें।

28 दिसंबर 2026 को run #27 ने source commit 151d5d8d9dd8901efdab5db9907b65acdfd176b2 के लिए Pages build/deployment सफल दिखाया था:

[GitHub Pages deployment run #27](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/actions/runs/52295485718)

यह ऐतिहासिक deployment result है—यह वर्तमान code की browser playback सफलता, uptime, monitoring या production support का प्रमाण नहीं है।

हर महत्वपूर्ण release के बाद:
- deployed version/commit सत्यापित करें;
- module और asset loading जाँचें;
- वास्तविक browser पर गायन workflow चलाएँ;
- critical regression होने पर feature disable या rollback करें;
- केवल उपलब्ध प्रमाण के आधार पर deployment/uptime claims करें।

## 14. वर्तमान repository और project status

| विषय | स्थिति |
|---|---|
| Default branch | main |
| मुख्य application | index.html |
| Core language | JavaScript और browser Web APIs |
| UI में भाषाएँ | Sanskrit और Hindi |
| Audio processing | Local Web Audio DSP |
| Package manager manifest | package.json मौजूद नहीं |
| Automated functional CI | audit में नहीं मिला |
| Official browser/device support matrix | अभी प्रकाशित नहीं |
| Raga/taal-complete engine | अभी उपलब्ध नहीं |
| Audio file upload UI | अभी उपलब्ध नहीं |
| वर्तमान प्रमुख blocker | Engine/provider completion contract mismatch |
| Release status | Experimental / research prototype |

### Open pull request

[Pull Request #1](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/pull/1) audit के समय open और draft थी। इसमें adaptive harmonic-noise vocal-source DSP से संबंधित बदलाव प्रस्तावित थे। यह main में merge नहीं थी और उसके विवरण में CI तथा Android Chrome listening validation को शेष बताया गया था। इस PR के बदलावों को वर्तमान main की उपलब्ध सुविधा न मानें।

### License

Repository snapshot में कोई स्पष्ट LICENSE file या प्रकाशित license metadata नहीं मिला। इसलिए पुनर्वितरण, commercial use या third-party सामग्री शामिल करने से पहले repository owner से license/अनुमति स्पष्ट करें।

## 15. उपयोगी repository links

- [Repository](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing)
- [AGENTS.md — विकास नियम](AGENTS.md)
- [मुख्य UI — index.html](index.html)
- [Vocal Singing Engine](assets/js/engines/vocal-singing-engine.js)
- [Text-to-Singing Orchestrator](assets/js/engines/text-to-singing-engine.js)
- [Local Singing Provider](assets/js/engines/local-female-singing-provider.js)
- [Vocal Tract Engine](assets/js/engines/female-vocal-tract-engine.js)
- [Voice Character Engine](assets/js/engines/female-voice-character-engine.js)
- [Voice Profile Analyzer](assets/js/engines/female-voice-profile-analyzer.js)
- [Issues](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/issues)
- [Pull Requests](https://github.com/shreevidyamatabhuvanesvari-gif/Text-to-Singing/pulls)

---

## अंतिम दृष्टि

Text-to-Singing का लक्ष्य केवल ऐसा software बनाना नहीं है जो पाठ को किसी ध्वनि में बदल दे। लक्ष्य ऐसी डिजिटल गायन प्रणाली विकसित करना है जो भाषा को समझे, संगीत के नियमों का सम्मान करे, स्वर-तंत्र की प्रक्रिया का मॉडल बनाए, अभिव्यक्ति के साथ गायन करे और वास्तविक उपयोग में भरोसेमंद रहे।

**पहली प्राथमिकता अधिक features जोड़ना नहीं, बल्कि मौजूदा मुख्य गायन workflow को पूरी तरह सही और विश्वसनीय बनाना है।** उसके बाद भाषा, संगीत, स्वर-शरीर-विज्ञान और प्राकृतिकता की क्षमताएँ क्रमिक रूप से विकसित और प्रमाणित की जाएँगी।

**Audit reference:** repository/app source audit, 28 दिसंबर 2026; code snapshot commit 151d5d8d9dd8901efdab5db9907b65acdfd176b2। README को वर्तमान documentation commit 95181cdcaa812dd3bdce38bd499aae8ef8edc53c के संदर्भ में लिखा गया है। Code में बदलाव होने पर यहाँ लिखी technical स्थिति, limitations, test status और known issues का पुनः सत्यापन करें।
