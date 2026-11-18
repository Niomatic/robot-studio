// End-to-end check of the Robot Studio MCP server, acting as a real MCP client.
//
//   npm run mcp:smoke              read-only checks against the running app
//   npm run mcp:smoke -- --demo    also builds a demo robot in a NEW project
//                                  (your current project stays saved on disk)
//   npm run mcp:smoke -- --demo --shot out.jpg   …and saves a screenshot
//
// The app must be running (npm run dev).
import { writeFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const url = process.env.ROBOT_STUDIO_MCP ?? 'http://127.0.0.1:7801/mcp';
const demo = process.argv.includes('--demo');
const shotIndex = process.argv.indexOf('--shot');
const shotPath = shotIndex > 0 ? process.argv[shotIndex + 1] : null;

const client = new Client({ name: 'robot-studio-smoke', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(url)));

let failures = 0;
const check = (ok, label, detail = '') => {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

async function raw(name, args = {}) {
  return client.callTool({ name, arguments: args });
}

async function call(name, args = {}) {
  const r = await raw(name, args);
  const text = r.content.find((c) => c.type === 'text')?.text ?? '';
  if (r.isError) throw new Error(`${name} failed: ${text}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// ───────────── read-only ─────────────
console.log(`\nMCP endpoint: ${url}`);
const { tools } = await client.listTools();
check(tools.length >= 30, 'tools/list', `${tools.length} tools`);

const project = await call('get_project');
check(typeof project.name === 'string', 'get_project', `"${project.name}", ${project.parts.length} parts`);

const bearings = await call('search_catalog', { query: '608' });
check(bearings.modules.some((m) => m.id === 'bearing.ball.608zz'), 'search_catalog "608"', `${bearings.total} hits`);

const steppers = await call('search_catalog', { query: 'nema17', category: 'motor' });
check(steppers.total >= 3, 'search_catalog nema17 motors', `${steppers.total} hits`);

const mod = await call('get_module', { moduleId: 'bearing.ball.608zz' });
check(mod.specs.bore_mm === 8 && mod.specs.outer_diameter_mm === 22 && mod.specs.width_mm === 7, 'get_module 608ZZ is 8×22×7');

const bad = await raw('add_part', { moduleId: 'does.not.exist' });
check(bad.isError === true, 'invalid module id is rejected with a message', bad.content[0]?.text?.slice(0, 60));

const templates = await call('list_templates');
check(templates.templates.length >= 6, 'list_templates', templates.templates.map((t) => t.id).join(', '));

// ───────────── demo build ─────────────
if (demo) {
  console.log('\nBuilding the demo robot…');
  await call('new_project', { name: 'Demo — stepper belt drive' });
  await call('set_project_info', { description: 'A NEMA 17 on an L-mount driving a GT2 pulley, controlled by an Arduino Nano through an A4988. Built entirely over MCP by scripts/mcp-smoke.mjs.' });

  const base = await call('create_parametric_part', { template: 'plate', name: 'Base plate', params: { width: 170, depth: 100, thickness: 4, holes_x: 4, holes_y: 3, hole_diameter: 4.3, hole_inset: 8 } });
  const P1 = base.part.id;
  await call('update_part', { partId: P1, position: [0, 0, 0] });

  const mount = await call('create_parametric_part', { template: 'nema17_mount', name: 'Motor mount', material: 'steel' });
  const P2 = mount.part.id;
  // Mated, the mount is held where the plate's port puts it: a mate is a constraint (brief 32), it is not slid along afterwards.
  await call('mate_parts', { a: `${P1}.top`, b: `${P2}.base` });

  const M1 = (await call('add_part', { moduleId: 'motor.stepper.nema17-40', name: 'X axis motor' })).id;
  const mated = await call('mate_parts', { a: `${P2}.motor_face`, b: `${M1}.face` });
  check(Math.abs(mated.position[2] - 32) < 0.01, 'motor sits at the mount shaft height', `z = ${mated.position[2]}`);

  const T1 = (await call('add_part', { moduleId: 'transmission.pulley.gt2-20t-b5', name: 'Drive pulley' })).id;
  await call('mate_parts', { a: `${M1}.shaft`, b: `${T1}.bore`, offset: 5 });
  const pulley = await call('get_part', { partId: T1 });
  const shaft = (await call('get_part', { partId: M1 })).ports.find((p) => p.id === 'shaft');
  const bore = pulley.ports.find((p) => p.id === 'bore');
  const coaxial = Math.abs(bore.worldPosition[1] - shaft.worldPosition[1]) < 0.01 && Math.abs(bore.worldPosition[2] - shaft.worldPosition[2]) < 0.01;
  check(coaxial, 'pulley bore is coaxial with the motor shaft', `bore at ${JSON.stringify(bore.worldPosition)}`);

  // Moving the plate must carry the mount, the motor and the pulley mated to it (a mated part itself is held).
  const before = (await call('get_part', { partId: T1 })).position;
  await call('update_part', { partId: P1, position: [5, 0, 0] });
  const after = (await call('get_part', { partId: T1 })).position;
  check(Math.abs(after[0] - before[0] - 5) < 0.01, 'mated parts follow their parent', `pulley x ${before[0]} → ${after[0]}`);

  const U1 = (await call('add_part', { moduleId: 'controller.arduino-nano', position: [-62, 20, 14.5] })).id;
  const DRV1 = (await call('add_part', { moduleId: 'driver.stepper.a4988', position: [-36, 28, 14.5] })).id;
  const BT1 = (await call('add_part', { moduleId: 'power.battery.lipo-3s-2200', position: [-20, -75, 0] })).id;

  await call('connect_pins', { pins: [`${BT1}.+`, `${U1}.VIN`, `${DRV1}.VMOT`], netName: 'VBAT' });
  await call('connect_pins', { pins: [`${BT1}.-`, `${U1}.GND`, `${DRV1}.GND`, `${DRV1}.GND_2`] });
  await call('connect_pins', { pins: [`${U1}.5V`, `${DRV1}.VDD`] });
  await call('connect_pins', { pins: [`${U1}.D2`, `${DRV1}.DIR`] });
  await call('connect_pins', { pins: [`${U1}.D3`, `${DRV1}.STEP`] });
  await call('connect_pins', { pins: [`${U1}.D4`, `${DRV1}.EN`] });
  await call('connect_pins', { pins: [`${DRV1}.RST`, `${DRV1}.SLP`] });
  await call('connect_pins', { pins: [`${DRV1}.1A`, `${M1}.A+`] });
  await call('connect_pins', { pins: [`${DRV1}.1B`, `${M1}.A-`] });
  await call('connect_pins', { pins: [`${DRV1}.2A`, `${M1}.B+`] });
  await call('connect_pins', { pins: [`${DRV1}.2B`, `${M1}.B-`] });

  const nets = await call('list_nets');
  check(nets.some((n) => n.name === 'GND') && nets.some((n) => n.name === 'VBAT') && nets.some((n) => n.name === '5V'), 'power nets are named', nets.map((n) => n.name).join(', '));

  const pinMap = await call('get_pin_map', { partId: U1 });
  check(pinMap.assignments.some((a) => a.define === `PIN_${DRV1}_STEP` && a.gpio === '3'), 'pin map follows the wiring', pinMap.assignments.map((a) => `${a.define}=${a.gpio}`).join(' '));

  await call('write_firmware', {
    partId: U1,
    path: 'main.ino',
    content: `// ${U1} — drives the X axis stepper through the A4988 (${DRV1}).
// Pin numbers come from the schematic: see pins.h (generated).
#include "pins.h"

const unsigned int STEPS_PER_REV = 200 * 16;  // 1.8° motor, 1/16 microstepping
const unsigned int STEP_DELAY_US = 400;

void setup() {
  pinMode(PIN_${DRV1}_STEP, OUTPUT);
  pinMode(PIN_${DRV1}_DIR, OUTPUT);
  pinMode(PIN_${DRV1}_EN, OUTPUT);
  digitalWrite(PIN_${DRV1}_EN, LOW);  // enable the driver (active low)
}

void rotate(bool clockwise, unsigned long steps) {
  digitalWrite(PIN_${DRV1}_DIR, clockwise ? HIGH : LOW);
  for (unsigned long i = 0; i < steps; i++) {
    digitalWrite(PIN_${DRV1}_STEP, HIGH);
    delayMicroseconds(STEP_DELAY_US);
    digitalWrite(PIN_${DRV1}_STEP, LOW);
    delayMicroseconds(STEP_DELAY_US);
  }
}

void loop() {
  rotate(true, STEPS_PER_REV);
  delay(500);
  rotate(false, STEPS_PER_REV);
  delay(500);
}
`,
  });
  const src = await call('read_firmware', { partId: U1, path: 'pins.h' });
  check(typeof src === 'string' && src.includes(`#define PIN_${DRV1}_STEP`), 'pins.h is generated');

  // Firmware: the guided flow is always there; compiling is checked when the toolchain is installed.
  const toolchain = await call('get_toolchain');
  const flowOf = (t) => t.controllers.find((c) => c.partId === U1).programFlow;
  check(flowOf(toolchain).map((s) => s.step).join(',') === 'toolchain,package,compile,programmer,port,upload', 'program flow lists every step to a running board');
  const canCompile = toolchain.available && toolchain.cores.some((c) => c.id === 'arduino:avr');
  if (!canCompile) {
    const refused = await raw('build_firmware', { partId: U1 });
    check(refused.isError === true && /not installed/.test(refused.content[0].text), 'build without a toolchain explains what is missing', refused.content[0].text.slice(0, 70));
  } else {
    const built = await call('build_firmware', { partId: U1 });
    check(built.ok && built.size?.flash > 0, 'firmware compiles', built.summary);
    const good = await call('read_firmware', { partId: U1, path: 'main.ino' });
    await call('write_firmware', { partId: U1, path: 'main.ino', content: good.replace('void loop() {', 'void loop() {\n  undeclared_thing = 1;') });
    const broken = await call('build_firmware', { partId: U1 });
    const where = broken.diagnostics.find((d) => d.severity === 'error');
    check(!broken.ok && where?.file === 'main.ino' && where.line > 20, 'a compile error points at the file and line', where ? `${where.file}:${where.line} ${where.message}` : 'no diagnostic');
    await call('write_firmware', { partId: U1, path: 'main.ino', content: good });
    check((await call('build_firmware', { partId: U1 })).ok, 'and compiles again once fixed');
    await call('set_firmware_target', { partId: U1, port: 'COM99' });
    const port = flowOf(await call('get_toolchain')).find((s) => s.step === 'port');
    check(port.state === 'todo' && port.detail.includes('COM99'), 'a chosen port that is not connected is reported, not flashed', port.detail);
    await call('set_firmware_target', { partId: U1, port: '' });
  }

  await call('set_pcb_board', { width: 90, height: 70 });
  const placed = await call('autoplace_pcb');
  check(placed.placed.length === 4, 'PCB autoplace', placed.placed.join(', '));
  const pcb = await call('get_pcb');
  check(pcb.unrouted.length > 0 && pcb.pads.length > 0, 'ratsnest lists the connections to route', `${pcb.unrouted.length} unrouted, ${pcb.pads.length} pads`);

  const checks = await call('run_checks');
  check(checks.issues.every((i) => i.severity !== 'error'), 'run_checks: no errors', `${checks.count} issue(s)`);
  for (const i of checks.issues) console.log(`         ${i.severity}: ${i.message}`);

  const bom = await call('get_bom');
  check(bom.parts === 7, 'get_bom', `${bom.parts} parts, ${bom.total_mass_g} g`);

  await call('undo');
  await call('redo');
  await call('set_ui_state', { workspace: 'assembly', selection: [M1] });

  if (shotPath) {
    const shot = await raw('capture_view', { workspace: 'assembly' });
    const image = shot.content.find((c) => c.type === 'image');
    check(!!image, 'capture_view returns an image');
    if (image) {
      writeFileSync(shotPath, Buffer.from(image.data, 'base64'));
      console.log(`         saved ${shotPath}`);
    }
  }
  await call('set_ui_state', { selection: [] });
}

await client.close();
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
