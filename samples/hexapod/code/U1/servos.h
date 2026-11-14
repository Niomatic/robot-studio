#pragma once
// PCA9685 servo drivers on I2C, without a library: two boards, nine servos each.
#include <Arduino.h>
#include <Wire.h>
#include "config.h"

namespace servos {

const uint8_t MODE1 = 0x00, PRESCALE = 0xFE, LED0_ON_L = 0x06;
static bool healthy = true;  // an I2C fault stays latched until reset
inline void fault() { healthy = false; digitalWrite(PIN_SERVO_EN, HIGH); }

inline void write8(uint8_t address, uint8_t reg, uint8_t value) {
  if (!healthy) return;
  Wire.beginTransmission(address);
  Wire.write(reg);
  Wire.write(value);
  if (Wire.endTransmission() != 0) fault();
}

// 50 Hz frames: prescale = 25 MHz / (4096 * 50 Hz) - 1 = 121.
inline void begin() {
  for (uint8_t i = 0; i < 2; i++) {
    write8(DRIVER_ADDRESS[i], MODE1, 0x10);     // sleep, so the prescaler can be set
    write8(DRIVER_ADDRESS[i], PRESCALE, 121);
    write8(DRIVER_ADDRESS[i], MODE1, 0x20);     // wake, register auto-increment
  }
  delay(1);
}

inline void writeMicroseconds(uint8_t driver, uint8_t channel, float us) {
  if (!healthy) return;
  uint16_t off = (uint16_t)(constrain(us, 500.0f, 2500.0f) * 4096.0f / 20000.0f);
  Wire.beginTransmission(DRIVER_ADDRESS[driver]);
  Wire.write(LED0_ON_L + 4 * channel);
  Wire.write((uint8_t)0);
  Wire.write((uint8_t)0);
  Wire.write((uint8_t)(off & 0xFF));
  Wire.write((uint8_t)(off >> 8));
  if (Wire.endTransmission() != 0) fault();
}

// joint: 0 coxa, 1 femur, 2 tibia. The angle is clamped to the joint's travel.
inline void setJoint(uint8_t leg, uint8_t joint, float degreesFromNeutral) {
  const float lo[3] = {COXA_MIN, FEMUR_MIN, TIBIA_MIN};
  const float hi[3] = {COXA_MAX, FEMUR_MAX, TIBIA_MAX};
  float angle = constrain(degreesFromNeutral, lo[joint], hi[joint]);
  float us = 1500.0f + SERVO_SIGN[joint] * angle * US_PER_DEG + SERVO_TRIM_US[leg * 3 + joint];
  writeMicroseconds(LEGS[leg].driver, LEGS[leg].channel + joint, us);
}

}  // namespace servos
