#pragma once
// Inverse kinematics of one leg. Leg frame: origin on the coxa axis at the height of the
// femur axis, x outward along the leg, y to its left, z up.
#include <Arduino.h>
#include <math.h>
#include "config.h"

struct JointAngles {
  float coxa, femur, tibia;   // degrees from the neutral pose
};

// Returns false when the point is out of reach or outside a joint's travel.
inline bool legIK(float x, float y, float z, JointAngles &out) {
  float reach = sqrtf(x * x + y * y) - COXA_MM;   // from the femur axis, horizontally
  float d2 = reach * reach + z * z;
  float d = sqrtf(d2);
  if (d > FEMUR_MM + TIBIA_MM - 1.0f || d < fabsf(TIBIA_MM - FEMUR_MM) + 1.0f) return false;
  float lift = atan2f(z, reach);
  float hip = acosf((FEMUR_MM * FEMUR_MM + d2 - TIBIA_MM * TIBIA_MM) / (2.0f * FEMUR_MM * d));
  float knee = acosf((FEMUR_MM * FEMUR_MM + TIBIA_MM * TIBIA_MM - d2) / (2.0f * FEMUR_MM * TIBIA_MM));
  out.coxa = degrees(atan2f(y, x));
  out.femur = degrees(lift + hip);
  out.tibia = degrees(knee) - 90.0f;   // the knee is a right angle in the neutral pose
  return out.coxa >= COXA_MIN && out.coxa <= COXA_MAX && out.femur >= FEMUR_MIN && out.femur <= FEMUR_MAX && out.tibia >= TIBIA_MIN && out.tibia <= TIBIA_MAX;
}

// A point of the body frame (x forward, y left, z up from the femur axes) in the frame of one leg.
inline void bodyToLeg(uint8_t leg, float bx, float by, float bz, float &x, float &y, float &z) {
  float a = radians(LEGS[leg].dirDeg);
  float dx = bx - LEGS[leg].x, dy = by - LEGS[leg].y;
  x = dx * cosf(a) + dy * sinf(a);
  y = -dx * sinf(a) + dy * cosf(a);
  z = bz;
}
