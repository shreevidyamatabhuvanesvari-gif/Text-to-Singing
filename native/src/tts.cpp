// PURE-PRODUCTION-LEVEL-5
// Direct-text TTS planning orchestration: immutable text -> phonology -> singing plan.
// This module does not synthesize speech first and does not yet render PCM or MP3.

#include <swar/engine_internal.hpp>

#include <new>
#include <utility>

namespace swar::detail {

[[nodiscard]] Result<PlannedSinging> prepare_singing_plan(
    const SourceTextView source, const SingingOptions& options,
    const ISingingPlanner& planner, const std::stop_token cancellation) {
  if (cancellation.stop_requested()) {
    return std::unexpected(fail(ErrorCode::cancelled));
  }

  if (auto options_status = validate_singing_options(options); !options_status) {
    return std::unexpected(options_status.error());
  }

  try {
    // Direct text-to-phonology path. The source view is not normalized or rewritten.
    auto phonology_result = analyze_sanskrit_hindi(source, cancellation);
    if (!phonology_result) {
      return std::unexpected(phonology_result.error());
    }
    if (cancellation.stop_requested()) {
      return std::unexpected(fail(ErrorCode::cancelled));
    }

    // Hand the real analyzed Sanskrit/Hindi document to the melody planner.
    auto plan_result = planner.create_plan(phonology_result.value(), options, cancellation);
    if (!plan_result) {
      return std::unexpected(plan_result.error());
    }
    if (cancellation.stop_requested()) {
      return std::unexpected(fail(ErrorCode::cancelled));
    }

    if (auto plan_status = validate_singing_plan(plan_result.value(), phonology_result.value());
        !plan_status) {
      return std::unexpected(plan_status.error());
    }

    return PlannedSinging{
      std::move(phonology_result.value()),
      std::move(plan_result.value()),
    };
  } catch (const std::bad_alloc&) {
    return std::unexpected(fail(ErrorCode::resource_limit));
  } catch (...) {
    return std::unexpected(fail(ErrorCode::planner_failure));
  }
}

} // namespace swar::detail
