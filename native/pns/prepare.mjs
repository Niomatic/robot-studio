import { readdirSync, readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const [source, destination] = process.argv.slice(2);
const commit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
if (commit !== 'e432beac2668303194ba2040274f9e5efe773fc0') throw new Error('The PNS engine must use official KiCad 10.0.8 source.');
mkdirSync(destination, { recursive: true });
const excluded = new Set(['pns_kicad_iface.cpp', 'pns_tool_base.cpp', 'router_tool.cpp', 'router_preview_item.cpp', 'router_status_view_item.cpp', 'pns_logger.cpp']);
for (const name of readdirSync(join(source, 'pcbnew/router'))) {
  if (!/\.(cpp|h)$/.test(name) || excluded.has(name)) continue;
  let text = readFileSync(join(source, 'pcbnew/router', name), 'utf8').replace(/\r\n/g, '\n');
  if (name === 'pns_router.cpp') {
    for (const header of ['gal/graphics_abstraction_layer.h', 'settings/settings_manager.h', 'pcb_painter.h', 'router_preview_item.h']) {
      const pattern = header.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp('^#include [<"]' + pattern + '[>"][ \\t]*$', 'gm'), '');
    }
    text = text.replace('namespace PNS {', 'namespace PNS {\nconstexpr int PNS_HEAD_TRACE = 1;\n');
  }
  if (name === 'pns_routing_settings.cpp') {
    text = text.replace('#include <settings/parameters.h>', '');
    const start = text.indexOf('    m_params.emplace_back('), end = text.indexOf('    LoadFromFile();', start) + '    LoadFromFile();'.length;
    if (start < 0 || end <= start) throw new Error('The pinned router settings constructor changed.');
    text = text.slice(0, start) + '    // Host settings arrive through the process protocol.\n' + text.slice(end);
  }
  if (name === 'pns_meander_placer.cpp') text = text.replace('#include <length_delay_calculation/tuning_profile_parameters_iface.h>', '');
  if (name === 'pns_logger.h') text = `#pragma once
#include <math/vector2d.h>
#include <vector>
#include "pns_sizes_settings.h"
namespace PNS { class ITEM; class LOGGER { public:
enum EVENT_TYPE { EVT_START_ROUTE, EVT_START_DRAG, EVT_FIX, EVT_MOVE, EVT_ABORT, EVT_TOGGLE_VIA, EVT_UNFIX, EVT_START_MULTIDRAG };
void Clear() {};
void Log(EVENT_TYPE, const VECTOR2I& = VECTOR2I(), const ITEM* = nullptr, const SIZES_SETTINGS* = nullptr, int = 0) {};
void LogM(EVENT_TYPE, const VECTOR2I& = VECTOR2I(), std::vector<ITEM*> = {}, const SIZES_SETTINGS* = nullptr, int = 0) {};
}; }
`;
  const path = join(destination, name);
  if (!existsSync(path) || readFileSync(path, 'utf8') !== text) writeFileSync(path, text);
}
// Compile the pinned pad/via clipping functions without the editor's board/delay services.
const lengthSource = readFileSync(join(source, 'pcbnew/length_delay_calculation/length_delay_calculation.cpp'), 'utf8').replace(/\r\n/g, '\n');
let clipping = lengthSource.slice(0, lengthSource.indexOf('#include')) + '\n#include <length_delay_calculation/length_delay_calculation.h>\n#include <geometry/circle.h>\n';
for (const method of ['findArcPadIntersection', 'clipLineToPad', 'OptimiseTraceInPad', 'clipLineToVia', 'OptimiseTraceInVia', 'IsPointInsideViaPad']) {
  const pattern = new RegExp('^(?:bool|void) LENGTH_DELAY_CALCULATION::' + method + '\\([\\s\\S]*?^}', 'm');
  const match = lengthSource.match(pattern);
  if (!match) throw new Error('Pinned native length clipping function is missing: ' + method);
  clipping += '\n' + match[0] + '\n';
}
const clippingPath = join(destination, 'native_length_clipping.cpp');
if (!existsSync(clippingPath) || readFileSync(clippingPath, 'utf8') !== clipping) writeFileSync(clippingPath, clipping);
