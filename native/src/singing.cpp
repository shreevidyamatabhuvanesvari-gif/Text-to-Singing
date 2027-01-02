// PURE-PRODUCTION-LEVEL-5
// Source-mapped Sanskrit/Hindi melodic planning.
// Produces swara, register and timing events; vocal rendering is a separate stage.

#include <swar/engine_internal.hpp>

#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <new>
#include <stop_token>
#include <vector>

namespace swar::detail {
namespace {

inline constexpr std::size_t kMaximumSingingEvents = 40'000;
inline constexpr std::uint32_t kPlannerSampleRate = 48'000;

struct JustRatio final {
  std::uint32_t numerator;
  std::uint32_t denominator;
};

inline constexpr std::array<JustRatio, 7> kSwaraRatios{{
  {1, 1}, {9, 8}, {5, 4}, {4, 3}, {3, 2}, {5, 3}, {15, 8},
}};

inline constexpr std::array<std::array<std::uint8_t, 8>, 3> kPhraseMotifs{{
  {{0, 1, 2, 4, 3, 2, 1, 0}},
  {{0, 2, 1, 3, 4, 5, 4, 2}},
  {{0, 1, 3, 2, 4, 6, 5, 0}},
}};

[[nodiscard]] constexpr bool is_long_pause(const PhonemeId id) noexcept {
  return id == PhonemeId::long_pause;
}

[[nodiscard]] constexpr double laya_beats(const Laya laya) noexcept {
  switch (laya) {
    case Laya::vilambit: return 2.0;
    case Laya::madhya: return 1.0;
    case Laya::drut: return 0.5;
  }
  return 0.0;
}

[[nodiscard]] constexpr double syllable_beats(const SyllableWeight weight) noexcept {
  switch (weight) {
    case SyllableWeight::light: return 1.0;
    case SyllableWeight::heavy: return 2.0;
    case SyllableWeight::resolved_by_context: return 1.25;
  }
  return 0.0;
}

[[nodiscard]] Result<std::uint32_t> pitch_for(const std::uint32_t tonic_millihz,
                                              const std::uint8_t degree,
                                              std::int8_t& selected_octave) noexcept {
  if (degree >= kSwaraRatios.size()) {
    return std::unexpected(fail(ErrorCode::invalid_singing_plan));
  }
  const auto ratio = kSwaraRatios[degree];
  const auto scaled = static_cast<std::uint64_t>(tonic_millihz) * ratio.numerator;
  const auto base = scaled / ratio.denominator;
  if (base == 0U) return std::unexpected(fail(ErrorCode::invalid_singing_plan));

  selected_octave = degree >= 5U ? 1 : 0;
  std::uint64_t frequency = base;
  if (selected_octave > 0) frequency *= 2U;
  while (frequency > kMaxPitchMilliHz && selected_octave > -2) {
    frequency /= 2U;
    --selected_octave;
  }
  while (frequency < kMinPitchMilliHz && selected_octave < 2) {
    frequency *= 2U;
    ++selected_octave;
  }
  if (frequency < kMinPitchMilliHz || frequency > kMaxPitchMilliHz ||
      frequency > std::numeric_limits<std::uint32_t>::max()) {
    return std::unexpected(fail(ErrorCode::invalid_singing_plan));
  }
  return static_cast<std::uint32_t>(frequency);
}

[[nodiscard]] Result<std::uint32_t> duration_frames_for(
    const std::uint32_t sample_rate, const std::uint32_t tempo_bpm,
    const Laya laya, const SyllableWeight weight) noexcept {
  const auto beat_count = laya_beats(laya) * syllable_beats(weight);
  if (beat_count <= 0.0 || tempo_bpm == 0U) {
    return std::unexpected(fail(ErrorCode::invalid_singing_plan));
  }
  const double seconds = (60.0 / static_cast<double>(tempo_bpm)) * beat_count;
  if (!std::isfinite(seconds) || seconds <= 0.0 ||
      seconds > static_cast<double>(kMaxNoteDurationSeconds)) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  }
  const double frames = seconds * static_cast<double>(sample_rate);
  if (!std::isfinite(frames) || frames < 1.0 ||
      frames > static_cast<double>(std::numeric_limits<std::uint32_t>::max())) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  }
  const auto rounded = static_cast<std::uint64_t>(std::llround(frames));
  if (rounded == 0U ||
      rounded > static_cast<std::uint64_t>(sample_rate) * kMaxNoteDurationSeconds) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  }
  return static_cast<std::uint32_t>(rounded);
}

[[nodiscard]] bool begins_new_phrase(const PhonologyDocument& phonology,
                                     const std::size_t previous_end,
                                     const std::size_t current_begin) noexcept {
  if (previous_end > current_begin || current_begin > phonology.phonemes.size()) return false;
  for (std::size_t index = previous_end; index < current_begin; ++index) {
    if (is_long_pause(phonology.phonemes[index].id)) return true;
  }
  return false;
}

} // namespace

[[nodiscard]] Result<SingingPlan> SanskritHindiMelodyPlanner::create_plan(
    const PhonologyDocument& phonology, const SingingOptions& options,
    const std::stop_token cancellation) const {
  if (cancellation.stop_requested()) return std::unexpected(fail(ErrorCode::cancelled));
  if (auto status = validate_singing_options(options); !status) {
    return std::unexpected(status.error());
  }
  if (phonology.source_byte_length == 0U || phonology.source_fingerprint == 0U ||
      phonology.syllables.empty() || phonology.phonemes.empty()) {
    return std::unexpected(fail(ErrorCode::invalid_phonology));
  }
  if (phonology.syllables.size() > kMaximumSingingEvents) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  }

  try {
    SingingPlan plan;
    plan.sample_rate = kPlannerSampleRate;
    plan.tempo_bpm = options.tempo_bpm;
    plan.tonic_millihz = options.tonic_millihz;
    plan.laya = options.laya;
    plan.a_cappella = options.a_cappella;
    plan.source_byte_length = phonology.source_byte_length;
    plan.source_fingerprint = phonology.source_fingerprint;
    plan.events.reserve(phonology.syllables.size());

    std::size_t phrase_index = 0;
    std::size_t phrase_position = 0;
    const auto initial_end = phonology.syllables.front().phonemes.begin;
    std::size_t previous_phoneme_end = initial_end;

    for (std::size_t syllable_index = 0;
         syllable_index < phonology.syllables.size(); ++syllable_index) {
      if ((syllable_index & 0x3fU) == 0U && cancellation.stop_requested()) {
        return std::unexpected(fail(ErrorCode::cancelled,
                                    phonology.syllables[syllable_index].source.byte_begin));
      }
      const auto& syllable = phonology.syllables[syllable_index];
      if (!valid_range(syllable.phonemes, phonology.phonemes.size()) ||
          syllable.nucleus_phoneme < syllable.phonemes.begin ||
          syllable.nucleus_phoneme >= syllable.phonemes.end ||
          !is_vowel(phonology.phonemes[syllable.nucleus_phoneme].id)) {
        return std::unexpected(fail(ErrorCode::invalid_phonology, syllable.source.byte_begin));
      }
      if (syllable_index > 0U && begins_new_phrase(
            phonology, previous_phoneme_end, syllable.phonemes.begin)) {
        ++phrase_index;
        phrase_position = 0;
      }

      const auto& motif = kPhraseMotifs[phrase_index % kPhraseMotifs.size()];
      auto degree = motif[phrase_position % motif.size()];
      const auto at_phrase_end = syllable_index + 1U < phonology.syllables.size() &&
        begins_new_phrase(phonology, syllable.phonemes.end,
                          phonology.syllables[syllable_index + 1U].phonemes.begin);
      if (at_phrase_end) degree = 0U;

      std::int8_t octave = 0;
      auto pitch_result = pitch_for(options.tonic_millihz, degree, octave);
      if (!pitch_result) return std::unexpected(pitch_result.error());
      auto duration_result = duration_frames_for(
        plan.sample_rate, plan.tempo_bpm, plan.laya, syllable.weight);
      if (!duration_result) return std::unexpected(duration_result.error());

      plan.events.push_back(NoteEvent{
        static_cast<Swara>(degree), octave, pitch_result.value(),
        duration_result.value(), syllable_index,
      });
      previous_phoneme_end = syllable.phonemes.end;
      ++phrase_position;
    }
    if (cancellation.stop_requested()) return std::unexpected(fail(ErrorCode::cancelled));
    if (auto status = validate_singing_plan(plan, phonology); !status) {
      return std::unexpected(status.error());
    }
    return plan;
  } catch (const std::bad_alloc&) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  }
}

} // namespace swar::detail
