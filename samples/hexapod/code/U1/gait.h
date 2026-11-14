#pragma once
// Tripod gait: legs 0, 2, 4 (front left, rear left, middle right) and 1, 3, 5 take turns
// carrying the body. A command is a body velocity; every foot follows from it.
#include <Arduino.h>
#include "config.h"
#include "kinematics.h"
#include "servos.h"

namespace gait {

struct Command {
  float vx = 0, vy = 0;   // mm/s, forward and to the left
  float wz = 0;           // degrees/s, counter-clockwise
};

static Command command;
static float phase = 0;   // 0..1 through one cycle

// Tripod A is L1, L3 and R2; tripod B is R1, R3 and L2 (indices into LEGS).
inline bool inTripodA(uint8_t leg) { return leg == 0 || leg == 2 || leg == 4; }

// Where the foot of a leg rests when the robot stands still, in the body frame.
inline void neutralFoot(uint8_t leg, float &x, float &y) {
  float a = radians(LEGS[leg].dirDeg);
  x = LEGS[leg].x + STANCE_REACH_MM * cosf(a);
  y = LEGS[leg].y + STANCE_REACH_MM * sinf(a);
}

// Moves every servo to where the gait is now. Returns false if a foot was out of reach
// (that leg keeps its last pose).
inline bool update(float dt) {
  bool moving = command.vx != 0 || command.vy != 0 || command.wz != 0;
  if (moving) phase = fmodf(phase + dt / STEP_PERIOD_S, 1.0f);
  bool ok = true;
  for (uint8_t leg = 0; leg < LEG_COUNT; leg++) {
    float fx, fy;
    neutralFoot(leg, fx, fy);
    // How far this foot travels over the ground during half a cycle, turning included.
    float half = STEP_PERIOD_S * 0.5f;
    float w = radians(command.wz);
    float sx = (command.vx - w * fy) * half;
    float sy = (command.vy + w * fx) * half;
    float stride = sqrtf(sx * sx + sy * sy);
    if (stride > MAX_STRIDE_MM) {
      sx *= MAX_STRIDE_MM / stride;
      sy *= MAX_STRIDE_MM / stride;
    }
    float p = fmodf(phase + (inTripodA(leg) ? 0.0f : 0.5f), 1.0f);
    float along, lift = 0;
    if (p < 0.5f) {
      along = 0.5f - p * 2.0f;                 // on the ground, pushed back
    } else {
      float u = (p - 0.5f) * 2.0f;             // in the air, swung forward
      along = u - 0.5f;
      lift = moving ? STEP_LIFT_MM * sinf(PI * u) : 0;
    }
    float x, y, z;
    bodyToLeg(leg, fx + sx * along, fy + sy * along, -STANCE_HEIGHT_MM + lift, x, y, z);
    JointAngles q;
    if (!legIK(x, y, z, q)) {
      ok = false;
      continue;
    }
    servos::setJoint(leg, 0, q.coxa);
    servos::setJoint(leg, 1, q.femur);
    servos::setJoint(leg, 2, q.tibia);
  }
  return ok;
}

}  // namespace gait
