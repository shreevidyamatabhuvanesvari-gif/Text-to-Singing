// PURE-PRODUCTION-LEVEL-5
// Permanent native contract tests for the internal Sanskrit/Hindi singing pipeline.
// These tests validate contracts only; they do not claim synthesized voice quality.

#include <swar/engine_internal.hpp>

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <exception>
#include <iostream>
#include <limits>
#include <span>
#include <sstream>
#include <string>
#include <string_view>
#include <type_traits>
#include <utility>

namespace {
using namespace swar::detail;

class TestFailure final : public std::exception {
 public:
  explicit TestFailure(std::string message) : message_(std::move(message)) {}
  [[nodiscard]] const char* what() const noexcept override { return message_.c_str(); }
 private:
  std::string message_;
};

void require(const bool condition, const std::string_view expression,
             const std::string_view suite, const int line) {
  if (condition) return;
  std::ostringstream message;
  message << suite << ':' << line << ": requirement failed: " << expression;
  throw TestFailure(message.str());
}
#define REQUIRE(expression) require(static_cast<bool>(expression), #expression, __func__, __LINE__)

void require_error(const auto& result, const ErrorCode expected,
                   const std::string_view suite, const int line) {
  if (!result || result.error().code == expected) {
    if (!result) return;
    std::ostringstream message;
    message << suite << ':' << line << ": expected error " << static_cast<unsigned>(expected)
            << " but operation succeeded";
    throw TestFailure(message.str());
  }
  std::ostringstream message;
  message << suite << ':' << line << ": expected error " << static_cast<unsigned>(expected)
          << ", got " << static_cast<unsigned>(result.error().code);
  throw TestFailure(message.str());
}
#define REQUIRE_ERROR(result, code) require_error((result), (code), __func__, __LINE__)

struct RecordingSink final : IPcmChunkSink {
  std::array<float, 32> samples{};
  std::array<std::uint64_t, 8> first_frames{};
  std::size_t sample_count{};
  std::size_t frame_count{};
  std::size_t calls{};
  bool fail_write{};

  [[nodiscard]] Status write(const PcmChunkView& chunk) noexcept override {
    ++calls;
    if (fail_write) return std::unexpected(fail(ErrorCode::sink_failure));
    if (frame_count >= first_frames.size() || chunk.samples.size() > samples.size() - sample_count) {
      return std::unexpected(fail(ErrorCode::resource_limit));
    }
    first_frames[frame_count++] = chunk.first_frame;
    std::copy(chunk.samples.begin(), chunk.samples.end(), samples.begin() +
              static_cast<std::ptrdiff_t>(sample_count));
    sample_count += chunk.samples.size();
    return {};
  }
};

struct Fixture final {
  static constexpr std::string_view text = "नमः";
  Result<ValidatedSourceText> validated{validate_source_text(SourceTextView{text})};
  PhonologyDocument phonology;
  SourceSpan na{};
  SourceSpan ma{};
  SourceSpan visarga{};

  Fixture() {
    if (!validated) throw TestFailure("fixture source validation failed");
    auto first = make_source_span(validated.value(), 0, 3);
    auto second = make_source_span(validated.value(), 3, 6);
    auto third = make_source_span(validated.value(), 6, 9);
    if (!first || !second || !third) throw TestFailure("fixture source-span creation failed");
    na = first.value();
    ma = second.value();
    visarga = third.value();

    phonology.language = LanguageTag::sanskrit;
    phonology.source_byte_length = validated->bytes().size();
    phonology.source_codepoint_count = validated->info().codepoint_count;
    phonology.source_fingerprint = validated->info().fingerprint;
    phonology.phonemes = {
      {PhonemeId::na, na}, {PhonemeId::a, na},
      {PhonemeId::ma, ma}, {PhonemeId::a, ma}, {PhonemeId::visarga, visarga},
    };
    phonology.aksharas = {
      {na, {0, 2}}, {ma, {2, 4}}, {visarga, {4, 5}},
    };
    phonology.syllables = {
      {na, {0, 1}, {0, 2}, 1, SyllableWeight::light},
      {{3, 9, 1, 3, 1, validated->info().fingerprint}, {1, 3}, {2, 5}, 3,
       SyllableWeight::heavy},
    };
  }

  [[nodiscard]] ValidatedSourceText& source() { return validated.value(); }
  [[nodiscard]] const ValidatedSourceText& source() const { return validated.value(); }
};

SingingPlan valid_plan_for(const PhonologyDocument& phonology) {
  SingingPlan plan;
  plan.sample_rate = 48'000;
  plan.tempo_bpm = 72;
  plan.tonic_millihz = 240'000;
  plan.laya = Laya::madhya;
  plan.a_cappella = true;
  plan.source_byte_length = phonology.source_byte_length;
  plan.source_fingerprint = phonology.source_fingerprint;
  plan.events = {
    {Swara::sa, 0, 240'000, 12'000, 0},
    {Swara::re, 0, 270'000, 18'000, 1},
  };
  return plan;
}

LocalVoiceBankView valid_voice_for(const PhonologyDocument& phonology,
                                   const std::span<const std::byte> bytes,
                                   const std::span<const PhonemeId> coverage) {
  (void)phonology;
  return LocalVoiceBankView{
    "local-female-bank", "1.0.0", "owner-provided-local-asset", "consent-record-001",
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    VoiceCharacter::female_singing, VoiceAssetFormat::model_weights, 48'000, 1,
    bytes, coverage, true, true,
  };
}

void test_source_text_and_utf8_integrity() {
  constexpr std::string_view source_text = "ॐ नमः शिवाय\r\nहरे कृष्ण";
  auto source_result = validate_source_text(SourceTextView{source_text});
  REQUIRE(source_result);
  const auto& source = source_result.value();
  REQUIRE(source.bytes().data() == source_text.data());
  REQUIRE(source.bytes().size() == source_text.size());
  REQUIRE(source.bytes() == source_text);
  REQUIRE(source.info().fingerprint == source_fingerprint(source_text));
  REQUIRE(source.info().codepoint_count == 22);
  REQUIRE(source.codepoint_at_byte(0) == 0);
  REQUIRE(source.codepoint_at_byte(source_text.size()) == source.info().codepoint_count);
  REQUIRE(source.codepoint_at_byte(1) == ValidatedSourceText::kInvalidPosition);

  const std::array<std::pair<std::string_view, ErrorCode>, 8> invalid_inputs{{
    {std::string_view{}, ErrorCode::empty_input},
    {std::string_view{"\0", 1}, ErrorCode::embedded_nul},
    {std::string_view{"\xC0\x80", 2}, ErrorCode::invalid_utf8},
    {std::string_view{"\xED\xA0\x80", 3}, ErrorCode::invalid_utf8},
    {std::string_view{"\xF4\x90\x80\x80", 4}, ErrorCode::invalid_utf8},
    {std::string_view{"\xE0\xA4", 2}, ErrorCode::invalid_utf8},
    {std::string_view{"\x80", 1}, ErrorCode::invalid_utf8},
    {std::string_view{"\xE2\x28\xA1", 3}, ErrorCode::invalid_utf8},
  }};
  for (const auto& [bytes, expected] : invalid_inputs) {
    auto result = validate_source_text(SourceTextView{bytes});
    REQUIRE_ERROR(result, expected);
  }
  std::string oversized(kMaxInputBytes + 1U, 'x');
  auto oversized_result = validate_source_text(SourceTextView{oversized});
  REQUIRE_ERROR(oversized_result, ErrorCode::input_too_large);
}

void test_source_spans_and_line_mapping() {
  constexpr std::string_view text = "नमः\r\nशिवाय\nॐ";
  auto source_result = validate_source_text(SourceTextView{text});
  REQUIRE(source_result);
  const auto& source = source_result.value();
  const auto first_end = std::string_view{"नमः"}.size();
  const auto second_begin = first_end + 2U;
  const auto second_end = second_begin + std::string_view{"शिवाय"}.size();
  auto first = make_source_span(source, 0, first_end);
  auto second = make_source_span(source, second_begin, second_end);
  auto third = make_source_span(source, second_end + 1U, text.size());
  REQUIRE(first && second && third);
  REQUIRE(first->line_number == 1);
  REQUIRE(second->line_number == 2);
  REQUIRE(third->line_number == 3);
  REQUIRE(first->codepoint_begin == 0);
  REQUIRE(first->codepoint_end == 3);
  REQUIRE(validate_source_span(first.value(), source));
  REQUIRE(validate_source_span(second.value(), source));
  auto wrong_line = second.value();
  wrong_line.line_number = 1;
  REQUIRE_ERROR(validate_source_span(wrong_line, source), ErrorCode::invalid_source_span);
  auto wrong_fingerprint = second.value();
  wrong_fingerprint.source_fingerprint ^= 1U;
  REQUIRE_ERROR(validate_source_span(wrong_fingerprint, source), ErrorCode::invalid_source_span);
  REQUIRE_ERROR(make_source_span(source, 1, first_end), ErrorCode::invalid_source_span);
  REQUIRE_ERROR(make_source_span(source, first_end, first_end), ErrorCode::invalid_source_span);
  REQUIRE_ERROR(make_source_span(source, 0, text.size() + 1U), ErrorCode::invalid_source_span);
}

void test_phonology_contract() {
  Fixture fixture;
  REQUIRE(validate_phonology(fixture.phonology, fixture.source()));
  REQUIRE(fixture.phonology.aksharas.size() == 3);
  REQUIRE(fixture.phonology.syllables.size() == 2);
  REQUIRE(fixture.phonology.syllables[1].aksharas.end -
          fixture.phonology.syllables[1].aksharas.begin == 2);
  auto wrong_source = fixture.phonology;
  wrong_source.source_fingerprint ^= 1U;
  REQUIRE_ERROR(validate_phonology(wrong_source, fixture.source()), ErrorCode::source_mismatch);
  auto invalid_phone = fixture.phonology;
  invalid_phone.phonemes[0].id = static_cast<PhonemeId>(65535U);
  REQUIRE_ERROR(validate_phonology(invalid_phone, fixture.source()), ErrorCode::invalid_phonology);
  auto invalid_akshara_range = fixture.phonology;
  invalid_akshara_range.aksharas[0].phonemes = {0, 99};
  REQUIRE_ERROR(validate_phonology(invalid_akshara_range, fixture.source()), ErrorCode::invalid_phonology);
  auto non_vowel_nucleus = fixture.phonology;
  non_vowel_nucleus.syllables[0].nucleus_phoneme = 0;
  REQUIRE_ERROR(validate_phonology(non_vowel_nucleus, fixture.source()), ErrorCode::invalid_phonology);
  auto misaligned_phone = fixture.phonology;
  misaligned_phone.aksharas[0].phonemes = {0, 3};
  REQUIRE_ERROR(validate_phonology(misaligned_phone, fixture.source()), ErrorCode::invalid_phonology);
  auto overlapping_syllables = fixture.phonology;
  overlapping_syllables.syllables[1].phonemes = {1, 5};
  overlapping_syllables.syllables[1].nucleus_phoneme = 3;
  REQUIRE_ERROR(validate_phonology(overlapping_syllables, fixture.source()), ErrorCode::invalid_phonology);
}

void test_singing_plan_contract() {
  Fixture fixture;
  REQUIRE(validate_singing_options(SingingOptions{}));
  REQUIRE(validate_singing_options(SingingOptions{300, 1'000'000, Laya::drut, true}));
  REQUIRE_ERROR(validate_singing_options(SingingOptions{19, 240'000, Laya::madhya, true}),
                ErrorCode::invalid_argument);
  REQUIRE_ERROR(validate_singing_options(SingingOptions{72, 240'000, Laya::madhya, false}),
                ErrorCode::invalid_argument);
  REQUIRE_ERROR(validate_singing_options(SingingOptions{72, 240'000, static_cast<Laya>(9), true}),
                ErrorCode::invalid_argument);
  const auto valid = valid_plan_for(fixture.phonology);
  REQUIRE(validate_singing_plan(valid, fixture.phonology));
  auto empty = valid;
  empty.events.clear();
  REQUIRE_ERROR(validate_singing_plan(empty, fixture.phonology), ErrorCode::invalid_singing_plan);
  auto zero_duration = valid;
  zero_duration.events[0].duration_frames = 0;
  REQUIRE_ERROR(validate_singing_plan(zero_duration, fixture.phonology), ErrorCode::invalid_singing_plan);
  auto bad_pitch = valid;
  bad_pitch.events[0].frequency_millihz = 0;
  REQUIRE_ERROR(validate_singing_plan(bad_pitch, fixture.phonology), ErrorCode::invalid_singing_plan);
  auto bad_swara = valid;
  bad_swara.events[0].swara = static_cast<Swara>(255U);
  REQUIRE_ERROR(validate_singing_plan(bad_swara, fixture.phonology), ErrorCode::invalid_singing_plan);
  auto skipped_syllable = valid;
  skipped_syllable.events[1].syllable_index = 2;
  REQUIRE_ERROR(validate_singing_plan(skipped_syllable, fixture.phonology), ErrorCode::invalid_singing_plan);
  auto wrong_source = valid;
  wrong_source.source_fingerprint ^= 1U;
  REQUIRE_ERROR(validate_singing_plan(wrong_source, fixture.phonology), ErrorCode::invalid_singing_plan);
}

void test_voice_bank_validation() {
  Fixture fixture;
  constexpr std::array<std::byte, 8> asset_bytes{
    std::byte{0x53}, std::byte{0x57}, std::byte{0x41}, std::byte{0x52},
    std::byte{0x01}, std::byte{0x02}, std::byte{0x03}, std::byte{0x04},
  };
  constexpr std::array<PhonemeId, 5> complete_coverage{
    PhonemeId::na, PhonemeId::a, PhonemeId::ma, PhonemeId::visarga, PhonemeId::i,
  };
  auto voice = valid_voice_for(fixture.phonology, asset_bytes, complete_coverage);
  REQUIRE(validate_voice_bank(voice, fixture.phonology));
  auto missing_consent = voice;
  missing_consent.consent_reference = {};
  REQUIRE_ERROR(validate_voice_bank(missing_consent, fixture.phonology), ErrorCode::invalid_voice_bank);
  auto unauthorized = voice;
  unauthorized.usage_authorized = false;
  REQUIRE_ERROR(validate_voice_bank(unauthorized, fixture.phonology), ErrorCode::invalid_voice_bank);
  auto unchecked_hash = voice;
  unchecked_hash.checksum_verified = false;
  REQUIRE_ERROR(validate_voice_bank(unchecked_hash, fixture.phonology), ErrorCode::invalid_voice_bank);
  auto malformed_hash = voice;
  malformed_hash.sha256_hex = "not-a-sha256";
  REQUIRE_ERROR(validate_voice_bank(malformed_hash, fixture.phonology), ErrorCode::invalid_voice_bank);
  auto wrong_character = voice;
  wrong_character.character = VoiceCharacter::other;
  REQUIRE_ERROR(validate_voice_bank(wrong_character, fixture.phonology), ErrorCode::invalid_voice_bank);
  auto insufficient_coverage = voice;
  constexpr std::array<PhonemeId, 1> only_vowels{PhonemeId::a};
  insufficient_coverage.covered_phonemes = only_vowels;
  REQUIRE_ERROR(validate_voice_bank(insufficient_coverage, fixture.phonology),
                ErrorCode::missing_phoneme_coverage);
}

void test_pcm_chunk_validation() {
  Fixture fixture;
  constexpr std::array<float, 4> samples{0.0F, 0.25F, -0.25F, 0.5F};
  REQUIRE(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 1}, 0, 4, samples, fixture.na},
                             fixture.source()));
  constexpr std::array<float, 1> mono{0.2F};
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{1'000, 1}, 0, 1, mono, fixture.na},
                                   fixture.source()), ErrorCode::invalid_pcm_format);
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 2}, 0, 1, mono, fixture.na},
                                   fixture.source()), ErrorCode::invalid_pcm_format);
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 1}, 0, 0, {}, fixture.na},
                                   fixture.source()), ErrorCode::invalid_pcm_chunk);
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 1}, 0, 2, mono, fixture.na},
                                   fixture.source()), ErrorCode::invalid_pcm_chunk);
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 1}, 0,
                                   kMaxPcmChunkFrames + 1U, mono, fixture.na},
                                   fixture.source()), ErrorCode::invalid_pcm_chunk);
  const std::array<float, 1> nan_sample{std::numeric_limits<float>::quiet_NaN()};
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 1}, 0, 1, nan_sample, fixture.na},
                                   fixture.source()), ErrorCode::non_finite_pcm);
  const std::array<float, 1> positive_clip{1.001F};
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 1}, 0, 1, positive_clip, fixture.na},
                                   fixture.source()), ErrorCode::pcm_out_of_range);
  const std::array<float, 1> negative_clip{-1.001F};
  REQUIRE_ERROR(validate_pcm_chunk(PcmChunkView{PcmFormat{48'000, 1}, 0, 1, negative_clip, fixture.na},
                                   fixture.source()), ErrorCode::pcm_out_of_range);
}

void test_pcm_fanout_exact_same_chunk_and_failure_handling() {
  Fixture fixture;
  constexpr std::array<float, 4> chunk_one_samples{0.0F, 0.1F, -0.1F, 0.2F};
  constexpr std::array<float, 3> chunk_two_samples{0.3F, -0.3F, 0.4F};
  const PcmChunkView chunk_one{PcmFormat{48'000, 1}, 0, 4, chunk_one_samples, fixture.na};
  const PcmChunkView chunk_two{PcmFormat{48'000, 1}, 4, 3, chunk_two_samples, fixture.ma};
  RecordingSink playback;
  RecordingSink encoder;
  PcmFanoutSink fanout{playback, encoder, fixture.source()};
  REQUIRE(fanout.write(chunk_one));
  REQUIRE(fanout.write(chunk_two));
  REQUIRE(!fanout.failed());
  REQUIRE(fanout.frames_written() == 7);
  REQUIRE(playback.sample_count == 7);
  REQUIRE(encoder.sample_count == 7);
  REQUIRE(std::equal(playback.samples.begin(), playback.samples.begin() + 7, encoder.samples.begin()));
  REQUIRE(playback.frame_count == 2);
  REQUIRE(encoder.frame_count == 2);
  REQUIRE(playback.first_frames[0] == encoder.first_frames[0]);
  REQUIRE(playback.first_frames[1] == encoder.first_frames[1]);
  REQUIRE(playback.first_frames[0] == 0);
  REQUIRE(playback.first_frames[1] == 4);

  RecordingSink failed_playback;
  failed_playback.fail_write = true;
  RecordingSink untouched_encoder;
  PcmFanoutSink playback_failure{failed_playback, untouched_encoder, fixture.source()};
  REQUIRE_ERROR(playback_failure.write(chunk_one), ErrorCode::sink_failure);
  REQUIRE(playback_failure.failed());
  REQUIRE(untouched_encoder.calls == 0);
  REQUIRE_ERROR(playback_failure.write(chunk_one), ErrorCode::sink_failure);

  RecordingSink successful_playback;
  RecordingSink failed_encoder;
  failed_encoder.fail_write = true;
  PcmFanoutSink encoder_failure{successful_playback, failed_encoder, fixture.source()};
  REQUIRE_ERROR(encoder_failure.write(chunk_one), ErrorCode::sink_failure);
  REQUIRE(encoder_failure.failed());
  REQUIRE(encoder_failure.frames_written() == 0);
  REQUIRE_ERROR(encoder_failure.write(chunk_two), ErrorCode::sink_failure);

  RecordingSink duplicate;
  PcmFanoutSink same_sink{duplicate, duplicate, fixture.source()};
  REQUIRE_ERROR(same_sink.write(chunk_one), ErrorCode::sink_failure);

  RecordingSink gap_playback;
  RecordingSink gap_encoder;
  PcmFanoutSink gap{gap_playback, gap_encoder, fixture.source()};
  const PcmChunkView non_contiguous{PcmFormat{48'000, 1}, 5, 1,
                                    std::span<const float>{chunk_two_samples.data(), 1}, fixture.ma};
  REQUIRE_ERROR(gap.write(non_contiguous), ErrorCode::non_contiguous_pcm);
  REQUIRE(gap.failed());
  REQUIRE(gap_playback.calls == 0);
  REQUIRE(gap_encoder.calls == 0);

  RecordingSink invalid_playback;
  RecordingSink invalid_encoder;
  PcmFanoutSink invalid_span{invalid_playback, invalid_encoder, fixture.source()};
  auto bad_span = fixture.ma;
  bad_span.source_fingerprint ^= 0x10U;
  const PcmChunkView bad_chunk{PcmFormat{48'000, 1}, 0, 1,
                               std::span<const float>{chunk_two_samples.data(), 1}, bad_span};
  REQUIRE_ERROR(invalid_span.write(bad_chunk), ErrorCode::invalid_source_span);
  REQUIRE(invalid_playback.calls == 0);
  REQUIRE(invalid_encoder.calls == 0);
}

void test_component_interfaces_are_safe_polymorphic_contracts() {
  static_assert(std::has_virtual_destructor_v<IPhonologyAnalyzer>);
  static_assert(std::has_virtual_destructor_v<ISingingPlanner>);
  static_assert(std::has_virtual_destructor_v<IVocalSynthesizer>);
  static_assert(std::is_nothrow_destructible_v<PcmFanoutSink>);
  static_assert(!std::is_copy_constructible_v<ValidatedSourceText>);
}

using TestFunction = void (*)();
struct TestCase final { std::string_view name; TestFunction function; };
constexpr std::array<TestCase, 7> kTests{{
  {"source_text_utf8_integrity", test_source_text_and_utf8_integrity},
  {"source_spans_line_mapping", test_source_spans_and_line_mapping},
  {"phonology_contract", test_phonology_contract},
  {"singing_plan_contract", test_singing_plan_contract},
  {"voice_bank_validation", test_voice_bank_validation},
  {"pcm_chunk_validation", test_pcm_chunk_validation},
  {"pcm_fanout", test_pcm_fanout_exact_same_chunk_and_failure_handling},
}};
} // namespace

int main() {
  std::size_t passed = 0;
  for (const auto& test : kTests) {
    try {
      test.function();
      ++passed;
      std::cout << "[PASS] " << test.name << '\n';
    } catch (const std::exception& error) {
      std::cerr << "[FAIL] " << test.name << ": " << error.what() << '\n';
      return 1;
    }
  }
  try {
    test_component_interfaces_are_safe_polymorphic_contracts();
    std::cout << "[PASS] component_interfaces\n";
    ++passed;
  } catch (const std::exception& error) {
    std::cerr << "[FAIL] component_interfaces: " << error.what() << '\n';
    return 1;
  }
  std::cout << "Passed " << passed << '/' << kTests.size() + 1U << " contract suites.\n";
  return 0;
}
