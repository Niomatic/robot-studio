import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PoseTrack } from '@core/samples/tripod/behaviour';
import { tripodFirmware, visionFirmware } from '@core/samples/tripod/firmware';
import { findInterpreters } from '../python/interpreters';

const vswhere = 'C:/Program Files (x86)/Microsoft Visual Studio/Installer/vswhere.exe';
const installation = process.platform === 'win32' && existsSync(vswhere)
  ? execFileSync(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8', windowsHide: true }).trim() : '';
const python = (await findInterpreters())[0]?.path;
let folder: string;

// Parser tests need deterministic pose data, not a native CAD assembly. All C++ functions
// under test and both generated headers are emitted by the production firmware generator.
const joints = ['T1', 'T2', 'T3'].flatMap((leg) => ['coxa', 'femur', 'tibia'].map((segment) => `${leg} ${segment}`));
const tracks: PoseTrack[] = [0, 1, 2].map((n) => ({ name: `Fixture ${n}`, key: `Key${n}`, frames: Array.from({ length: 17 }, (_, i) => ({ at: i / 2, joints: Object.fromEntries(joints.map((joint) => [joint, Math.sin(i * Math.PI / 8) * 3])) })) }));

const arduino = `#pragma once
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <string>
const int HIGH=1, LOW=0, OUTPUT=1, SERIAL_8N1=0;
const float PI=3.14159265358979323846f;
inline uint32_t clockMs=0;
inline int outputLevel=HIGH;
inline uint32_t millis(){return clockMs;}
inline void delay(int ms){clockMs+=ms;}
inline void digitalWrite(int,int level){outputLevel=level;}
inline void pinMode(int,int){}
template<class T> T min(T a,T b){return a<b?a:b;}
template<class T> T constrain(T x,T a,T b){return x<a?a:(x>b?b:x);}
struct Stream {
  std::string input, output; size_t offset=0;
  int available(){return (int)(input.size()-offset);}
  int read(){return available()?input[offset++]:-1;}
  void feed(const std::string& text){input+=text;}
  void begin(int,int=0,int=0,int=0){}
  void println(const char* text){output+=text;output+='\\n';}
};
inline Stream Serial, Serial2;
`;

const wire = `#pragma once
#include "Arduino.h"
struct Bus {
  uint8_t cursor=0;
  void begin(int,int){} void setClock(int){} void setTimeOut(int){}
  void beginTransmission(uint8_t){} void write(uint8_t){} void write(const uint8_t*,size_t){}
  int endTransmission(bool=true){return 0;}
  int requestFrom(uint8_t,uint8_t count){cursor=0;return count;}
  int read(){const uint8_t level[]={0,0,0,0,0x40,0};return level[cursor++%6];}
};
inline Bus Wire;
`;

const fixture = `#include <cstdio>
#include "main.ino"
void check(bool ok,const char* message){if(!ok){std::fprintf(stderr,"%s\\n",message);std::exit(2);}}
void livePose(){armed=true;active=1;started=400;lastCommand=100;lastFrame=100;digitalWrite(PIN_SERVO_EN,LOW);}
void pump(){readCommands(Serial,usbCommands);readCommands(Serial2,hostCommands);}
int main(int argc,char** argv){
  check(argc==2,"A scenario is required");
  const std::string test=argv[1];
  if(test=="invalid"){
    livePose();clockMs=2000;
    const char* invalid[]={"","M","M ","M x","M -1","M 3","M 1x","M 1 2","L 2"," H","noise"};
    for(const char* text:invalid){handle(text);check(lastCommand==100 && active==1 && started==400,"Invalid input changed motion or refreshed watchdog");}
    handle("M 2");check(active==2 && started==2000 && lastCommand==2000,"Valid pose command was rejected");
  }else if(test=="interleaved"){
    livePose();clockMs=2100;Serial.feed("M ");pump();
    check(armed && usbCommands.used==2,"Incomplete USB command must stay buffered");
    Serial2.feed("D\\n");pump();
    check(!armed && outputLevel==HIGH && lastCommand==2100,"UART D must disarm independently of partial USB input");
    Serial.feed("1\\n");pump();check(!armed && outputLevel==HIGH,"Completing USB M must not rearm");
  }else if(test=="overflow"){
    livePose();clockMs=2200;Serial.feed(std::string(80,'X')+"D\\n");pump();
    check(armed && lastCommand==100,"An overflowed line must be discarded as a whole");
    check(!usbCommands.overflow && usbCommands.used==0,"Newline must reset the overflowed buffer");
    Serial.feed("D\\r\\n");pump();check(!armed && outputLevel==HIGH && lastCommand==2200,"The next valid line must recover after overflow");
  }else if(test=="noise-watchdog"){
    livePose();clockMs=10120;Serial.feed("M \\nL 9\\nnoise\\n");loop();
    check(lastCommand==100,"Invalid noise refreshed the watchdog");
    check(active==-1,"Invalid noise prevented the elapsed watchdog from stopping motion");
    for(uint8_t i=0;i<JOINTS;++i)check(target[i]==0,"Watchdog must request neutral targets");
  }else if(test=="heartbeat"){
    livePose();clockMs=10120;Serial2.feed("H\\n");loop();
    check(lastCommand==10120 && active==1 && started==400,"Heartbeat must preserve pose and its phase while refreshing watchdog");
    clockMs=20141;loop();check(active==-1,"Motion must still time out after heartbeat traffic stops");
  }else if(test=="uncalibrated"){
    check(!hardware::CALIBRATED,"Shipped firmware must start uncalibrated");
    setup();check(!armed && outputLevel==HIGH,"Boot must leave servo outputs disabled");
    clockMs+=20;Serial.feed("A\\n");loop();
    check(!armed && outputLevel==HIGH,"CALIBRATED=false must prevent arming even with healthy level hardware");
    check(Serial.output.find("Arming blocked")!=std::string::npos,"Calibration gate must explain the blocked arm");
  }else check(false,"Unknown scenario");
  return 0;
}
`;

describe.skipIf(!installation)('Tripod generated command parser on a native C++ host', () => {
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'robot-t2-fw-'));
    for (const [name, content] of Object.entries(tripodFirmware(tracks))) writeFileSync(join(folder, name), content);
    writeFileSync(join(folder, 'Arduino.h'), arduino);
    writeFileSync(join(folder, 'Wire.h'), wire);
    writeFileSync(join(folder, 'pins.h'), '#pragma once\nconst int PIN_SERVO_EN=25,PIN_PI_TO_ESP=16,PIN_ESP_TO_PI=17,PIN_I2C_SDA=21,PIN_I2C_SCL=22;\n');
    writeFileSync(join(folder, 'commands.cpp'), fixture);
    writeFileSync(join(folder, 'build.cmd'), `@echo off\r\ncall "${installation}\\VC\\Auxiliary\\Build\\vcvars64.bat" >nul\r\nif errorlevel 1 exit /b 1\r\ncl /nologo /EHsc /std:c++17 /I. /Fe:commands.exe commands.cpp > build.log 2>&1\r\nexit /b %errorlevel%\r\n`);
    try { execFileSync('cmd.exe', ['/d', '/c', 'build.cmd'], { cwd: folder, windowsHide: true, timeout: 45000, stdio: 'pipe' }); }
    catch (error) { throw new Error('Generated T2 firmware fixture compilation failed:\n' + readFileSync(join(folder, 'build.log'), 'utf8'), { cause: error }); }
  }, 50000);

  it.each(['invalid', 'interleaved', 'overflow', 'noise-watchdog', 'heartbeat', 'uncalibrated'])('%s', (scenario) => {
    const out = execFileSync(join(folder, 'commands.exe'), [scenario], { cwd: folder, windowsHide: true, timeout: 5000, encoding: 'utf8' });
    expect(out).toBe('');
  });

  afterAll(() => {
    if (folder && resolve(dirname(folder)) === resolve(tmpdir()) && basename(folder).startsWith('robot-t2-fw-')) rmSync(folder, { recursive: true, force: true });
  });
});

it.skipIf(!python)('compiles and self-checks the generated Pi camera program without camera or serial access', () => {
  const directory = mkdtempSync(join(tmpdir(), 'robot-t2-python-'));
  try {
    for (const [name, content] of Object.entries(visionFirmware())) writeFileSync(join(directory, name), content);
    execFileSync(python!, ['-m', 'py_compile', 'main.py'], { cwd: directory, windowsHide: true, timeout: 10000, stdio: 'pipe' });
    const out = execFileSync(python!, ['main.py', '--self-check'], { cwd: directory, windowsHide: true, timeout: 10000, encoding: 'utf8' });
    expect(out).toMatch(/T2 Camera Module 3: CSI-2 standard-to-mini cable, Picamera2, snapshot output/);
  } finally {
    if (resolve(dirname(directory)) === resolve(tmpdir()) && basename(directory).startsWith('robot-t2-python-')) rmSync(directory, { recursive: true, force: true });
  }
});
