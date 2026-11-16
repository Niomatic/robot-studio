import { expect, it } from 'vitest';
import { z } from 'zod';
import { applyCommand } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { registerPcbConfigurationTools } from './pcbConfigurationTools';

it('roundtrips explicit class assignments and guarded replacement through the actual configuration MCP tools', () => {
  let project = electricalFixture();
  const tools = new Map<string, { parse(value: unknown): any; call(value: any): any }>();
  const register: ToolRegistrar = (name, options, call) => tools.set(name, { parse: (value) => z.object(options.input ?? {}).parse(value), call });
  registerPcbConfigurationTools(register, { store: { get project() { return project; } } } as unknown as McpContext, (command) => {
    const result = applyCommand(project, command, fixtureLookup(project)); project = result.project; return result.result;
  });
  const netClasses = { classes: [{ id: 'DATA', name: 'Control', minWidth: .15, trackWidth: .25, maxWidth: .5, clearance: .3 }], assignments: [{ netId: project.nets[0].id, classId: 'DATA' }] };
  const setter = tools.get('set_pcb_configuration')!, getter = tools.get('get_pcb_configuration')!;
  const args = { projectId: project.id, boardId: 'PCB1', configuration: { netClasses }, expected: { netClasses: null } };
  setter.call(setter.parse(args));
  expect(getter.call({ boardId: 'PCB1' }).netClasses).toEqual(netClasses);
  expect(() => setter.call(setter.parse(args))).toThrow(/changed/);
  expect(() => setter.parse({ ...args, configuration: { netClasses: { ...netClasses, classes: [{ ...netClasses.classes[0], inventedRule: true }] } } })).toThrow();
});
