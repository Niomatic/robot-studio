cmake_minimum_required(VERSION 3.16)
project(RobotStudioConstraintProbe LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(ONDSEL_SOURCE "${CMAKE_CURRENT_SOURCE_DIR}/../vendor/ondsel" CACHE PATH "Pinned official source checkout")
set(ONDSEL_BUILD "${CMAKE_CURRENT_SOURCE_DIR}/../build/ondsel" CACHE PATH "Official solver build folder")

add_library(OfficialOndsel STATIC IMPORTED)
set_target_properties(OfficialOndsel PROPERTIES
  IMPORTED_LOCATION "${ONDSEL_BUILD}/OndselSolver/Release/OndselSolver.lib"
  INTERFACE_INCLUDE_DIRECTORIES "${ONDSEL_SOURCE}/OndselSolver")

add_executable(constraint_probe probe.cpp)
target_compile_definitions(constraint_probe PRIVATE _USE_MATH_DEFINES)
target_link_libraries(constraint_probe PRIVATE OfficialOndsel)
