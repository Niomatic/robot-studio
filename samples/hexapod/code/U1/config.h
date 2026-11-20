#pragma once
// Hexapod H1 — the geometry of its gait. Lengths in mm, angles in degrees.
// Each joint's travel and its servo's driver and channel come from robot_model.h (generated from the design).
#include <Arduino.h>
#include "robot_model.h"

const uint8_t LEG_COUNT = 6;
const float COXA_MM = 40.0f;
const float FEMUR_MM = 80.0f;
const float TIBIA_MM = 125.0f;

// Where each coxa axis is on the body (x forward, y left) and which way the leg points.
struct LegConfig {
  float x, y, dirDeg;
};
const LegConfig LEGS[LEG_COUNT] = {
  {100.0f, 62.0f, 45.0f},  // L1 front left
  {0.0f, 85.0f, 90.0f},  // L2 middle left
  {-100.0f, 62.0f, 135.0f},  // L3 rear left
  {100.0f, -62.0f, -45.0f},  // R1 front right
  {0.0f, -85.0f, -90.0f},  // R2 middle right
  {-100.0f, -62.0f, -135.0f},  // R3 rear right
};

// Which joint of the robot model each leg's coxa, femur and tibia is. The model says the rest:
// ROBOT_JOINTS[...] holds each one's travel and the driver and channel its servo is plugged into.
const uint8_t LEG_JOINT[LEG_COUNT][3] = {
  {JOINT_L1_COXA, JOINT_L1_FEMUR, JOINT_L1_TIBIA},
  {JOINT_L2_COXA, JOINT_L2_FEMUR, JOINT_L2_TIBIA},
  {JOINT_L3_COXA, JOINT_L3_FEMUR, JOINT_L3_TIBIA},
  {JOINT_R1_COXA, JOINT_R1_FEMUR, JOINT_R1_TIBIA},
  {JOINT_R2_COXA, JOINT_R2_FEMUR, JOINT_R2_TIBIA},
  {JOINT_R3_COXA, JOINT_R3_FEMUR, JOINT_R3_TIBIA},
};

// Joint travel from the neutral pose (femur level, tibia straight down): the range
// Robot Studio found free of collisions, the same for every leg. Positive lifts the femur and swings the foot out.
const float COXA_MIN = ROBOT_JOINTS[JOINT_L1_COXA].min, COXA_MAX = ROBOT_JOINTS[JOINT_L1_COXA].max;
const float FEMUR_MIN = ROBOT_JOINTS[JOINT_L1_FEMUR].min, FEMUR_MAX = ROBOT_JOINTS[JOINT_L1_FEMUR].max;
const float TIBIA_MIN = ROBOT_JOINTS[JOINT_L1_TIBIA].min, TIBIA_MAX = ROBOT_JOINTS[JOINT_L1_TIBIA].max;

// Servos: 1500 us is the neutral pose; a 180-degree DS3218 moves 2000 us over its travel.
// Set a sign to -1 if that joint turns the wrong way on your build, and trim the
// neutral of a single servo in SERVO_TRIM_US (index = leg * 3 + joint).
const float US_PER_DEG = 2000.0f / 180.0f;
const int8_t SERVO_SIGN[3] = {1, 1, 1};
const int16_t SERVO_TRIM_US[LEG_COUNT * 3] = {0};

// The two servo drivers by their place among the model's devices, and the I2C address each is strapped to:
// the left one as it comes, the right one with A0 bridged. (The design does not hold a part's strapping yet,
// so the model gives both the module's own address.)
const uint8_t SERVO_DRIVERS = 2;
const int16_t SERVO_DRIVER[SERVO_DRIVERS] = {DEVICE_DRV1, DEVICE_DRV2};
const uint8_t SERVO_DRIVER_ADDRESS[SERVO_DRIVERS] = {0x40, 0x41};
inline uint8_t driverAddress(int16_t device) { return device == SERVO_DRIVER[1] ? SERVO_DRIVER_ADDRESS[1] : SERVO_DRIVER_ADDRESS[0]; }

// Walking stance: feet this far out from the coxa axis and this far below the femur axis.
const float STANCE_REACH_MM = 110.0f;
const float STANCE_HEIGHT_MM = 95.0f;
const float STEP_LIFT_MM = 30.0f;
const float STEP_PERIOD_S = 0.8f;    // one full tripod cycle
const float MAX_STRIDE_MM = 60.0f;   // longest step a foot takes
