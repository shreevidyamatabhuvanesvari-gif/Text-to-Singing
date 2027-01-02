// PURE-PRODUCTION-LEVEL-5
// Permanent integration tests for Sanskrit/Hindi phonology, TTS orchestration and melody planning.
// These tests certify planning contracts only, not acoustic quality or PCM rendering.

#include <swar/engine_internal.hpp>

#include <cstddef>
#include <cstdint>
#include <exception>
#include <iostream>
#include <stdexcept>
#include <string>
#include <stop_token>
#include <string_view>
#include <utility>

namespace {
using namespace swar::detail;

class TestFailure final : public std::runtime_error {
 public:
  explicit TestFailure(const std::string_view message) : std::runtime_error(std::string(message)) {}
};

std::size_t assertion_count = 0;

void check(const bool condition, const std::string_view expression,
           const std::string_view test_name, const int line) {
  ++assertion_count;
  if (condition) return;
  std::cerr << "[FAIL] " << test_name << ':' << line << " assertion: " << expression << '\n';
  throw TestFailure("integration assertion failed");
}
#define CHECK(expression) check(static_cast<bool>(expression), #expression, __func__, __LINE__)

class RecordingPlanner final : public ISingingPlanner {
 public:
  enum class Behavior { valid, return_error, return_invalid_plan, throw_exception, request_cancel };

  explicit RecordingPlanner(const Behavior behavior = Behavior::valid,
                            std::stop_source* cancellation_source = nullptr) noexcept
      : behavior_(behavior), cancellation_source_(cancellation_source) {}

  [[nodiscard]] Result<SingingPlan> create_plan(
      const PhonologyDocument& phonology, const SingingOptions& options,
      const std::stop_token cancellation) const override {
    ++calls;
    observed_language = phonology.language;
    observed_syllables = phonology.syllables.size();
    observed_fingerprint = phonology.source_fingerprint;
    observed_byte_length = phonology.source_byte_length;
    if (cancellation.stop_requested()) return std::unexpected(fail(ErrorCode::cancelled));
    if (behavior_ == Behavior::return_error) return std::unexpected(fail(ErrorCode::planner_failure));
    if (behavior_ == Behavior::throw_exception) throw std::runtime_error("simulated planner exception");
    if (behavior_ == Behavior::request_cancel) {
      if (cancellation_source_ == nullptr) return std::unexpected(fail(ErrorCode::invalid_argument));
      cancellation_source_->request_stop();
    }
    SingingPlan plan;
    plan.sample_rate = 48'000;
    plan.tempo_bpm = options.tempo_bpm;
    plan.tonic_millihz = options.tonic_millihz;
    plan.laya = options.laya;
    plan.a_cappella = options.a_cappella;
    plan.source_byte_length = phonology.source_byte_length;
    plan.source_fingerprint = phonology.source_fingerprint;
    if (behavior_ == Behavior::return_invalid_plan) return plan;
    plan.events.reserve(phonology.syllables.size());
    for (std::size_t index = 0; index < phonology.syllables.size(); ++index) {
      const auto swara = static_cast<Swara>(index % 7U);
      const auto pitch = static_cast<std::uint32_t>(240'000U + (index % 48U) * 1'000U);
      plan.events.push_back(NoteEvent{swara, 0, pitch, plan.sample_rate / 4U, index});
    }
    return plan;
  }

  mutable std::size_t calls{};
  mutable LanguageTag observed_language{LanguageTag::undetermined};
  mutable std::size_t observed_syllables{};
  mutable std::uint64_t observed_fingerprint{};
  mutable std::size_t observed_byte_length{};

 private:
  Behavior behavior_;
  std::stop_source* cancellation_source_;
};

void test_sanskrit_hindi_and_mixed_analysis() {
  constexpr std::string_view sanskrit = "नमः शिवाय";
  const auto sanskrit_result = analyze_sanskrit_hindi(SourceTextView{sanskrit}, {});
  CHECK(sanskrit_result);
  CHECK(sanskrit_result->language == LanguageTag::sanskrit);
  CHECK(sanskrit_result->source_byte_length == sanskrit.size());
  CHECK(sanskrit_result->source_fingerprint == source_fingerprint(sanskrit));
  CHECK(sanskrit_result->syllables.size() == 5U);
  auto sanskrit_source = validate_source_text(SourceTextView{sanskrit});
  CHECK(sanskrit_source);
  CHECK(validate_phonology(sanskrit_result.value(), sanskrit_source.value()));
  for (const auto& phoneme : sanskrit_result->phonemes) {
    CHECK(validate_source_span(phoneme.source, sanskrit_source.value()));
  }

  constexpr std::string_view hindi = "यह एक सुंदर वाक्य है";
  const auto hindi_result = analyze_sanskrit_hindi(SourceTextView{hindi}, {});
  CHECK(hindi_result);
  CHECK(hindi_result->language == LanguageTag::hindi);
  CHECK(hindi_result->source_byte_length == hindi.size());

  constexpr std::string_view mixed = "नमः मित्रों, तुम कैसे हो?";
  const auto mixed_result = analyze_sanskrit_hindi(SourceTextView{mixed}, {});
  CHECK(mixed_result);
  CHECK(mixed_result->language == LanguageTag::mixed);
  CHECK(mixed_result->source_fingerprint == source_fingerprint(mixed));

  constexpr std::string_view ambiguous = "राम";
  const auto ambiguous_result = analyze_sanskrit_hindi(SourceTextView{ambiguous}, {});
  CHECK(ambiguous_result);
  CHECK(ambiguous_result->language == LanguageTag::undetermined);
}

void test_devanagari_clusters_marks_and_source_spans() {
  constexpr std::string_view conjuncts = "क्षमा श्रद्धा";
  const auto conjunct_result = analyze_sanskrit_hindi(SourceTextView{conjuncts}, {});
  CHECK(conjunct_result);
  CHECK(conjunct_result->syllables.size() == 4U);
  auto conjunct_source = validate_source_text(SourceTextView{conjuncts});
  CHECK(conjunct_source);
  CHECK(validate_phonology(conjunct_result.value(), conjunct_source.value()));

  constexpr std::string_view final_halant = "तत्";
  const auto halant_result = analyze_sanskrit_hindi(SourceTextView{final_halant}, {});
  CHECK(halant_result);
  CHECK(halant_result->syllables.size() == 1U);
  CHECK(halant_result->syllables.front().source.byte_end == final_halant.size());
  CHECK(halant_result->syllables.front().weight == SyllableWeight::heavy);

  constexpr std::string_view chandrabindu = "हँ";
  const auto nasal_result = analyze_sanskrit_hindi(SourceTextView{chandrabindu}, {});
  CHECK(nasal_result);
  bool found_chandrabindu = false;
  for (const auto& phone : nasal_result->phonemes) {
    found_chandrabindu = found_chandrabindu || phone.id == PhonemeId::chandrabindu;
  }
  CHECK(found_chandrabindu);

  constexpr std::string_view vedic_accent = "अ॑";
  const auto accent_result = analyze_sanskrit_hindi(SourceTextView{vedic_accent}, {});
  CHECK(accent_result);
  CHECK(accent_result->phonemes.front().source.byte_end == vedic_accent.size());

  constexpr std::string_view spaced = "नमः   शिवाय";
  const auto spaced_result = analyze_sanskrit_hindi(SourceTextView{spaced}, {});
  CHECK(spaced_result);
  std::size_t pause_count = 0;
  for (const auto& phone : spaced_result->phonemes) {
    if (phone.id == PhonemeId::short_pause) ++pause_count;
  }
  CHECK(pause_count == 1U);

  constexpr std::string_view punctuation = "नमः। शिवाय॥";
  const auto punctuation_result = analyze_sanskrit_hindi(SourceTextView{punctuation}, {});
  CHECK(punctuation_result);
  auto punctuation_source = validate_source_text(SourceTextView{punctuation});
  CHECK(punctuation_source);
  CHECK(validate_phonology(punctuation_result.value(), punctuation_source.value()));
}

void test_invalid_input_and_cancellation() {
  constexpr std::string_view empty{};
  const auto empty_result = analyze_sanskrit_hindi(SourceTextView{empty}, {});
  CHECK(!empty_result);
  CHECK(empty_result.error().code == ErrorCode::empty_input);

  constexpr std::string_view nukta_letter = "क़";
  const auto nukta_result = analyze_sanskrit_hindi(SourceTextView{nukta_letter}, {});
  CHECK(!nukta_result);
  CHECK(nukta_result.error().code == ErrorCode::invalid_phonology);

  const std::string_view invalid_utf8{"\xF0\x28\x8C\x28", 4};
  const auto invalid_result = analyze_sanskrit_hindi(SourceTextView{invalid_utf8}, {});
  CHECK(!invalid_result);
  CHECK(invalid_result.error().code == ErrorCode::invalid_utf8);

  std::stop_source stop;
  stop.request_stop();
  const auto cancelled = analyze_sanskrit_hindi(SourceTextView{"नमः शिवाय"}, stop.get_token());
  CHECK(!cancelled);
  CHECK(cancelled.error().code == ErrorCode::cancelled);
}

void test_tts_planning_receives_analyzed_document() {
  constexpr std::string_view source = "नमः शिवाय";
  const SingingOptions options{84, 240'000, Laya::madhya, true};
  RecordingPlanner planner;
  const auto prepared = prepare_singing_plan(SourceTextView{source}, options, planner);
  CHECK(prepared);
  CHECK(planner.calls == 1U);
  CHECK(planner.observed_language == LanguageTag::sanskrit);
  CHECK(planner.observed_syllables == 5U);
  CHECK(planner.observed_byte_length == source.size());
  CHECK(planner.observed_fingerprint == source_fingerprint(source));
  CHECK(prepared->phonology.source_fingerprint == planner.observed_fingerprint);
  CHECK(prepared->plan.source_fingerprint == planner.observed_fingerprint);
  CHECK(prepared->plan.events.size() == prepared->phonology.syllables.size());
  CHECK(validate_singing_plan(prepared->plan, prepared->phonology));
}

void test_production_melody_planner() {
  constexpr std::string_view source = "नमः शिवाय॥ नमः शिवाय";
  const auto phonology = analyze_sanskrit_hindi(SourceTextView{source}, {});
  CHECK(phonology);
  const SanskritHindiMelodyPlanner planner;
  const SingingOptions medium{72, 240'000, Laya::madhya, true};
  const auto prepared = prepare_singing_plan(SourceTextView{source}, medium, planner);
  CHECK(prepared);
  CHECK(prepared->phonology.source_fingerprint == source_fingerprint(source));
  CHECK(prepared->plan.events.size() == prepared->phonology.syllables.size());
  CHECK(validate_singing_plan(prepared->plan, prepared->phonology));
  CHECK(prepared->plan.events.front().swara == Swara::sa);

  bool has_melodic_movement = false;
  for (std::size_t index = 1; index < prepared->plan.events.size(); ++index) {
    const auto& prior = prepared->plan.events[index - 1U];
    const auto& current = prepared->plan.events[index];
    CHECK(current.syllable_index == index);
    CHECK(current.frequency_millihz >= kMinPitchMilliHz);
    CHECK(current.frequency_millihz <= kMaxPitchMilliHz);
    CHECK(current.duration_frames > 0U);
    has_melodic_movement = has_melodic_movement || current.frequency_millihz != prior.frequency_millihz;
  }
  CHECK(has_melodic_movement);

  std::size_t second_phrase_index = phonology->syllables.size();
  for (std::size_t index = 1; index < phonology->syllables.size(); ++index) {
    const auto previous_end = phonology->syllables[index - 1U].phonemes.end;
    const auto current_begin = phonology->syllables[index].phonemes.begin;
    for (std::size_t phone = previous_end; phone < current_begin; ++phone) {
      if (phonology->phonemes[phone].id == PhonemeId::long_pause) {
        second_phrase_index = index;
        break;
      }
    }
    if (second_phrase_index != phonology->syllables.size()) break;
  }
  CHECK(second_phrase_index < phonology->syllables.size());
  CHECK(prepared->plan.events[second_phrase_index].swara == Swara::sa);

  const SingingOptions slow{72, 240'000, Laya::vilambit, true};
  const SingingOptions fast{72, 240'000, Laya::drut, true};
  const auto slow_plan = planner.create_plan(phonology.value(), slow, {});
  const auto fast_plan = planner.create_plan(phonology.value(), fast, {});
  CHECK(slow_plan);
  CHECK(fast_plan);
  CHECK(slow_plan->events.front().duration_frames > fast_plan->events.front().duration_frames);

  const SingingOptions alternate_tonic{72, 196'000, Laya::madhya, true};
  const auto alternate_plan = planner.create_plan(phonology.value(), alternate_tonic, {});
  CHECK(alternate_plan);
  CHECK(alternate_plan->tonic_millihz == alternate_tonic.tonic_millihz);
  CHECK(alternate_plan->events.front().frequency_millihz == alternate_tonic.tonic_millihz);

  std::stop_source cancellation;
  cancellation.request_stop();
  const auto cancelled = planner.create_plan(phonology.value(), medium, cancellation.get_token());
  CHECK(!cancelled);
  CHECK(cancelled.error().code == ErrorCode::cancelled);
}

void test_tts_planning_fails_closed() {
  constexpr std::string_view source = "नमः शिवाय";
  RecordingPlanner planner;
  const SingingOptions invalid_options{0, 240'000, Laya::madhya, true};
  const auto invalid = prepare_singing_plan(SourceTextView{source}, invalid_options, planner);
  CHECK(!invalid);
  CHECK(invalid.error().code == ErrorCode::invalid_argument);
  CHECK(planner.calls == 0U);

  RecordingPlanner returning_error{RecordingPlanner::Behavior::return_error};
  const auto planner_error = prepare_singing_plan(SourceTextView{source}, SingingOptions{}, returning_error);
  CHECK(!planner_error);
  CHECK(planner_error.error().code == ErrorCode::planner_failure);
  CHECK(returning_error.calls == 1U);

  RecordingPlanner invalid_plan{RecordingPlanner::Behavior::return_invalid_plan};
  const auto invalid_plan_result = prepare_singing_plan(SourceTextView{source}, SingingOptions{}, invalid_plan);
  CHECK(!invalid_plan_result);
  CHECK(invalid_plan_result.error().code == ErrorCode::invalid_singing_plan);

  RecordingPlanner throwing{RecordingPlanner::Behavior::throw_exception};
  const auto thrown = prepare_singing_plan(SourceTextView{source}, SingingOptions{}, throwing);
  CHECK(!thrown);
  CHECK(thrown.error().code == ErrorCode::planner_failure);

  std::stop_source before_start;
  before_start.request_stop();
  RecordingPlanner not_called;
  const auto cancelled_before = prepare_singing_plan(
    SourceTextView{source}, SingingOptions{}, not_called, before_start.get_token());
  CHECK(!cancelled_before);
  CHECK(cancelled_before.error().code == ErrorCode::cancelled);
  CHECK(not_called.calls == 0U);

  std::stop_source during_plan;
  RecordingPlanner cancelling{RecordingPlanner::Behavior::request_cancel, &during_plan};
  const auto cancelled_during = prepare_singing_plan(
    SourceTextView{source}, SingingOptions{}, cancelling, during_plan.get_token());
  CHECK(!cancelled_during);
  CHECK(cancelled_during.error().code == ErrorCode::cancelled);
}

struct TestCase final {
  std::string_view name;
  void (*run)();
};

constexpr TestCase tests[]{
  {"sanskrit_hindi_mixed_analysis", test_sanskrit_hindi_and_mixed_analysis},
  {"clusters_marks_source_spans", test_devanagari_clusters_marks_and_source_spans},
  {"invalid_input_cancellation", test_invalid_input_and_cancellation},
  {"tts_planner_handoff", test_tts_planning_receives_analyzed_document},
  {"production_melody_planner", test_production_melody_planner},
  {"tts_fail_closed", test_tts_planning_fails_closed},
};
} // namespace

int main() {
  std::size_t passed = 0;
  for (const auto& test : tests) {
    try {
      test.run();
      ++passed;
      std::cout << "[PASS] " << test.name << '\n';
    } catch (const std::exception& error) {
      std::cerr << "[FAIL] " << test.name << ": " << error.what() << '\n';
      return 1;
    }
  }
  std::cout << "Passed " << passed << '/' << (sizeof(tests) / sizeof(tests[0]))
            << " phonology/TTS integration suites; " << assertion_count << " assertions.\n";
  return 0;
}
