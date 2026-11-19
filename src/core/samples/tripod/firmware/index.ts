import type { PoseTrack } from '../behaviour';
import { driversHeader } from './drivers';
import { poseHeader } from './poses';

const main = `#include <Arduino.h>
#include <Wire.h>
#include <math.h>
#include "commands.h"
#include "drivers.h"
#include "poses.h"
// BENCH CALIBRATION REQUIRED: no automatic arming or unsupported walking gait.
bool armed=false, lightsOn=true, lightReady=false;
int8_t active=-1;
uint32_t started=0, lastFrame=0, lastCommand=0;
float current[JOINTS]={0}, target[JOINTS]={0};
void stopMotion() { active=-1; for(uint8_t i=0;i<JOINTS;++i) target[i]=0; }
void handle(const char *text) {
  bool accepted=true;
  if (!strcmp(text,"A")) {
    if (!hardware::CALIBRATED) Serial.println("Arming blocked: calibrate all servo signs, trims and pulse scale, then set CALIBRATED in drivers.h.");
    else if (hardware::healthy && hardware::level()) { stopMotion(); armed=true; digitalWrite(PIN_SERVO_EN,LOW); }
  } else if (!strcmp(text,"D")) { armed=false; digitalWrite(PIN_SERVO_EN,HIGH); }
  else if (!strcmp(text,"S")) stopMotion();
  else if (!strcmp(text,"H")) { /* Host heartbeat preserves the current pose. */ }
  else if (!strcmp(text,"L 0") || !strcmp(text,"L 1")) {
    lightsOn = text[2]=='1'; if (lightReady) lightReady=lights::set(lightsOn);
  } else if (text[0]=='M' && text[1]==' ' && armed) {
    char *end; long number=strtol(text+2,&end,10);
    if (end!=text+2 && *end==0 && number>=0 && number<TRACKS) { active=(int8_t)number; started=millis(); }
    else accepted=false;
  } else accepted=false;
  if(accepted) lastCommand=millis();
}
CommandBuffer usbCommands, hostCommands;
void readCommands(Stream &stream, CommandBuffer &buffer) {
  while(stream.available()) {
    char c=(char)stream.read();
    if(c=='\\n'||c=='\\r') { if(!buffer.overflow && buffer.used){buffer.line[buffer.used]=0;handle(buffer.line);}buffer.used=0;buffer.overflow=false; }
    else if(buffer.used<sizeof(buffer.line)-1 && !buffer.overflow) buffer.line[buffer.used++]=c;
    else buffer.overflow=true;
  }
}
void setup() {
  digitalWrite(PIN_SERVO_EN,HIGH); pinMode(PIN_SERVO_EN,OUTPUT);
  Serial.begin(115200);
  Serial2.begin(115200,SERIAL_8N1,PIN_PI_TO_ESP,PIN_ESP_TO_PI);
  Wire.begin(PIN_I2C_SDA,PIN_I2C_SCL); Wire.setClock(400000); Wire.setTimeOut(20);
  hardware::begin();
  for(uint8_t i=0;i<JOINTS;++i) hardware::servo(i,0);
  lightReady=lights::begin(); if(lightReady) lightReady=lights::set(true);
  Serial.println("T2 ready, DISARMED. Bench calibrate first. A arm, M 0..2 pose, S neutral, D outputs off, L 0/1 lights, H heartbeat.");
  lastFrame=lastCommand=millis();
}
void loop() {
  readCommands(Serial,usbCommands); readCommands(Serial2,hostCommands);
  uint32_t now=millis();
  if(now-lastFrame<20) return;
  float dt=min((now-lastFrame)*.001f,.05f); lastFrame=now;
  if (!hardware::healthy || (armed && !hardware::level())) { armed=false; hardware::fault(); }
  if(!armed) return;
  if(now-lastCommand>10000) stopMotion();
  if(active>=0) samplePose((uint8_t)active,(now-started)*.001f,target);
  for(uint8_t i=0;i<JOINTS;++i) {
    float wanted=constrain(target[i],MINIMUM[i%3],MAXIMUM[i%3]);
    current[i]+=constrain(wanted-current[i],-20*dt,20*dt);
    hardware::servo(i,current[i]);
  }
}
`;

export function tripodFirmware(tracks: PoseTrack[]): Record<string, string> {
  return { 'main.ino': main, 'poses.h': poseHeader(tracks), 'drivers.h': driversHeader,
    // Arduino inserts .ino prototypes before local type declarations; keep their types in an include.
    'commands.h': '#pragma once\nstruct CommandBuffer { char line[40]; uint8_t used=0; bool overflow=false; };\n',
  };
}

export const visionFirmware = (): Record<string, string> => ({ 'main.py': `"""T2 Camera Module 3 snapshot tool, run on the Pi with Raspberry Pi OS and python3-picamera2."""
import argparse
import os
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot', default='t2-camera.jpg')
    parser.add_argument('--self-check', action='store_true')
    parser.add_argument('--command', help='Send A, M 0/1/2, S, D, H or L 0/1 over the Pi 3.3 V UART')
    parser.add_argument('--serial', default='/dev/serial0')
    args = parser.parse_args()
    if args.self_check:
        print('T2 Camera Module 3: CSI-2 standard-to-mini cable, Picamera2, snapshot output')
        return
    if args.command is not None:
        import termios
        if args.command not in ('A', 'M 0', 'M 1', 'M 2', 'S', 'D', 'H', 'L 0', 'L 1'):
            parser.error('Unsupported controller command')
        descriptor = os.open(args.serial, os.O_RDWR | os.O_NOCTTY)
        try:
            attributes = termios.tcgetattr(descriptor)
            attributes[0] = attributes[1] = attributes[3] = 0
            attributes[2] = termios.CS8 | termios.CREAD | termios.CLOCAL
            attributes[4] = attributes[5] = termios.B115200
            termios.tcsetattr(descriptor, termios.TCSANOW, attributes)
            os.write(descriptor, (args.command + '\\n').encode('ascii'))
            termios.tcdrain(descriptor)
        finally:
            os.close(descriptor)
        return
    from picamera2 import Picamera2
    camera = Picamera2()
    try:
        camera.configure(camera.create_still_configuration(main={'size': (2304, 1296)}))
        camera.start()
        camera.capture_file(str(Path(args.snapshot)))
    finally:
        camera.stop()
        camera.close()

if __name__ == '__main__':
    main()
` });
