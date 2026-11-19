import { LIGHTING } from '../lighting';

export const driversHeader = `#pragma once
#include <Arduino.h>
#include <Wire.h>
#include <math.h>
#include "pins.h"
// Datasheet protocols: NXP PCA9685 and Adafruit seesaw NeoPixel registers.
namespace hardware {
static bool healthy = true;
inline void fault() { healthy = false; digitalWrite(PIN_SERVO_EN, HIGH); }
inline bool write(uint8_t address, const uint8_t *data, uint8_t size) {
  Wire.beginTransmission(address); Wire.write(data, size);
  bool ok = Wire.endTransmission() == 0;
  return ok;
}
inline void pwmRegister(uint8_t reg, uint8_t value) {
  uint8_t data[] = {reg, value}; if (!write(0x40, data, 2)) fault();
}
inline void begin() {
  pwmRegister(0x00, 0x10); pwmRegister(0xFE, 121); pwmRegister(0x00, 0x20); delay(1);
  uint8_t wake[] = {0x6B, 0}; if (!write(0x68, wake, 2)) fault();
}
// Calibrate these with horns unloaded and the purchased 180/270-degree variant identified.
// Enable only after recording all nine signs, neutral trims and the actual pulse scale.
const bool CALIBRATED = false;
const float US_PER_DEG = 2000.0f / 180.0f;
const int8_t SIGN[9] = {1,1,1,1,1,1,1,1,1};
const int16_t TRIM_US[9] = {0};
inline void servo(uint8_t channel, float angle) {
  float us = constrain(1500.0f + angle * SIGN[channel] * US_PER_DEG + TRIM_US[channel], 500.0f, 2500.0f);
  uint16_t ticks = (uint16_t)(us * 4096.0f / 20000.0f);
  uint8_t data[] = {(uint8_t)(0x06 + channel * 4), 0, 0, (uint8_t)ticks, (uint8_t)(ticks >> 8)};
  if (!write(0x40, data, 5)) fault();
}
inline bool level() {
  Wire.beginTransmission(0x68); Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom((uint8_t)0x68, (uint8_t)6) != 6) { fault(); return false; }
  int16_t a[3]; for (uint8_t i=0; i<3; ++i) { uint8_t high=Wire.read(); a[i]=(int16_t)((high<<8)|Wire.read()); }
  float horizontal = sqrtf((float)a[0]*a[0] + (float)a[1]*a[1]);
  return a[2] > 0 && atan2f(horizontal, (float)a[2]) < 12.0f * PI / 180.0f;
}
}
namespace lights {
const uint8_t ADDRESS = ${LIGHTING.i2c_address}, PIXELS = ${LIGHTING.pixels}, LIMIT = ${LIGHTING.brightness};
inline bool command(uint8_t reg, const uint8_t *data, uint8_t count) {
  Wire.beginTransmission(ADDRESS); Wire.write(0x0E); Wire.write(reg); if (count) Wire.write(data, count);
  return Wire.endTransmission() == 0;
}
inline bool begin() {
  uint8_t reset[] = {0x00, 0x7F, 0xFF}; if (!hardware::write(ADDRESS, reset, 3)) return false;
  delay(500);
  uint8_t speed = 1, pin = ${LIGHTING.seesaw_pin}, length[] = {0, PIXELS * 3};
  return command(2, &speed, 1) && command(3, length, 2) && command(1, &pin, 1);
}
inline bool set(bool enabled) {
  // GRB wire order. Brightness is bounded even if a malformed host command asks for more.
  for (uint8_t pixel = 0; pixel < PIXELS; ++pixel) {
    uint16_t offset = pixel * 3;
    uint8_t data[] = {(uint8_t)(offset >> 8), (uint8_t)offset,
      (uint8_t)(enabled ? LIMIT : 0), (uint8_t)(enabled ? LIMIT : 0), (uint8_t)(enabled ? LIMIT : 0)};
    if (!command(4, data, 5)) return false;
  }
  return command(5, nullptr, 0);
}
}
`;
