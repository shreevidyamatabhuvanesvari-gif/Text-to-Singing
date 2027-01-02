#pragma once
// PURE-PRODUCTION-LEVEL-5
// Internal C++23 contracts for the local Sanskrit/Hindi text-to-singing engine.
// This header defines validated data boundaries; it does not itself synthesize audio.

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <expected>
#include <limits>
#include <span>
#include <stop_token>
#include <string_view>
#include <utility>
#include <vector>
#include <new>

namespace swar::detail {

inline constexpr std::uint32_t kInternalContractVersion = 1;
inline constexpr std::size_t kMaxInputBytes = 1U << 20;
inline constexpr std::uint32_t kMinSampleRate = 8'000;
inline constexpr std::uint32_t kMaxSampleRate = 96'000;
inline constexpr std::uint32_t kMaxPcmChunkFrames = 8'192;
inline constexpr std::uint32_t kMaxNoteDurationSeconds = 20;
inline constexpr std::uint32_t kMinTempoBpm = 20;
inline constexpr std::uint32_t kMaxTempoBpm = 300;
inline constexpr std::uint32_t kMinPitchMilliHz = 40'000;
inline constexpr std::uint32_t kMaxPitchMilliHz = 2'000'000;
inline constexpr std::size_t kNoByteOffset = std::numeric_limits<std::size_t>::max();

enum class ErrorCode : std::uint16_t {
  invalid_argument, empty_input, input_too_large, embedded_nul, invalid_utf8,
  invalid_source_span, source_mismatch, invalid_phonology, invalid_singing_plan,
  invalid_voice_bank, missing_phoneme_coverage, invalid_pcm_format, invalid_pcm_chunk,
  non_finite_pcm, pcm_out_of_range, non_contiguous_pcm, sink_failure, cancelled,
  resource_limit, not_ready, planner_failure,
};

struct Error final {
  ErrorCode code{ErrorCode::invalid_argument};
  std::size_t byte_offset{kNoByteOffset};
};

template <class T>
using Result = std::expected<T, Error>;
using Status = std::expected<void, Error>;

[[nodiscard]] inline Error fail(const ErrorCode code,
                                const std::size_t offset = kNoByteOffset) noexcept {
  return Error{code, offset};
}

struct SourceTextView final {
  // The session owner retains these exact bytes unchanged through every output event.
  std::string_view utf8;
};

struct Utf8Info final {
  std::size_t codepoint_count{};
  std::uint64_t fingerprint{}; // FNV-1a identity check, not a security hash.
};

[[nodiscard]] inline std::uint64_t source_fingerprint(const std::string_view bytes) noexcept {
  std::uint64_t hash = 14695981039346656037ULL;
  for (const char raw_byte : bytes) {
    const auto byte = static_cast<std::uint8_t>(static_cast<unsigned char>(raw_byte));
    hash ^= byte;
    hash *= 1099511628211ULL;
  }
  return hash;
}

class ValidatedSourceText final {
 public:
  ValidatedSourceText(const ValidatedSourceText&) = delete;
  ValidatedSourceText& operator=(const ValidatedSourceText&) = delete;
  ValidatedSourceText(ValidatedSourceText&&) noexcept = default;
  ValidatedSourceText& operator=(ValidatedSourceText&&) noexcept = default;

  [[nodiscard]] std::string_view bytes() const noexcept { return bytes_; }
  [[nodiscard]] const Utf8Info& info() const noexcept { return info_; }

  [[nodiscard]] std::uint32_t codepoint_at_byte(const std::size_t offset) const noexcept {
    if (offset >= codepoint_by_byte_.size()) return kInvalidPosition;
    return codepoint_by_byte_[offset];
  }

  [[nodiscard]] std::uint32_t line_at_byte(const std::size_t offset) const noexcept {
    if (offset > bytes_.size() || line_starts_.empty()) return 0;
    const auto it = std::upper_bound(line_starts_.begin(), line_starts_.end(),
                                     static_cast<std::uint32_t>(offset));
    return static_cast<std::uint32_t>(std::distance(line_starts_.begin(), it));
  }

  static constexpr std::uint32_t kInvalidPosition = std::numeric_limits<std::uint32_t>::max();

 private:
  friend Result<ValidatedSourceText> validate_source_text(SourceTextView source);

  ValidatedSourceText(std::string_view bytes, Utf8Info info,
                      std::vector<std::uint32_t> codepoint_by_byte,
                      std::vector<std::uint32_t> line_starts) noexcept
      : bytes_(bytes), info_(info), codepoint_by_byte_(std::move(codepoint_by_byte)),
        line_starts_(std::move(line_starts)) {}

  std::string_view bytes_;
  Utf8Info info_;
  std::vector<std::uint32_t> codepoint_by_byte_;
  std::vector<std::uint32_t> line_starts_;
};

[[nodiscard]] inline Result<ValidatedSourceText> validate_source_text(
    const SourceTextView source) {
  const auto bytes = source.utf8;
  if (bytes.empty()) return std::unexpected(fail(ErrorCode::empty_input));
  if (bytes.size() > kMaxInputBytes) return std::unexpected(fail(ErrorCode::input_too_large));

  try {
    std::vector<std::uint32_t> codepoint_by_byte(
        bytes.size() + 1U, ValidatedSourceText::kInvalidPosition);
    std::size_t count = 0;
    for (std::size_t i = 0; i < bytes.size();) {
      const auto lead = static_cast<std::uint8_t>(static_cast<unsigned char>(bytes[i]));
      if (lead == 0U) return std::unexpected(fail(ErrorCode::embedded_nul, i));
      std::size_t width = 0;
      std::uint32_t codepoint = 0;
      if (lead <= 0x7fU) {
        width = 1;
        codepoint = lead;
      } else if (lead >= 0xc2U && lead <= 0xdfU) {
        width = 2;
        codepoint = lead & 0x1fU;
      } else if (lead >= 0xe0U && lead <= 0xefU) {
        width = 3;
        codepoint = lead & 0x0fU;
      } else if (lead >= 0xf0U && lead <= 0xf4U) {
        width = 4;
        codepoint = lead & 0x07U;
      } else {
        return std::unexpected(fail(ErrorCode::invalid_utf8, i));
      }
      if (i + width > bytes.size()) return std::unexpected(fail(ErrorCode::invalid_utf8, i));
      codepoint_by_byte[i] = static_cast<std::uint32_t>(count);
      for (std::size_t j = 1; j < width; ++j) {
        const auto continuation = static_cast<std::uint8_t>(static_cast<unsigned char>(bytes[i + j]));
        if ((continuation & 0xc0U) != 0x80U) {
          return std::unexpected(fail(ErrorCode::invalid_utf8, i + j));
        }
        if (j == 1U) {
          if ((lead == 0xe0U && continuation < 0xa0U) ||
              (lead == 0xedU && continuation > 0x9fU) ||
              (lead == 0xf0U && continuation < 0x90U) ||
              (lead == 0xf4U && continuation > 0x8fU)) {
            return std::unexpected(fail(ErrorCode::invalid_utf8, i));
          }
        }
        codepoint = (codepoint << 6U) | (continuation & 0x3fU);
      }
      if (codepoint > 0x10ffffU || (codepoint >= 0xd800U && codepoint <= 0xdfffU)) {
        return std::unexpected(fail(ErrorCode::invalid_utf8, i));
      }
      i += width;
      ++count;
      codepoint_by_byte[i] = static_cast<std::uint32_t>(count);
    }

    std::vector<std::uint32_t> line_starts;
    line_starts.reserve(1U + static_cast<std::size_t>(std::count(bytes.begin(), bytes.end(), '\n')) +
                        static_cast<std::size_t>(std::count(bytes.begin(), bytes.end(), '\r')));
    line_starts.push_back(0U);
    for (std::size_t i = 0; i < bytes.size(); ++i) {
      if (bytes[i] == '\r') {
        if (i + 1U < bytes.size() && bytes[i + 1U] == '\n') ++i;
        line_starts.push_back(static_cast<std::uint32_t>(i + 1U));
      } else if (bytes[i] == '\n') {
        line_starts.push_back(static_cast<std::uint32_t>(i + 1U));
      }
    }
    const Utf8Info info{count, source_fingerprint(bytes)};
    return ValidatedSourceText{bytes, info, std::move(codepoint_by_byte), std::move(line_starts)};
  } catch (const std::bad_alloc&) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  }
}

struct SourceSpan final {
  std::size_t byte_begin{};
  std::size_t byte_end{};
  std::size_t codepoint_begin{};
  std::size_t codepoint_end{};
  std::uint32_t line_number{1};
  std::uint64_t source_fingerprint{};
};

[[nodiscard]] inline Result<SourceSpan> make_source_span(
    const ValidatedSourceText& source, const std::size_t byte_begin,
    const std::size_t byte_end) noexcept {
  if (byte_begin >= byte_end || byte_end > source.bytes().size()) {
    return std::unexpected(fail(ErrorCode::invalid_source_span, byte_begin));
  }
  const auto cp_begin = source.codepoint_at_byte(byte_begin);
  const auto cp_end = source.codepoint_at_byte(byte_end);
  const auto line = source.line_at_byte(byte_begin);
  if (cp_begin == ValidatedSourceText::kInvalidPosition ||
      cp_end == ValidatedSourceText::kInvalidPosition || cp_begin >= cp_end || line == 0U) {
    return std::unexpected(fail(ErrorCode::invalid_source_span, byte_begin));
  }
  return SourceSpan{byte_begin, byte_end, cp_begin, cp_end, line, source.info().fingerprint};
}

[[nodiscard]] inline Status validate_source_span(
    const SourceSpan span, const ValidatedSourceText& source) noexcept {
  if (span.byte_begin >= span.byte_end || span.byte_end > source.bytes().size()) {
    return std::unexpected(fail(ErrorCode::invalid_source_span, span.byte_begin));
  }
  const auto cp_begin = source.codepoint_at_byte(span.byte_begin);
  const auto cp_end = source.codepoint_at_byte(span.byte_end);
  if (cp_begin == ValidatedSourceText::kInvalidPosition ||
      cp_end == ValidatedSourceText::kInvalidPosition ||
      span.codepoint_begin != cp_begin || span.codepoint_end != cp_end ||
      span.line_number != source.line_at_byte(span.byte_begin) ||
      span.source_fingerprint != source.info().fingerprint) {
    return std::unexpected(fail(ErrorCode::invalid_source_span, span.byte_begin));
  }
  return {};
}

enum class LanguageTag : std::uint8_t { sanskrit, hindi, mixed, undetermined };
enum class PhonemeId : std::uint16_t {
  a, aa, i, ii, u, uu, vocalic_r, vocalic_rr, vocalic_l, vocalic_ll, e, ai, o, au,
  ka, kha, ga, gha, nga, ca, cha, ja, jha, nya,
  tta, ttha, dda, ddha, nna, ta, tha, da, dha, na,
  pa, pha, ba, bha, ma, ya, ra, la, va,
  sha_retroflex, sha_palatal, sa, ha,
  anusvara, visarga, chandrabindu, avagraha, short_pause, long_pause,
};

enum class PhonemeKind : std::uint8_t {
  vowel, consonant, nasal_marker, breath_marker, pause, orthographic_marker
};

[[nodiscard]] inline bool is_valid_phoneme_id(const PhonemeId id) noexcept {
  return static_cast<std::uint16_t>(id) <= static_cast<std::uint16_t>(PhonemeId::long_pause);
}
[[nodiscard]] inline bool is_vowel(const PhonemeId id) noexcept {
  return static_cast<std::uint16_t>(id) <= static_cast<std::uint16_t>(PhonemeId::au);
}
[[nodiscard]] inline PhonemeKind phoneme_kind(const PhonemeId id) noexcept {
  if (is_vowel(id)) return PhonemeKind::vowel;
  if (id == PhonemeId::anusvara || id == PhonemeId::chandrabindu) return PhonemeKind::nasal_marker;
  if (id == PhonemeId::visarga) return PhonemeKind::breath_marker;
  if (id == PhonemeId::short_pause || id == PhonemeId::long_pause) return PhonemeKind::pause;
  if (id == PhonemeId::avagraha) return PhonemeKind::orthographic_marker;
  return PhonemeKind::consonant;
}

struct Phoneme final { PhonemeId id{PhonemeId::a}; SourceSpan source; };
struct IndexRange final { std::size_t begin{}; std::size_t end{}; };
struct Akshara final { SourceSpan source; IndexRange phonemes; };
enum class SyllableWeight : std::uint8_t { light, heavy, resolved_by_context };
struct Syllable final {
  SourceSpan source;
  IndexRange aksharas;
  IndexRange phonemes;
  std::size_t nucleus_phoneme{};
  SyllableWeight weight{SyllableWeight::resolved_by_context};
};

struct PhonologyDocument final {
  LanguageTag language{LanguageTag::undetermined};
  std::size_t source_byte_length{};
  std::size_t source_codepoint_count{};
  std::uint64_t source_fingerprint{};
  std::vector<Phoneme> phonemes;
  std::vector<Akshara> aksharas;
  std::vector<Syllable> syllables;
};

[[nodiscard]] inline bool valid_range(const IndexRange range,
                                      const std::size_t size) noexcept {
  return range.begin < range.end && range.end <= size;
}

[[nodiscard]] inline Status validate_phonology(const PhonologyDocument& document,
                                               const ValidatedSourceText& source) noexcept {
  if (document.source_byte_length != source.bytes().size() ||
      document.source_codepoint_count != source.info().codepoint_count ||
      document.source_fingerprint != source.info().fingerprint) {
    return std::unexpected(fail(ErrorCode::source_mismatch));
  }
  switch (document.language) {
    case LanguageTag::sanskrit:
    case LanguageTag::hindi:
    case LanguageTag::mixed:
    case LanguageTag::undetermined:
      break;
    default:
      return std::unexpected(fail(ErrorCode::invalid_phonology));
  }
  if (document.phonemes.empty() || document.aksharas.empty() || document.syllables.empty()) {
    return std::unexpected(fail(ErrorCode::invalid_phonology));
  }
  for (const auto& phone : document.phonemes) {
    if (!is_valid_phoneme_id(phone.id)) return std::unexpected(fail(ErrorCode::invalid_phonology));
    if (auto span_status = validate_source_span(phone.source, source); !span_status) return span_status;
  }
  for (const auto& akshara : document.aksharas) {
    if (auto span_status = validate_source_span(akshara.source, source); !span_status) return span_status;
    if (!valid_range(akshara.phonemes, document.phonemes.size())) {
      return std::unexpected(fail(ErrorCode::invalid_phonology, akshara.source.byte_begin));
    }
    for (std::size_t i = akshara.phonemes.begin; i < akshara.phonemes.end; ++i) {
      const auto& phone_span = document.phonemes[i].source;
      if (phone_span.byte_begin < akshara.source.byte_begin ||
          phone_span.byte_end > akshara.source.byte_end) {
        return std::unexpected(fail(ErrorCode::invalid_phonology, phone_span.byte_begin));
      }
    }
  }
  std::size_t previous_syllable_end = 0;
  for (const auto& syllable : document.syllables) {
    if (auto span_status = validate_source_span(syllable.source, source); !span_status) return span_status;
    if (!valid_range(syllable.aksharas, document.aksharas.size()) ||
        !valid_range(syllable.phonemes, document.phonemes.size()) ||
        (syllable.weight != SyllableWeight::light && syllable.weight != SyllableWeight::heavy &&
         syllable.weight != SyllableWeight::resolved_by_context) ||
        syllable.nucleus_phoneme < syllable.phonemes.begin ||
        syllable.nucleus_phoneme >= syllable.phonemes.end ||
        !is_vowel(document.phonemes[syllable.nucleus_phoneme].id) ||
        syllable.phonemes.begin < previous_syllable_end) {
      return std::unexpected(fail(ErrorCode::invalid_phonology, syllable.source.byte_begin));
    }
    previous_syllable_end = syllable.phonemes.end;
    for (std::size_t i = syllable.aksharas.begin; i < syllable.aksharas.end; ++i) {
      const auto& akshara_span = document.aksharas[i].source;
      if (akshara_span.byte_begin < syllable.source.byte_begin ||
          akshara_span.byte_end > syllable.source.byte_end) {
        return std::unexpected(fail(ErrorCode::invalid_phonology, akshara_span.byte_begin));
      }
    }
    for (std::size_t i = syllable.phonemes.begin; i < syllable.phonemes.end; ++i) {
      const auto& phone_span = document.phonemes[i].source;
      if (phone_span.byte_begin < syllable.source.byte_begin ||
          phone_span.byte_end > syllable.source.byte_end) {
        return std::unexpected(fail(ErrorCode::invalid_phonology, phone_span.byte_begin));
      }
    }
    const auto& nucleus_span = document.phonemes[syllable.nucleus_phoneme].source;
    if (nucleus_span.byte_begin < syllable.source.byte_begin ||
        nucleus_span.byte_end > syllable.source.byte_end) {
      return std::unexpected(fail(ErrorCode::invalid_phonology, nucleus_span.byte_begin));
    }
  }
  return {};
}

// Public callable entry point for the in-process Sanskrit/Hindi phonology module.
// The caller retains source.utf8 bytes unchanged for the complete analysis/session lifetime.
// Cancellation is cooperative and reported as ErrorCode::cancelled.
[[nodiscard]] Result<PhonologyDocument> analyze_sanskrit_hindi(
    SourceTextView source, std::stop_token cancellation);

enum class Swara : std::uint8_t { sa, re, ga, ma, pa, dha, ni };
enum class Laya : std::uint8_t { vilambit, madhya, drut };

struct SingingOptions final {
  std::uint32_t tempo_bpm{72};
  std::uint32_t tonic_millihz{240'000};
  Laya laya{Laya::madhya};
  bool a_cappella{true};
};

[[nodiscard]] inline Status validate_singing_options(const SingingOptions& options) noexcept {
  if (options.tempo_bpm < kMinTempoBpm || options.tempo_bpm > kMaxTempoBpm ||
      options.tonic_millihz < kMinPitchMilliHz || options.tonic_millihz > 1'000'000U ||
      (options.laya != Laya::vilambit && options.laya != Laya::madhya &&
       options.laya != Laya::drut) || !options.a_cappella) {
    return std::unexpected(fail(ErrorCode::invalid_argument));
  }
  return {};
}

struct NoteEvent final {
  Swara swara{Swara::sa};
  std::int8_t octave{};
  std::uint32_t frequency_millihz{};
  std::uint32_t duration_frames{};
  std::size_t syllable_index{};
};

struct SingingPlan final {
  std::uint32_t sample_rate{kMinSampleRate};
  std::uint32_t tempo_bpm{72};
  std::uint32_t tonic_millihz{240'000};
  Laya laya{Laya::madhya};
  bool a_cappella{true};
  std::size_t source_byte_length{};
  std::uint64_t source_fingerprint{};
  std::vector<NoteEvent> events;
};

// Validated hand-off from immutable source analysis to melodic planning.
// The phonology document is retained for later source-mapped synthesis.
struct PlannedSinging final {
  PhonologyDocument phonology;
  SingingPlan plan;
};

[[nodiscard]] inline Status validate_singing_plan(const SingingPlan& plan,
                                                  const PhonologyDocument& phonology) noexcept {
  if (plan.sample_rate < kMinSampleRate || plan.sample_rate > kMaxSampleRate ||
      plan.tempo_bpm < kMinTempoBpm || plan.tempo_bpm > kMaxTempoBpm ||
      plan.tonic_millihz < kMinPitchMilliHz || plan.tonic_millihz > 1'000'000U ||
      !plan.a_cappella ||
      plan.source_byte_length != phonology.source_byte_length ||
      plan.source_fingerprint != phonology.source_fingerprint || plan.events.empty()) {
    return std::unexpected(fail(ErrorCode::invalid_singing_plan));
  }
  std::size_t expected_syllable = 0;
  bool first_event = true;
  std::uint64_t total_frames = 0;
  for (const auto& event : plan.events) {
    const auto swara_value = static_cast<std::uint8_t>(event.swara);
    if (swara_value > static_cast<std::uint8_t>(Swara::ni) || event.octave < -2 || event.octave > 2 ||
        event.syllable_index >= phonology.syllables.size() ||
        event.frequency_millihz < kMinPitchMilliHz || event.frequency_millihz > kMaxPitchMilliHz ||
        event.duration_frames == 0 ||
        event.duration_frames > plan.sample_rate * kMaxNoteDurationSeconds ||
        (first_event && event.syllable_index != 0) ||
        event.syllable_index < expected_syllable || event.syllable_index > expected_syllable + 1U) {
      return std::unexpected(fail(ErrorCode::invalid_singing_plan));
    }
    first_event = false;
    expected_syllable = event.syllable_index;
    const auto duration_frames = static_cast<std::uint64_t>(event.duration_frames);
    if (duration_frames > std::numeric_limits<std::uint64_t>::max() - total_frames) {
      return std::unexpected(fail(ErrorCode::resource_limit));
    }
    total_frames += duration_frames;
    if (total_frames > static_cast<std::uint64_t>(plan.sample_rate) * 60U * 60U * 2U) {
      return std::unexpected(fail(ErrorCode::resource_limit));
    }
  }
  if (expected_syllable + 1U != phonology.syllables.size()) {
    return std::unexpected(fail(ErrorCode::invalid_singing_plan));
  }
  if (plan.laya != Laya::vilambit && plan.laya != Laya::madhya && plan.laya != Laya::drut) {
    return std::unexpected(fail(ErrorCode::invalid_singing_plan));
  }
  return {};
}

enum class VoiceCharacter : std::uint8_t { female_singing, other };
enum class VoiceAssetFormat : std::uint8_t { pcm_s16le, pcm_f32le, wav_container, model_weights };

struct LocalVoiceBankView final {
  std::string_view id;
  std::string_view version;
  std::string_view source_provenance;
  std::string_view consent_reference;
  std::string_view sha256_hex;
  VoiceCharacter character{VoiceCharacter::other};
  VoiceAssetFormat format{VoiceAssetFormat::model_weights};
  std::uint32_t sample_rate{};
  std::uint8_t channels{1};
  std::span<const std::byte> bytes;
  std::span<const PhonemeId> covered_phonemes;
  bool checksum_verified{};
  bool usage_authorized{};
};

[[nodiscard]] inline bool has_phoneme(const std::span<const PhonemeId> coverage,
                                      const PhonemeId id) noexcept {
  return std::find(coverage.begin(), coverage.end(), id) != coverage.end();
}

[[nodiscard]] inline Status validate_voice_bank(const LocalVoiceBankView& voice,
                                                const PhonologyDocument& phonology) noexcept {
  const auto is_hex = [](const char value) noexcept {
    return (value >= '0' && value <= '9') || (value >= 'a' && value <= 'f') ||
           (value >= 'A' && value <= 'F');
  };
  if (voice.id.empty() || voice.version.empty() || voice.source_provenance.empty() ||
      voice.consent_reference.empty() || voice.sha256_hex.size() != 64 ||
      !std::all_of(voice.sha256_hex.begin(), voice.sha256_hex.end(), is_hex) ||
      voice.character != VoiceCharacter::female_singing ||
      (voice.format != VoiceAssetFormat::pcm_s16le && voice.format != VoiceAssetFormat::pcm_f32le &&
       voice.format != VoiceAssetFormat::wav_container && voice.format != VoiceAssetFormat::model_weights) ||
      voice.channels == 0U || voice.channels > 2U ||
      voice.sample_rate < kMinSampleRate || voice.sample_rate > kMaxSampleRate ||
      voice.bytes.empty() || voice.covered_phonemes.empty() ||
      !voice.checksum_verified || !voice.usage_authorized) {
    return std::unexpected(fail(ErrorCode::invalid_voice_bank));
  }
  for (const auto& phone : phonology.phonemes) {
    if (phone.id == PhonemeId::short_pause || phone.id == PhonemeId::long_pause) continue;
    if (!has_phoneme(voice.covered_phonemes, phone.id)) {
      return std::unexpected(fail(ErrorCode::missing_phoneme_coverage, phone.source.byte_begin));
    }
  }
  return {};
}

struct PcmFormat final {
  std::uint32_t sample_rate{kMinSampleRate};
  std::uint8_t channels{1};
};

struct PcmChunkView final {
  PcmFormat format;
  std::uint64_t first_frame{};
  std::uint32_t frame_count{};
  std::span<const float> samples;
  SourceSpan source;
};

[[nodiscard]] inline Status validate_pcm_chunk(const PcmChunkView& chunk,
                                               const ValidatedSourceText& source) noexcept {
  if (chunk.format.sample_rate < kMinSampleRate || chunk.format.sample_rate > kMaxSampleRate ||
      chunk.format.channels != 1U) {
    return std::unexpected(fail(ErrorCode::invalid_pcm_format));
  }
  if (chunk.frame_count == 0 || chunk.frame_count > kMaxPcmChunkFrames ||
      chunk.samples.size() != static_cast<std::size_t>(chunk.frame_count) * chunk.format.channels) {
    return std::unexpected(fail(ErrorCode::invalid_pcm_chunk));
  }
  if (auto span_status = validate_source_span(chunk.source, source); !span_status) return span_status;
  for (std::size_t i = 0; i < chunk.samples.size(); ++i) {
    const float sample = chunk.samples[i];
    if (!std::isfinite(sample)) return std::unexpected(fail(ErrorCode::non_finite_pcm));
    if (sample < -1.0F || sample > 1.0F) return std::unexpected(fail(ErrorCode::pcm_out_of_range));
  }
  return {};
}

class IPcmChunkSink {
 public:
  virtual ~IPcmChunkSink() = default;
  // Synchronous consumer; implementations may not retain this view after return.
  [[nodiscard]] virtual Status write(const PcmChunkView& chunk) noexcept = 0;
};

class PcmFanoutSink final : public IPcmChunkSink {
 public:
  PcmFanoutSink(IPcmChunkSink& playback, IPcmChunkSink& mp3_encoder,
                const ValidatedSourceText& source) noexcept
      : playback_(playback), mp3_encoder_(mp3_encoder), source_(source) {}

  [[nodiscard]] Status write(const PcmChunkView& chunk) noexcept override {
    if (failed_ || &playback_ == &mp3_encoder_) {
      failed_ = true;
      return std::unexpected(fail(ErrorCode::sink_failure));
    }
    if (auto validation = validate_pcm_chunk(chunk, source_); !validation) {
      failed_ = true;
      return validation;
    }
    if (chunk.first_frame != next_frame_) {
      failed_ = true;
      return std::unexpected(fail(ErrorCode::non_contiguous_pcm));
    }
    if (chunk.frame_count > std::numeric_limits<std::uint64_t>::max() - next_frame_) {
      failed_ = true;
      return std::unexpected(fail(ErrorCode::resource_limit));
    }
    if (auto result = playback_.write(chunk); !result) {
      failed_ = true;
      return std::unexpected(result.error());
    }
    if (auto result = mp3_encoder_.write(chunk); !result) {
      failed_ = true;
      return std::unexpected(result.error());
    }
    next_frame_ += chunk.frame_count;
    return {};
  }

  [[nodiscard]] std::uint64_t frames_written() const noexcept { return next_frame_; }
  [[nodiscard]] bool failed() const noexcept { return failed_; }

 private:
  IPcmChunkSink& playback_;
  IPcmChunkSink& mp3_encoder_;
  const ValidatedSourceText& source_;
  std::uint64_t next_frame_{};
  bool failed_{};
};

class IPhonologyAnalyzer {
 public:
  virtual ~IPhonologyAnalyzer() = default;
  [[nodiscard]] virtual Result<PhonologyDocument> analyze(
      SourceTextView source, std::stop_token cancellation) const = 0;
};

class ISingingPlanner {
 public:
  virtual ~ISingingPlanner() = default;
  [[nodiscard]] virtual Result<SingingPlan> create_plan(
      const PhonologyDocument& phonology, const SingingOptions& options,
      std::stop_token cancellation) const = 0;
};

// Deterministic melodic planner for analyzed Sanskrit/Hindi akshara and syllable data.
// Creates source-mapped swara/register/timing events; it is not a vocal synthesizer.
class SanskritHindiMelodyPlanner final : public ISingingPlanner {
 public:
  [[nodiscard]] Result<SingingPlan> create_plan(
      const PhonologyDocument& phonology, const SingingOptions& options,
      std::stop_token cancellation) const override;
};

// Analyze exact source bytes and pass the validated document to the planner.
// Planner exceptions are contained as ErrorCode::planner_failure.
[[nodiscard]] Result<PlannedSinging> prepare_singing_plan(
    SourceTextView source, const SingingOptions& options,
    const ISingingPlanner& planner, std::stop_token cancellation = {});

class IVocalSynthesizer {
 public:
  virtual ~IVocalSynthesizer() = default;
  [[nodiscard]] virtual Status render(
      const SingingPlan& plan, const LocalVoiceBankView& voice,
      IPcmChunkSink& pcm_sink, std::stop_token cancellation) const = 0;
};

} // namespace swar::detail
