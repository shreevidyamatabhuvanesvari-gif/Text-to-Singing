cmake_minimum_required(VERSION 3.25)
project(SwarSadhikaTextToSinging LANGUAGES CXX)

# PURE-PRODUCTION-LEVEL-5
# Native build for direct-text phonology and melodic planning.
# Vocal synthesis, PCM rendering, MP3 and Emscripten targets remain separate pending stages.

include(CTest)

option(SWAR_ENABLE_SANITIZERS "Enable AddressSanitizer and UndefinedBehaviorSanitizer" OFF)
option(SWAR_WARNINGS_AS_ERRORS "Treat supported compiler warnings as errors" ON)

add_library(swar_native_core STATIC
  native/src/phonology.cpp
  native/src/singing.cpp
  native/src/tts.cpp
)

target_include_directories(swar_native_core PUBLIC "native/include")
target_compile_features(swar_native_core PUBLIC cxx_std_23)
set_target_properties(swar_native_core PROPERTIES
  CXX_EXTENSIONS OFF
  POSITION_INDEPENDENT_CODE ON
)

target_compile_definitions(swar_native_core PRIVATE
  "$<$<OR:$<CXX_COMPILER_ID:GNU>,$<CXX_COMPILER_ID:Clang>>:_GLIBCXX_ASSERTIONS>"
)

function(swar_apply_build_policy target_name)
  if(MSVC)
    target_compile_options(${target_name} PRIVATE /W4 /permissive-)
    if(SWAR_WARNINGS_AS_ERRORS)
      target_compile_options(${target_name} PRIVATE /WX)
    endif()
  elseif(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
    target_compile_options(${target_name} PRIVATE
      -Wall -Wextra -Wpedantic -Wconversion -Wsign-conversion
    )
    if(SWAR_WARNINGS_AS_ERRORS)
      target_compile_options(${target_name} PRIVATE -Werror)
    endif()
    if(SWAR_ENABLE_SANITIZERS)
      target_compile_options(${target_name} PRIVATE
        -fsanitize=address,undefined -fno-omit-frame-pointer
      )
      target_link_options(${target_name} PRIVATE -fsanitize=address,undefined)
    endif()
  endif()
endfunction()

swar_apply_build_policy(swar_native_core)

if(BUILD_TESTING)
  add_executable(swar_engine_contract_tests native/tests/engine_contract.cpp)
  target_link_libraries(swar_engine_contract_tests PRIVATE swar_native_core)
  target_compile_features(swar_engine_contract_tests PRIVATE cxx_std_23)
  set_target_properties(swar_engine_contract_tests PROPERTIES CXX_EXTENSIONS OFF)
  target_compile_definitions(swar_engine_contract_tests PRIVATE
    "$<$<OR:$<CXX_COMPILER_ID:GNU>,$<CXX_COMPILER_ID:Clang>>:_GLIBCXX_ASSERTIONS>"
  )
  swar_apply_build_policy(swar_engine_contract_tests)
  add_test(NAME swar_engine_contract_tests COMMAND swar_engine_contract_tests)

  add_executable(swar_phonology_integration_tests native/tests/phonology_integration.cpp)
  target_link_libraries(swar_phonology_integration_tests PRIVATE swar_native_core)
  target_compile_features(swar_phonology_integration_tests PRIVATE cxx_std_23)
  set_target_properties(swar_phonology_integration_tests PROPERTIES CXX_EXTENSIONS OFF)
  target_compile_definitions(swar_phonology_integration_tests PRIVATE
    "$<$<OR:$<CXX_COMPILER_ID:GNU>,$<CXX_COMPILER_ID:Clang>>:_GLIBCXX_ASSERTIONS>"
  )
  swar_apply_build_policy(swar_phonology_integration_tests)
  add_test(NAME swar_phonology_integration_tests COMMAND swar_phonology_integration_tests)
endif()
