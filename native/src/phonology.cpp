// PURE-PRODUCTION-LEVEL-5
// Local Sanskrit/Hindi Devanagari grapheme-to-phoneme analysis.
// The analyzer preserves the input bytes and maps every emitted phone to its
// original UTF-8 source span. Language identification is deliberately cautious:
// ambiguous Devanagari is reported as LanguageTag::undetermined.

#include <swar/engine_internal.hpp>

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <new>
#include <stop_token>
#include <string_view>
#include <vector>

namespace swar::detail {
namespace {

struct Codepoint final {
  char32_t value{};
  std::size_t byte_begin{};
  std::size_t byte_end{};
  std::size_t index{};
};

[[nodiscard]] constexpr bool is_devanagari_consonant(const char32_t cp) noexcept {
  return (cp >= U'क' && cp <= U'ह' && cp != U'ऴ') || cp == U'ळ';
}

[[nodiscard]] constexpr bool is_independent_vowel(const char32_t cp) noexcept {
  return (cp >= 0x0904U && cp <= 0x0914U) ||
         (cp >= 0x0960U && cp <= 0x0963U);
}

[[nodiscard]] constexpr bool is_matra(const char32_t cp) noexcept {
  return (cp >= 0x093eU && cp <= 0x094cU) || cp == 0x0962U || cp == 0x0963U;
}

[[nodiscard]] constexpr bool is_nasal_or_breath_mark(const char32_t cp) noexcept {
  return cp == 0x0901U || cp == 0x0902U || cp == 0x0903U;
}

[[nodiscard]] constexpr bool is_vedic_accent(const char32_t cp) noexcept {
  return cp >= 0x0951U && cp <= 0x0954U;
}

[[nodiscard]] constexpr bool is_devanagari_digit(const char32_t cp) noexcept {
  return cp >= 0x0966U && cp <= 0x096fU;
}

[[nodiscard]] constexpr bool is_unicode_whitespace(const char32_t cp) noexcept {
  return (cp >= 0x0009U && cp <= 0x000dU) || cp == 0x0020U || cp == 0x0085U ||
         cp == 0x00a0U || cp == 0x1680U || (cp >= 0x2000U && cp <= 0x200aU) ||
         cp == 0x2028U || cp == 0x2029U || cp == 0x202fU || cp == 0x205fU ||
         cp == 0x3000U;
}

[[nodiscard]] constexpr bool is_punctuation(const char32_t cp) noexcept {
  return cp == U',' || cp == U';' || cp == U':' || cp == U'.' || cp == U'!' ||
         cp == U'?' || cp == U'-' || cp == U'(' || cp == U')' || cp == U'[' ||
         cp == U']' || cp == U'{' || cp == U'}' || cp == U'"' || cp == U'\'' ||
         cp == 0x0964U || cp == 0x0965U || cp == 0x0970U;
}

[[nodiscard]] constexpr bool is_long_vowel(const PhonemeId vowel) noexcept {
  return vowel == PhonemeId::aa || vowel == PhonemeId::ii || vowel == PhonemeId::uu ||
         vowel == PhonemeId::vocalic_rr || vowel == PhonemeId::vocalic_ll ||
         vowel == PhonemeId::e || vowel == PhonemeId::ai || vowel == PhonemeId::o ||
         vowel == PhonemeId::au;
}

[[nodiscard]] Result<std::vector<Codepoint>> decode_validated_utf8(
    const std::string_view bytes, const std::stop_token cancellation) {
  std::vector<Codepoint> decoded;
  decoded.reserve(bytes.size());
  std::size_t byte = 0;
  std::size_t index = 0;
  while (byte < bytes.size()) {
    if ((index & 0x7fU) == 0U && cancellation.stop_requested()) {
      return std::unexpected(fail(ErrorCode::cancelled, byte));
    }
    const auto lead = static_cast<std::uint8_t>(static_cast<unsigned char>(bytes[byte]));
    std::size_t width = 1;
    char32_t cp = lead;
    if (lead >= 0xc2U && lead <= 0xdfU) {
      width = 2;
      cp = static_cast<char32_t>(lead & 0x1fU);
    } else if (lead >= 0xe0U && lead <= 0xefU) {
      width = 3;
      cp = static_cast<char32_t>(lead & 0x0fU);
    } else if (lead >= 0xf0U && lead <= 0xf4U) {
      width = 4;
      cp = static_cast<char32_t>(lead & 0x07U);
    }
    for (std::size_t part = 1; part < width; ++part) {
      const auto continuation = static_cast<std::uint8_t>(
          static_cast<unsigned char>(bytes[byte + part]));
      cp = static_cast<char32_t>((cp << 6U) | (continuation & 0x3fU));
    }
    decoded.push_back(Codepoint{cp, byte, byte + width, index});
    byte += width;
    ++index;
  }
  return decoded;
}

[[nodiscard]] bool ends_with(const std::vector<char32_t>& word,
                             const std::u32string_view suffix) noexcept {
  if (word.size() < suffix.size()) return false;
  return std::equal(suffix.begin(), suffix.end(), word.end() -
                     static_cast<std::ptrdiff_t>(suffix.size()));
}

[[nodiscard]] bool is_hindi_function_word(const std::vector<char32_t>& word) noexcept {
  constexpr std::array<std::u32string_view, 25> words{
    U"है", U"हैं", U"था", U"थी", U"थे", U"थीं", U"और", U"यह", U"वह",
    U"क्या", U"कि", U"में", U"हो", U"हूँ", U"होगा", U"होगी", U"हों",
    U"तुम", U"कैसे", U"जिस", U"जो", U"जहाँ", U"कहाँ", U"क्यों", U"रहा",
  };
  return std::any_of(words.begin(), words.end(), [&word](const auto candidate) {
    return word.size() == candidate.size() &&
           std::equal(word.begin(), word.end(), candidate.begin());
  });
}

[[nodiscard]] bool has_sanskrit_inflection(const std::vector<char32_t>& word) noexcept {
  constexpr std::array<std::u32string_view, 11> endings{
    U"ेन", U"स्य", U"ात्", U"ाम्", U"ेषु", U"ाः", U"ेभ्यः",
    U"ाभ्याम्", U"ेभिः", U"ेषाम्", U"ानि",
  };
  return std::any_of(endings.begin(), endings.end(), [&word](const auto ending) {
    if (ending == U"ेन" && word.size() < 4U) return false;
    return ends_with(word, ending);
  });
}

[[nodiscard]] Result<LanguageTag> classify_language(const std::vector<Codepoint>& codepoints,
                                                    const std::stop_token cancellation) {
  bool sanskrit_signal = false;
  bool hindi_signal = false;
  std::vector<char32_t> word;
  word.reserve(32);
  const auto finish_word = [&]() {
    if (word.empty()) return;
    hindi_signal = hindi_signal || is_hindi_function_word(word);
    sanskrit_signal = sanskrit_signal || has_sanskrit_inflection(word);
    word.clear();
  };

  std::size_t scanned = 0;
  for (const auto& item : codepoints) {
    if ((scanned++ & 0x7fU) == 0U && cancellation.stop_requested()) {
      return std::unexpected(fail(ErrorCode::cancelled, item.byte_begin));
    }
    const auto cp = item.value;
    if (cp == 0x0903U || cp == 0x093dU || is_vedic_accent(cp)) {
      sanskrit_signal = true;
    }
    if (is_unicode_whitespace(cp) || is_punctuation(cp)) {
      finish_word();
    } else {
      word.push_back(cp);
    }
  }
  finish_word();
  if (sanskrit_signal && hindi_signal) return LanguageTag::mixed;
  if (sanskrit_signal) return LanguageTag::sanskrit;
  if (hindi_signal) return LanguageTag::hindi;
  return LanguageTag::undetermined;
}

[[nodiscard]] Result<PhonemeId> consonant_phoneme(const char32_t cp,
                                                  const std::size_t byte_offset) noexcept {
  switch (cp) {
    case U'क': return PhonemeId::ka;
    case U'ख': return PhonemeId::kha;
    case U'ग': return PhonemeId::ga;
    case U'घ': return PhonemeId::gha;
    case U'ङ': return PhonemeId::nga;
    case U'च': return PhonemeId::ca;
    case U'छ': return PhonemeId::cha;
    case U'ज': return PhonemeId::ja;
    case U'झ': return PhonemeId::jha;
    case U'ञ': return PhonemeId::nya;
    case U'ट': return PhonemeId::tta;
    case U'ठ': return PhonemeId::ttha;
    case U'ड': return PhonemeId::dda;
    case U'ढ': return PhonemeId::ddha;
    case U'ण': return PhonemeId::nna;
    case U'त': return PhonemeId::ta;
    case U'थ': return PhonemeId::tha;
    case U'द': return PhonemeId::da;
    case U'ध': return PhonemeId::dha;
    case U'न': return PhonemeId::na;
    case U'प': return PhonemeId::pa;
    case U'फ': return PhonemeId::pha;
    case U'ब': return PhonemeId::ba;
    case U'भ': return PhonemeId::bha;
    case U'म': return PhonemeId::ma;
    case U'य': return PhonemeId::ya;
    case U'र': return PhonemeId::ra;
    case U'ल': return PhonemeId::la;
    case U'व': return PhonemeId::va;
    case U'श': return PhonemeId::sha_palatal;
    case U'ष': return PhonemeId::sha_retroflex;
    case U'स': return PhonemeId::sa;
    case U'ह': return PhonemeId::ha;
    case U'ळ': return PhonemeId::la;
    default: return std::unexpected(fail(ErrorCode::invalid_phonology, byte_offset));
  }
}

[[nodiscard]] Result<PhonemeId> independent_vowel(const char32_t cp,
                                                  const std::size_t byte_offset) noexcept {
  switch (cp) {
    case 0x0904U: case 0x0905U: return PhonemeId::a;
    case 0x0906U: return PhonemeId::aa;
    case 0x0907U: return PhonemeId::i;
    case 0x0908U: return PhonemeId::ii;
    case 0x0909U: return PhonemeId::u;
    case 0x090aU: return PhonemeId::uu;
    case 0x090bU: return PhonemeId::vocalic_r;
    case 0x090cU: case 0x0962U: return PhonemeId::vocalic_l;
    case 0x090dU: case 0x090eU: case 0x090fU: return PhonemeId::e;
    case 0x0910U: return PhonemeId::ai;
    case 0x0911U: case 0x0912U: case 0x0913U: return PhonemeId::o;
    case 0x0914U: return PhonemeId::au;
    case 0x0960U: return PhonemeId::vocalic_rr;
    case 0x0961U: case 0x0963U: return PhonemeId::vocalic_ll;
    default: return std::unexpected(fail(ErrorCode::invalid_phonology, byte_offset));
  }
}

[[nodiscard]] Result<PhonemeId> dependent_vowel(const char32_t cp,
                                                const std::size_t byte_offset) noexcept {
  switch (cp) {
    case 0x093eU: return PhonemeId::aa;
    case 0x093fU: return PhonemeId::i;
    case 0x0940U: return PhonemeId::ii;
    case 0x0941U: return PhonemeId::u;
    case 0x0942U: return PhonemeId::uu;
    case 0x0943U: return PhonemeId::vocalic_r;
    case 0x0944U: return PhonemeId::vocalic_rr;
    case 0x0945U: case 0x0946U: case 0x0947U: return PhonemeId::e;
    case 0x0948U: return PhonemeId::ai;
    case 0x0949U: case 0x094aU: case 0x094bU: return PhonemeId::o;
    case 0x094cU: return PhonemeId::au;
    case 0x0962U: return PhonemeId::vocalic_l;
    case 0x0963U: return PhonemeId::vocalic_ll;
    default: return std::unexpected(fail(ErrorCode::invalid_phonology, byte_offset));
  }
}

[[nodiscard]] constexpr bool is_supported_nukta_letter(const char32_t cp) noexcept {
  return cp == 0x0931U || cp == 0x0932U || (cp >= 0x0958U && cp <= 0x095fU);
}

[[nodiscard]] constexpr bool is_long_pause_character(const char32_t cp) noexcept {
  return cp == U'.' || cp == U'!' || cp == U'?' || cp == 0x0965U;
}

[[nodiscard]] constexpr bool is_word_delimiter(const char32_t cp) noexcept {
  return is_unicode_whitespace(cp) || is_punctuation(cp);
}

[[nodiscard]] Status append_pause_range(PhonologyDocument& document,
                                       const ValidatedSourceText& source,
                                       const std::vector<Codepoint>& codepoints,
                                       const std::size_t begin_index,
                                       const std::size_t end_index,
                                       const PhonemeId pause) {
  if (begin_index >= end_index || end_index > codepoints.size()) {
    return std::unexpected(fail(ErrorCode::invalid_phonology));
  }
  auto span = make_source_span(source, codepoints[begin_index].byte_begin,
                               codepoints[end_index - 1U].byte_end);
  if (!span) return std::unexpected(span.error());
  document.phonemes.push_back(Phoneme{pause, span.value()});
  return {};
}

[[nodiscard]] Status append_grapheme(PhonologyDocument& document,
                                     const ValidatedSourceText& source,
                                     const std::vector<Codepoint>& codepoints,
                                     const std::size_t begin_index,
                                     const std::size_t end_index,
                                     const std::span<const PhonemeId> phones,
                                     const std::size_t vowel_in_phones,
                                     const bool explicit_vowel,
                                     const bool closed_by_nasal_or_breath) {
  if (begin_index >= end_index || end_index > codepoints.size() || phones.empty()) {
    return std::unexpected(fail(ErrorCode::invalid_phonology));
  }
  auto span = make_source_span(source, codepoints[begin_index].byte_begin,
                               codepoints[end_index - 1U].byte_end);
  if (!span) return std::unexpected(span.error());
  const auto phone_begin = document.phonemes.size();
  for (const auto phone : phones) {
    if (!is_valid_phoneme_id(phone)) return std::unexpected(fail(ErrorCode::invalid_phonology));
    document.phonemes.push_back(Phoneme{phone, span.value()});
  }
  const auto phone_end = document.phonemes.size();
  const auto akshara_index = document.aksharas.size();
  document.aksharas.push_back(Akshara{span.value(), {phone_begin, phone_end}});
  if (vowel_in_phones != ValidatedSourceText::kInvalidPosition) {
    if (vowel_in_phones >= phones.size() || !is_vowel(phones[vowel_in_phones])) {
      return std::unexpected(fail(ErrorCode::invalid_phonology, span->byte_begin));
    }
    const bool heavy = is_long_vowel(phones[vowel_in_phones]) || closed_by_nasal_or_breath;
    const auto weight = heavy ? SyllableWeight::heavy :
        (explicit_vowel ? SyllableWeight::light : SyllableWeight::resolved_by_context);
    document.syllables.push_back(Syllable{
      span.value(), {akshara_index, akshara_index + 1U}, {phone_begin, phone_end},
      phone_begin + vowel_in_phones, weight,
    });
  }
  return {};
}

[[nodiscard]] Result<PhonologyDocument> analyze_impl(
    const SourceTextView source_view, const std::stop_token cancellation) {
  if (cancellation.stop_requested()) return std::unexpected(fail(ErrorCode::cancelled));
  auto validated_result = validate_source_text(source_view);
  if (!validated_result) return std::unexpected(validated_result.error());
  auto& validated = validated_result.value();
  auto decoded_result = decode_validated_utf8(validated.bytes(), cancellation);
  if (!decoded_result) return std::unexpected(decoded_result.error());
  const auto& codepoints = decoded_result.value();

  PhonologyDocument document;
  auto language_result = classify_language(codepoints, cancellation);
  if (!language_result) return std::unexpected(language_result.error());
  document.language = language_result.value();
  document.source_byte_length = validated.bytes().size();
  document.source_codepoint_count = validated.info().codepoint_count;
  document.source_fingerprint = validated.info().fingerprint;

  std::size_t i = 0;
  std::size_t previous_syllable_in_word = ValidatedSourceText::kInvalidPosition;
  while (i < codepoints.size()) {
    if ((i & 0x7fU) == 0U && cancellation.stop_requested()) {
      return std::unexpected(fail(ErrorCode::cancelled, codepoints[i].byte_begin));
    }
    const auto cp = codepoints[i].value;
    if (is_unicode_whitespace(cp)) {
      previous_syllable_in_word = ValidatedSourceText::kInvalidPosition;
      const auto pause_begin = i;
      do { ++i; } while (i < codepoints.size() && is_unicode_whitespace(codepoints[i].value));
      if (auto status = append_pause_range(document, validated, codepoints, pause_begin, i,
                                           PhonemeId::short_pause); !status) {
        return std::unexpected(status.error());
      }
      continue;
    }
    if (is_punctuation(cp)) {
      previous_syllable_in_word = ValidatedSourceText::kInvalidPosition;
      const auto pause_begin = i;
      const bool long_pause = is_long_pause_character(cp);
      do { ++i; } while (i < codepoints.size() && is_punctuation(codepoints[i].value) &&
                           is_long_pause_character(codepoints[i].value) == long_pause);
      const auto pause = long_pause ? PhonemeId::long_pause : PhonemeId::short_pause;
      if (auto status = append_pause_range(document, validated, codepoints, pause_begin, i, pause);
          !status) {
        return std::unexpected(status.error());
      }
      continue;
    }
    if (is_devanagari_digit(cp) || is_supported_nukta_letter(cp) ||
        (cp >= 0x0958U && cp <= 0x095fU)) {
      return std::unexpected(fail(ErrorCode::invalid_phonology, codepoints[i].byte_begin));
    }

    const auto grapheme_begin = i;
    std::array<PhonemeId, 96> phone_buffer{};
    std::size_t phone_count = 0;
    std::size_t vowel_position = ValidatedSourceText::kInvalidPosition;
    bool explicit_vowel = false;
    bool terminal_halant = false;
    bool has_conjunct_link = false;
    bool deleted_hindi_final_schwa = false;
    bool final_halant_coda = false;
    bool closed_by_nasal_or_breath = false;

    const auto add_phone = [&](const PhonemeId phone) -> bool {
      if (phone_count >= phone_buffer.size()) return false;
      phone_buffer[phone_count++] = phone;
      return true;
    };

    if (is_devanagari_consonant(cp)) {
      while (i < codepoints.size() && is_devanagari_consonant(codepoints[i].value)) {
        auto consonant = consonant_phoneme(codepoints[i].value, codepoints[i].byte_begin);
        if (!consonant) return std::unexpected(consonant.error());
        if (!add_phone(consonant.value())) {
          return std::unexpected(fail(ErrorCode::resource_limit, codepoints[i].byte_begin));
        }
        ++i;
        if (i < codepoints.size() && codepoints[i].value == 0x093cU) {
          return std::unexpected(fail(ErrorCode::invalid_phonology, codepoints[i].byte_begin));
        }
        if (i < codepoints.size() && codepoints[i].value == 0x094dU) {
          ++i;
          if (i < codepoints.size() && is_devanagari_consonant(codepoints[i].value)) {
            has_conjunct_link = true;
            continue;
          }
          terminal_halant = true;
          break;
        }
        break;
      }
      if (!terminal_halant) {
        if (i < codepoints.size() && is_matra(codepoints[i].value)) {
          auto vowel = dependent_vowel(codepoints[i].value, codepoints[i].byte_begin);
          if (!vowel) return std::unexpected(vowel.error());
          vowel_position = phone_count;
          explicit_vowel = true;
          if (!add_phone(vowel.value())) {
            return std::unexpected(fail(ErrorCode::resource_limit, codepoints[i].byte_begin));
          }
          ++i;
        } else if (document.language == LanguageTag::hindi && !has_conjunct_link &&
                   (i == codepoints.size() || is_word_delimiter(codepoints[i].value))) {
          // Hindi word-final inherent schwa is commonly elided. Keep the final
          // consonant as a coda of the preceding syllable instead of inventing
          // a spoken vowel. Conjunct-final inherent vowels remain context-dependent.
          deleted_hindi_final_schwa = true;
          closed_by_nasal_or_breath = true;
        } else {
          vowel_position = phone_count;
          if (!add_phone(PhonemeId::a)) {
            return std::unexpected(fail(ErrorCode::resource_limit, codepoints[i - 1U].byte_begin));
          }
        }
      } else {
        if (i < codepoints.size() && is_matra(codepoints[i].value)) {
          return std::unexpected(fail(ErrorCode::invalid_phonology, codepoints[i].byte_begin));
        }
        final_halant_coda = i == codepoints.size() || is_word_delimiter(codepoints[i].value);
      }
    } else if (is_independent_vowel(cp)) {
      auto vowel = independent_vowel(cp, codepoints[i].byte_begin);
      if (!vowel) return std::unexpected(vowel.error());
      vowel_position = phone_count;
      explicit_vowel = true;
      if (!add_phone(vowel.value())) {
        return std::unexpected(fail(ErrorCode::resource_limit, codepoints[i].byte_begin));
      }
      ++i;
    } else if (cp == 0x0950U) { // Om: long o with a nasal resonance marker.
      vowel_position = phone_count;
      explicit_vowel = true;
      if (!add_phone(PhonemeId::o) || !add_phone(PhonemeId::anusvara)) {
        return std::unexpected(fail(ErrorCode::resource_limit, codepoints[i].byte_begin));
      }
      closed_by_nasal_or_breath = true;
      ++i;
    } else if (cp == 0x0901U || cp == 0x0902U || cp == 0x0903U || cp == 0x093dU) {
      const auto marker = cp == 0x0901U ? PhonemeId::chandrabindu :
          cp == 0x0902U ? PhonemeId::anusvara :
          cp == 0x0903U ? PhonemeId::visarga : PhonemeId::avagraha;
      if (!add_phone(marker)) {
        return std::unexpected(fail(ErrorCode::resource_limit, codepoints[i].byte_begin));
      }
      closed_by_nasal_or_breath = cp == 0x0902U || cp == 0x0903U;
      ++i;
    } else {
      return std::unexpected(fail(ErrorCode::invalid_phonology, codepoints[i].byte_begin));
    }

    while (i < codepoints.size() &&
           (is_nasal_or_breath_mark(codepoints[i].value) || is_vedic_accent(codepoints[i].value))) {
      const auto mark = codepoints[i].value;
      if (mark == 0x0901U || mark == 0x0902U || mark == 0x0903U) {
        const auto phone = mark == 0x0901U ? PhonemeId::chandrabindu :
            mark == 0x0902U ? PhonemeId::anusvara : PhonemeId::visarga;
        if (!add_phone(phone)) {
          return std::unexpected(fail(ErrorCode::resource_limit, codepoints[i].byte_begin));
        }
        if (mark == 0x0902U || mark == 0x0903U) closed_by_nasal_or_breath = true;
      }
      ++i; // Vedic accent marks are retained in the span; prosodic interpretation is separate.
    }

    if (phone_count == 0) {
      return std::unexpected(fail(ErrorCode::invalid_phonology,
                                  codepoints[grapheme_begin].byte_begin));
    }
    if (auto status = append_grapheme(document, validated, codepoints, grapheme_begin, i,
          std::span<const PhonemeId>{phone_buffer.data(), phone_count}, vowel_position,
          explicit_vowel, closed_by_nasal_or_breath); !status) {
      return std::unexpected(status.error());
    }
    if (vowel_position != ValidatedSourceText::kInvalidPosition) {
      previous_syllable_in_word = document.syllables.size() - 1U;
    } else if ((deleted_hindi_final_schwa || final_halant_coda) &&
               previous_syllable_in_word != ValidatedSourceText::kInvalidPosition) {
      auto& preceding_syllable = document.syllables[previous_syllable_in_word];
      const auto& coda_akshara = document.aksharas.back();
      preceding_syllable.source.byte_end = coda_akshara.source.byte_end;
      preceding_syllable.source.codepoint_end = coda_akshara.source.codepoint_end;
      preceding_syllable.aksharas.end = document.aksharas.size();
      preceding_syllable.phonemes.end = document.phonemes.size();
      preceding_syllable.weight = SyllableWeight::heavy;
    }
  }

  if (document.syllables.empty()) {
    return std::unexpected(fail(ErrorCode::invalid_phonology));
  }
  if (auto status = validate_phonology(document, validated); !status) {
    return std::unexpected(status.error());
  }
  return document;
}

} // namespace

// Linkable entry point for the future tts.cpp session orchestrator.
// The declaration belongs in the internal contract header when that file is
// next audited/updated; no hidden caller or implicit integration is assumed.
[[nodiscard]] Result<PhonologyDocument> analyze_sanskrit_hindi(
    const SourceTextView source, const std::stop_token cancellation) {
  try {
    return analyze_impl(source, cancellation);
  } catch (const std::bad_alloc&) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  }
}

} // namespace swar::detail