// Hexapod H1 — gait controller.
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
    if (c == '\n' || c == '\r') {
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
