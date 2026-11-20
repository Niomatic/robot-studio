import { COXA, FEMUR, GAIT, LEGS, STANCE, TIBIA } from '../dims';

/**
 * Firmware of the gait controller (ESP32, Arduino core). The geometry of the gait is written from the
 * numbers the robot is modelled with; each joint's travel and where its servo is plugged in — the driver
 * and the channel — are not written here at all: they are read from robot_model.h, which Robot Studio
 * generates from the design (core/codegen), so rewiring a servo or changing a joint's travel reaches the
 * firmware by itself. It uses nothing outside the board package (Wire, WiFi), so it builds without libraries.
 */

/** The designators of the two servo drivers, by the side of the robot each serves. */
export type ServoDrivers = Record<'L' | 'R', string>;

/** A designator as robot_model.h names it: DEVICE_<this>. */
const device = (partId: string) => `DEVICE_${partId.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase()}`;

const f = (n: number) => `${n.toFixed(1)}f`;

const config = (drivers: ServoDrivers): string => `#pragma once
// Hexapod H1 — the geometry of its gait. Lengths in mm, angles in degrees.
// Each joint's travel and its servo's driver and channel come from robot_model.h (generated from the design).
#include <Arduino.h>
#include "robot_model.h"

const uint8_t LEG_COUNT = 6;
const float COXA_MM = ${f(COXA)};
const float FEMUR_MM = ${f(FEMUR)};
const float TIBIA_MM = ${f(TIBIA)};

// Where each coxa axis is on the body (x forward, y left) and which way the leg points.
struct LegConfig {
  float x, y, dirDeg;
};
const LegConfig LEGS[LEG_COUNT] = {
${LEGS.map((l) => `  {${f(l.at[0])}, ${f(l.at[1])}, ${f(l.dir)}},  // ${l.id} ${l.label}`).join('\n')}
};

// Which joint of the robot model each leg's coxa, femur and tibia is. The model says the rest:
// ROBOT_JOINTS[...] holds each one's travel and the driver and channel its servo is plugged into.
const uint8_t LEG_JOINT[LEG_COUNT][3] = {
${LEGS.map((l) => `  {JOINT_${l.id}_COXA, JOINT_${l.id}_FEMUR, JOINT_${l.id}_TIBIA},`).join('\n')}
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
const int16_t SERVO_DRIVER[SERVO_DRIVERS] = {${device(drivers.L)}, ${device(drivers.R)}};
const uint8_t SERVO_DRIVER_ADDRESS[SERVO_DRIVERS] = {0x40, 0x41};
inline uint8_t driverAddress(int16_t device) { return device == SERVO_DRIVER[1] ? SERVO_DRIVER_ADDRESS[1] : SERVO_DRIVER_ADDRESS[0]; }

// Walking stance: feet this far out from the coxa axis and this far below the femur axis.
const float STANCE_REACH_MM = ${f(STANCE.reach)};
const float STANCE_HEIGHT_MM = ${f(STANCE.height)};
const float STEP_LIFT_MM = ${f(STANCE.lift)};
const float STEP_PERIOD_S = ${f(GAIT.period)};    // one full tripod cycle
const float MAX_STRIDE_MM = ${f(GAIT.maxStride)};   // longest step a foot takes
`;

const servos = `#pragma once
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
  for (uint8_t i = 0; i < SERVO_DRIVERS; i++) {
    write8(SERVO_DRIVER_ADDRESS[i], MODE1, 0x10);     // sleep, so the prescaler can be set
    write8(SERVO_DRIVER_ADDRESS[i], PRESCALE, 121);
    write8(SERVO_DRIVER_ADDRESS[i], MODE1, 0x20);     // wake, register auto-increment
  }
  delay(1);
}

inline void writeMicroseconds(int16_t device, int16_t channel, float us) {
  if (!healthy) return;
  uint16_t off = (uint16_t)(constrain(us, 500.0f, 2500.0f) * 4096.0f / 20000.0f);
  Wire.beginTransmission(driverAddress(device));
  Wire.write((uint8_t)(LED0_ON_L + 4 * channel));
  Wire.write((uint8_t)0);
  Wire.write((uint8_t)0);
  Wire.write((uint8_t)(off & 0xFF));
  Wire.write((uint8_t)(off >> 8));
  if (Wire.endTransmission() != 0) fault();
}

// joint: 0 coxa, 1 femur, 2 tibia. The angle is clamped to the joint's travel; the travel, and the driver
// and channel the servo is plugged into, are the robot model's. A joint the design no longer wires to a
// driver this board reaches is a fault: the outputs stay off rather than move a robot that is not as designed.
inline void setJoint(uint8_t leg, uint8_t joint, float degreesFromNeutral) {
  const RobotJoint &j = ROBOT_JOINTS[LEG_JOINT[leg][joint]];
  if (j.drive != ROBOT_DRIVE_CHANNEL) { fault(); return; }
  float angle = constrain(degreesFromNeutral, j.min, j.max);
  float us = 1500.0f + SERVO_SIGN[joint] * angle * US_PER_DEG + SERVO_TRIM_US[leg * 3 + joint];
  writeMicroseconds(j.device, j.channel, us);
}

}  // namespace servos
`;

const kinematics = `#pragma once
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
`;

const gait = `#pragma once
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
`;

const main = `// Hexapod H1 — gait controller.
//
// Walks on a tripod gait and takes velocity commands as text lines, from the Raspberry Pi
// over UART and (on the ESP32) from Wi-Fi:
//   V <vx mm/s> <vy mm/s> <wz deg/s>   walk      S   stand still
// With no command for a second it stops. Pin numbers come from the schematic (pins.h); each joint's travel
// and its servo's driver and channel from the design (robot_model.h). Both are generated: change the design.
#include <Wire.h>
#include "pins.h"
#include "config.h"
#include "servos.h"
#include "kinematics.h"
#include "gait.h"

#if defined(ARDUINO_ARCH_ESP32)
#include <WiFi.h>
#include <WiFiUdp.h>
const char *AP_NAME = "Hexapod-H1";
const char *AP_PASSWORD = "walk-with-me";   // change it before you take the robot out
const uint16_t UDP_PORT = 4210;
WiFiUDP udp;
#define PI_LINK Serial2
#else
#define PI_LINK Serial
#endif

const uint32_t COMMAND_TIMEOUT_MS = 1000;
const uint32_t FRAME_MS = 20;   // 50 Hz, one servo frame
uint32_t lastCommandAt = 0, lastFrameAt = 0;
char line[48];
uint8_t lineLength = 0;

void handle(const char *text) {
  if (text[0] == 'V') {
    char *end;
    gait::command.vx = strtod(text + 1, &end);
    gait::command.vy = strtod(end, &end);
    gait::command.wz = strtod(end, &end);
    lastCommandAt = millis();
  } else if (text[0] == 'S') {
    gait::command = gait::Command();
  }
}

void readLines(Stream &in) {
  while (in.available()) {
    char c = in.read();
    if (c == '\\n' || c == '\\r') {
      line[lineLength] = 0;
      if (lineLength) handle(line);
      lineLength = 0;
    } else if (lineLength < sizeof(line) - 1) {
      line[lineLength++] = c;
    }
  }
}

void setup() {
  digitalWrite(PIN_SERVO_EN, HIGH);   // preload the disabled level before enabling the output driver
  pinMode(PIN_SERVO_EN, OUTPUT);
  Serial.begin(115200);
#if defined(ARDUINO_ARCH_ESP32)
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  PI_LINK.begin(115200, SERIAL_8N1, PIN_PI_TO_ESP, PIN_ESP_TO_PI);
  WiFi.softAP(AP_NAME, AP_PASSWORD);
  udp.begin(UDP_PORT);
#else
  Wire.begin();
#endif
  Wire.setClock(400000);
  servos::begin();
  const bool standing = gait::update(0);
  if (standing && servos::healthy) digitalWrite(PIN_SERVO_EN, LOW);
  else { servos::healthy = false; Serial.println("Servo outputs disabled: pose or I2C initialization failed."); }
}

void loop() {
  if (!servos::healthy) { digitalWrite(PIN_SERVO_EN, HIGH); delay(10); return; }
  readLines(PI_LINK);
#if defined(ARDUINO_ARCH_ESP32)
  int size = udp.parsePacket();
  if (size > 0) {
    char packet[48];
    int n = udp.read(packet, sizeof(packet) - 1);
    packet[n > 0 ? n : 0] = 0;
    handle(packet);
  }
#endif
  uint32_t now = millis();
  if (now - lastCommandAt > COMMAND_TIMEOUT_MS) gait::command = gait::Command();
  if (now - lastFrameAt >= FRAME_MS) {
    if (!gait::update((now - lastFrameAt) / 1000.0f)) servos::healthy = false;
    if (!servos::healthy) digitalWrite(PIN_SERVO_EN, HIGH);
    lastFrameAt = now;
  }
}
`;

export const esp32Firmware = (drivers: ServoDrivers): Record<string, string> => ({ 'main.ino': main, 'config.h': config(drivers), 'servos.h': servos, 'kinematics.h': kinematics, 'gait.h': gait });
