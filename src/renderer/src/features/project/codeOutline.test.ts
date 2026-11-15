import { describe, expect, it } from 'vitest';
import { codeLanguage, codeOutline } from './codeOutline';

const HEADER = `#pragma once
// Tripod gait: legs take turns
// carrying the body.
//
//   V <vx> <vy> <wz>   walk
#include <Arduino.h>
#include "config.h"

namespace gait {

struct Command {
  float vx = 0;
};

const uint16_t UDP_PORT = 4210;   // the port
const char *AP_NAME = "Hexapod {H1}";
#define PI_LINK Serial2
#define MAX(a, b) ((a) > (b) ? (a) : (b))

// Where the foot rests
// when standing.
inline void neutralFoot(uint8_t leg, float &x) {
  if (leg) { x = 1; }
  float inner(void);
}

void declared(int a);

/** Runs every frame. */
static bool update(float dt)
{
  return true;
}

}  // namespace gait

void setup() {
  for (int i = 0; i < 3; i++) {}
}
`;

describe('codeOutline', () => {
  it('tells the language by the name', () => {
    expect(codeLanguage('main.ino')).toBe('cpp');
    expect(codeLanguage('gait.h')).toBe('cpp');
    expect(codeLanguage('planner.py')).toBe('python');
    expect(codeLanguage('notes.txt')).toBe('text');
  });

  it('reads a C++ file: its opening comment, includes, types, constants and functions', () => {
    const outline = codeOutline('gait.h', HEADER);
    expect(outline.about).toEqual([{ text: 'Tripod gait: legs take turns carrying the body.' }, { text: 'V <vx> <vy> <wz>   walk', pre: true }]);
    expect(outline.includes).toEqual([
      { name: 'Arduino.h', local: false },
      { name: 'config.h', local: true },
    ]);
    expect(outline.types).toEqual([{ name: 'Command', kind: 'struct', line: 11 }]);
    expect(outline.constants.map((c) => [c.name, c.value])).toEqual([
      ['UDP_PORT', '4210'],
      ['AP_NAME', '"Hexapod {H1}"'],
      ['PI_LINK', 'Serial2'],
    ]);
    expect(outline.functions.map((f) => [f.name, f.args, f.line, f.doc])).toEqual([
      ['neutralFoot', 'uint8_t leg, float &x', 22, 'Where the foot rests when standing.'],
      ['update', 'float dt', 30, 'Runs every frame.'],
      ['setup', '', 37, null],
    ]);
  });

  it('reads a Python file: its docstring, imports, classes, constants and functions', () => {
    const text = `#!/usr/bin/env python3
"""Vision computer.

Steers toward free floor:

    V <vx> <vy> <wz>
"""
import time, cv2 as cv
from planner import steer
from .local import thing

LINK = "/dev/serial0"  # the port
SPEED_MM_S: int = 60


class Camera:
    def grab(self):
        pass


# Per column, how far the floor is free.
def free_floor(frame):
    return frame


def main() -> None:
    """Runs until stopped."""
    pass
`;
    const outline = codeOutline('main.py', text);
    expect(outline.about).toEqual([{ text: 'Vision computer.' }, { text: 'Steers toward free floor:' }, { text: 'V <vx> <vy> <wz>', pre: true }]);
    expect(outline.includes).toEqual([
      { name: 'time', local: false },
      { name: 'cv2', local: false },
      { name: 'planner', local: false },
      { name: '.local', local: true },
    ]);
    expect(outline.types).toEqual([{ name: 'Camera', kind: 'class', line: 16 }]);
    expect(outline.constants.map((c) => [c.name, c.value])).toEqual([
      ['LINK', '"/dev/serial0"'],
      ['SPEED_MM_S', '60'],
    ]);
    expect(outline.functions.map((f) => [f.name, f.line, f.doc])).toEqual([
      ['free_floor', 22, 'Per column, how far the floor is free.'],
      ['main', 26, 'Runs until stopped.'],
    ]);
  });
});
