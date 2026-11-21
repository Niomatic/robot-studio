import { expect, it } from 'vitest';
import { z } from 'zod';
import { applyCommand } from '@core/commands';
import { createProject } from '@core/project';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerAiDestinationTools } from './aiDestinationTools';

it('lets an MCP agent define, update and select a destination through the project commands', () => {
  const lookup = () => undefined;
  let { project } = applyCommand(createProject('Camera robot'), {
    type: 'ai.model.set', id: 'camera', name: 'Camera', task: 'vision', format: 'onnx',
    origin: { kind: 'file' }, files: [{ path: 'camera.onnx', bytes: 1 }], main: 'camera.onnx',
  }, lookup);
  const tools = new Map<string, (input: unknown) => unknown>();
  const register: ToolRegistrar = (name, options, call) => {
    const schema = z.strictObject(options.input ?? {});
    tools.set(name, (input) => call(schema.parse(input) as Parameters<typeof call>[0]));
  };
  registerAiDestinationTools(register, { store: { get project() { return project; } } } as McpContext, (command) => {
    const change = applyCommand(project, command, lookup);
    project = change.project;
    return change.result;
  });
  const define = tools.get('define_ai_destination')!;
  const select = tools.get('select_ai_destination')!;
  const list = tools.get('list_ai_destinations')!;
  const destination = { id: 'workshop', name: 'Workshop PC', kind: 'workstation', access: 'local', formats: ['onnx'] };
  expect(define({ destination })).toEqual({ destination });
  expect(define({ destination: { ...destination, name: 'Workshop GPU computer' } })).toMatchObject({ destination: { name: 'Workshop GPU computer' } });
  expect(select({ model: 'Camera', destination: 'workshop' })).toMatchObject({ destination: { id: 'workshop' } });
  expect(list({})).toMatchObject({ selections: [{ model: 'camera', destination: 'workshop' }] });
  expect(() => define({ destination: { ...destination, address: 'remote.example.test' } })).toThrow(/cannot specify an address/);
  expect(() => define({ destination: { ...destination, run: 'not a destination field' } })).toThrow();
  const lan = { ...destination, id: 'lan-pc', name: 'LAN computer', access: 'lan', address: '192.168.1.42', port: 8765 };
  expect(define({ destination: lan })).toMatchObject({ destination: lan });
  expect(select({ model: 'Camera', destination: lan.id })).toMatchObject({ destination: lan });
  expect(() => define({ destination: { ...lan, address: '8.8.8.8' } })).toThrow(/private IPv4/);
  expect(() => define({ destination: { ...lan, port: '8765' } })).toThrow();
  expect(() => define({ destination: { ...lan, token: 'session-only' } })).toThrow();
  expect(select({ model: 'camera', destination: null })).toMatchObject({ destination: { id: 'this-computer' } });
});
