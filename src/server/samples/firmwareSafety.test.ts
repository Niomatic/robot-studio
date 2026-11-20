import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generatedSource } from '@core/codegen';
import { esp32Firmware } from '@core/samples/hexapod/firmware/esp32';
import { ProjectStore } from '../store';

const vswhere = 'C:/Program Files (x86)/Microsoft Visual Studio/Installer/vswhere.exe';
const installation = process.platform === 'win32' && existsSync(vswhere)
  ? execFileSync(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8', windowsHide: true }).trim() : '';
let folder: string;

/** Execute the actual generated C++, with a deterministic GPIO/I2C fixture instead of hardware. */
describe.skipIf(!installation)('generated servo firmware fail-safe on a native C++ host', () => {
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'robot-pcb-fw-safety-'));
    // The robot model the firmware reads its channels and travel from, generated from the shipped sample's own wiring.
    const data = mkdtempSync(join(tmpdir(), 'robot-pcb-fw-data-'));
    try {
      const store = new ProjectStore(data);
      store.openCopy(join(process.cwd(), 'samples', 'hexapod'), 'test');
      const { project, lookup } = store;
      const driver = (side: string) => project.parts.find((p) => lookup(p.moduleId)?.category === 'driver' && p.name.toLowerCase().includes(side))!.id;
      const esp = project.parts.find((p) => lookup(p.moduleId)?.programmable && lookup(p.moduleId)!.programmable!.platform !== 'linux')!;
      for (const [name, content] of Object.entries(esp32Firmware({ L: driver('left'), R: driver('right') }))) writeFileSync(join(folder, name), content);
      writeFileSync(join(folder, 'robot_model.h'), generatedSource(project, lookup, esp.id, 'robot_model.h')!);
    } finally {
      rmSync(data, { recursive: true, force: true });
    }
    writeFileSync(join(folder, 'pins.h'), '#pragma once\nconst int PIN_SERVO_EN = 25;\n');
    writeFileSync(join(folder, 'Arduino.h'), `#pragma once
#include <cstdint>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <tuple>
const int HIGH=1, LOW=0, OUTPUT=1;
const float PI=3.14159265358979323846f;
inline unsigned long clockMs=0;
inline int completedTx=0, outputLevel=-1;
inline std::vector<std::tuple<char,int,int>> gpio;
inline unsigned long millis(){ return clockMs; }
inline void delay(int ms){ clockMs+=ms; }
inline void digitalWrite(int, int level){ outputLevel=level; gpio.emplace_back('D',level,completedTx); }
inline void pinMode(int,int mode){ gpio.emplace_back('P',mode,completedTx); }
inline float radians(float x){ return x*PI/180; }
inline float degrees(float x){ return x*180/PI; }
template<class T> T constrain(T x,T a,T b){ return x<a?a:(x>b?b:x); }
struct Stream { int available(){return 0;} int read(){return -1;} void begin(int){} void println(const char*){} };
inline Stream Serial;
`);
    writeFileSync(join(folder, 'Wire.h'), `#pragma once
#include "Arduino.h"
struct Bus {
  int failAt=0;
  void begin(){} void setClock(int){} void beginTransmission(uint8_t){}
  template<class T> void write(T){}
  int endTransmission(){ ++completedTx; return completedTx==failAt?2:0; }
};
inline Bus Wire;
`);
    writeFileSync(join(folder, 'safety.cpp'), `#include <cstdio>
#include "main.ino"
void check(bool value,const char* message){ if(!value){ std::fprintf(stderr,"%s\\n",message); std::exit(2); } }
int main(int argc,char** argv){
  int failure=argc>1?std::atoi(argv[1]):0;
  Wire.failAt=failure;
  setup();
  check(gpio.size()>=2,"GPIO initialization missing");
  check(std::get<0>(gpio[0])=='D' && std::get<1>(gpio[0])==HIGH,"Disable must be preloaded before output mode");
  check(std::get<0>(gpio[1])=='P',"Output mode must follow disabled latch");
  if(failure){
    check(!servos::healthy && outputLevel==HIGH,"Initialization NACK must retain disabled output");
    check(completedTx==failure,"No further bus writes are allowed after a fault");
    for(const auto& event:gpio) check(!(std::get<0>(event)=='D' && std::get<1>(event)==LOW),"Failed startup enabled servos");
  }else{
    check(servos::healthy && outputLevel==LOW && completedTx==24,"Enable only after both drivers and all 18 safe PWM writes succeed");
    for(const auto& event:gpio) if(std::get<0>(event)=='D' && std::get<1>(event)==LOW) check(std::get<2>(event)==24,"Premature enable");
    Wire.failAt=25; clockMs=100; loop();
    check(!servos::healthy && outputLevel==HIGH && completedTx==25,"First runtime NACK must disable immediately and stop remaining writes");
  }
  int stopped=completedTx; clockMs+=100; loop();
  check(completedTx==stopped && outputLevel==HIGH,"Latched failure must not re-enable or retry motion");
  return 0;
}
`);
    writeFileSync(join(folder, 'build.cmd'), `@echo off\r\ncall "${installation}\\VC\\Auxiliary\\Build\\vcvars64.bat" >nul\r\nif errorlevel 1 exit /b 1\r\ncl /nologo /EHsc /std:c++17 /I. /Fe:safety.exe safety.cpp > build.log 2>&1\r\nexit /b %errorlevel%\r\n`);
    try { execFileSync('cmd.exe', ['/d', '/c', 'build.cmd'], { cwd: folder, windowsHide: true, timeout: 45000, stdio: 'pipe' }); }
    catch (error) { throw new Error('Native firmware fixture compilation failed:\n' + readFileSync(join(folder, 'build.log'), 'utf8'), { cause: error }); }
  }, 50000);

  it.each([0, 1, 7, 24])('keeps real outputs disabled on initialization/runtime I2C failure at transaction %i', (failure) => {
    expect(() => execFileSync(join(folder, 'safety.exe'), [String(failure)], { cwd: folder, windowsHide: true, timeout: 5000, stdio: 'pipe' })).not.toThrow();
  });

  afterAll(() => {
    if (folder && resolve(dirname(folder)) === resolve(tmpdir()) && basename(folder).startsWith('robot-pcb-fw-safety-')) rmSync(folder, { recursive: true, force: true });
  });
});
