#pragma once
// Hexapod H1 — geometry and wiring, generated with the robot model. Lengths in mm, angles in degrees.
#include <Arduino.h>

const uint8_t LEG_COUNT = 6;
const float COXA_MM = 40.0f;
const float FEMUR_MM = 80.0f;
const float TIBIA_MM = 125.0f;

// Where each coxa axis is on the body (x forward, y left), which way the leg points,
// and where its three servos are plugged in: driver board (0 = left, 1 = right) and
// the channel of the coxa servo; femur and tibia follow on the next two channels.
struct LegConfig {
  float x, y, dirDeg;
  uint8_t driver, channel;
};
const LegConfig LEGS[LEG_COUNT] = {
  {100.0f, 62.0f, 45.0f, 0, 0},  // L1 front left
  {0.0f, 85.0f, 90.0f, 0, 3},  // L2 middle left
  {-100.0f, 62.0f, 135.0f, 0, 6},  // L3 rear left
  {100.0f, -62.0f, -45.0f, 1, 0},  // R1 front right
  {0.0f, -85.0f, -90.0f, 1, 3},  // R2 middle right
  {-100.0f, -62.0f, -135.0f, 1, 6},  // R3 rear right
};

// Joint travel from the neutral pose (femur level, tibia straight down): the range
// Robot Studio found free of collisions. Positive lifts the femur and swings the foot out.
const float COXA_MIN = -45.0f, COXA_MAX = 45.0f;
const float FEMUR_MIN = -90.0f, FEMUR_MAX = 90.0f;
const float TIBIA_MIN = -60.0f, TIBIA_MAX = 90.0f;

// Servos: 1500 us is the neutral pose; a 180-degree DS3218 moves 2000 us over its travel.
// Set a sign to -1 if that joint turns the wrong way on your build, and trim the
// neutral of a single servo in SERVO_TRIM_US (index = leg * 3 + joint).
const float US_PER_DEG = 2000.0f / 180.0f;
const int8_t SERVO_SIGN[3] = {1, 1, 1};
const int16_t SERVO_TRIM_US[LEG_COUNT * 3] = {0};
const uint8_t DRIVER_ADDRESS[2] = {0x40, 0x41};

// Walking stance: feet this far out from the coxa axis and this far below the femur axis.
const float STANCE_REACH_MM = 110.0f;
const float STANCE_HEIGHT_MM = 95.0f;
const float STEP_LIFT_MM = 30.0f;
const float STEP_PERIOD_S = 0.8f;    // one full tripod cycle
const float MAX_STRIDE_MM = 60.0f;   // longest step a foot takes
