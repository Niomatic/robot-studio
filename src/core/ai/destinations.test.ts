import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '../commands';
import { scopeOfCommand } from '../history';
import { packProject, toJson, readManifest, unpackProject } from '../package';
import { createProject, normalizeProject } from '../project';
import {
  AI_LAN_DEFAULT_PORT, LOCAL_AI_DESTINATION_ID, MAX_AI_DESTINATIONS, aiDestinationOf, checkedAiDestination,
  isLanAiDestination, isLocalAiDestination, isPrivateAiLanAddress, listAiDestinations, selectedAiDestination, type AiDestination,
} from './destinations';
import { aiModelOf } from './models';

const WORKSTATION: AiDestination = {
  id: 'vision-computer', name: 'Vision computer', kind: 'workstation', access: 'local',
  runtime: 'ONNX Runtime', platform: 'Windows x64', formats: ['onnx'],
};
const ENDPOINT: AiDestination = {
  id: 'cloud-camera', name: 'Cloud camera', kind: 'api', access: 'declared',
  runtime: 'Inference API', address: 'https://models.example.test/v1/infer', transport: 'HTTPS',
};
const LAN: AiDestination = {
  id: 'workshop-lan', name: 'Workshop LAN', kind: 'workstation', access: 'lan', address: '192.168.1.42', port: 8866,
};
const lookup = () => undefined;
const model = (): ReturnType<typeof applyCommand> => applyCommand(createProject('Vision robot'), {
  type: 'ai.model.set', id: 'vision', name: 'Vision', task: 'vision', format: 'onnx',
  origin: { kind: 'file' }, files: [{ path: 'vision.onnx', bytes: 1 }], main: 'vision.onnx',
}, lookup);

describe('AI deployment destinations', () => {
  it('uses This computer for old projects and classifies local eligibility strictly', () => {
    const { project } = model();
    expect(project.aiDestinations).toBeUndefined();
    expect(listAiDestinations(project)).toEqual([{
      id: LOCAL_AI_DESTINATION_ID, name: 'This computer', kind: 'workstation', access: 'local', runtime: 'ONNX Runtime', formats: ['onnx'],
    }]);
    expect(selectedAiDestination(project, aiModelOf(project, 'vision')).id).toBe(LOCAL_AI_DESTINATION_ID);
    expect(isLocalAiDestination(WORKSTATION)).toBe(true);
    expect(isLocalAiDestination({ ...WORKSTATION, access: 'declared' })).toBe(false);
    expect(isLocalAiDestination({ ...WORKSTATION, address: '127.0.0.1' })).toBe(false);
    expect(isLocalAiDestination({ ...WORKSTATION, kind: 'board' })).toBe(false);
  });

  it('validates declarations without embedding credentials or confusing a remote host with this computer', () => {
    expect(checkedAiDestination(ENDPOINT)).toEqual(ENDPOINT);
    const declaredWorkstation = { ...WORKSTATION, access: 'declared', address: ENDPOINT.address } as const;
    expect(checkedAiDestination(declaredWorkstation)).toEqual(declaredWorkstation);
    expect(isLanAiDestination(declaredWorkstation)).toBe(false);
    expect(() => checkedAiDestination({ ...ENDPOINT, address: 'https://user:secret@models.example.test/infer' })).toThrow(/cannot contain credentials/);
    expect(() => checkedAiDestination({ ...ENDPOINT, address: 'https://models.example.test/infer?key=secret' })).toThrow(/query parameters/);
    expect(() => checkedAiDestination({ ...WORKSTATION, address: 'workstation.lan' })).toThrow(/cannot specify an address/);
    expect(() => checkedAiDestination({ ...WORKSTATION, kind: 'board' })).toThrow(/Local access is for a workstation/);
    expect(() => checkedAiDestination({ ...WORKSTATION, id: LOCAL_AI_DESTINATION_ID })).toThrow(/built-in/);
    expect(() => checkedAiDestination({ ...WORKSTATION, name: 'Office\nPC' })).toThrow(/plain text/);
    expect(() => checkedAiDestination({ ...WORKSTATION, formats: ['unknown'] })).toThrow(/supported format names/);
  });

  it('accepts only canonical private IPv4 literals for LAN access', () => {
    for (const address of ['10.2.3.4', '172.16.0.1', '172.31.255.254', '192.168.1.42']) {
      expect(isPrivateAiLanAddress(address)).toBe(true);
    }
    for (const address of [
      '192.168.1.256', '192.168.01.42', '192.168.1.42\n', '192.168.1.42:8765', '192.168.1.4e1',
      'http://192.168.1.42', 'office.lan', '127.0.0.1', '0.0.0.0', '172.15.0.1', '172.32.0.1', '192.169.1.42', '::1',
    ]) {
      expect(isPrivateAiLanAddress(address), address).toBe(false);
    }
    expect(() => checkedAiDestination({ ...LAN, address: '172.32.0.1' })).toThrow(/private IPv4/);
    expect(() => checkedAiDestination({ ...LAN, address: undefined })).toThrow(/private IPv4/);
  });

  it('requires a valid LAN workstation and records the supported runtime', () => {
    const target = checkedAiDestination(LAN);
    expect(target).toEqual({ ...LAN, runtime: 'ONNX Runtime', formats: ['onnx'], transport: 'HTTP over LAN' });
    expect(isLanAiDestination(target)).toBe(true);
    expect(isLocalAiDestination(target)).toBe(false);
    expect(checkedAiDestination({ ...LAN, port: undefined }).port).toBe(AI_LAN_DEFAULT_PORT);
    expect(isLanAiDestination({ ...target, port: 0 })).toBe(false);
    for (const port of [0, 443, 65536, 8765.5, '8765', null]) {
      expect(() => checkedAiDestination({ ...LAN, port })).toThrow(/LAN port must be a whole number/);
    }
    expect(() => checkedAiDestination({ ...LAN, kind: 'board' })).toThrow(/LAN access is for a workstation/);
    expect(() => checkedAiDestination({ ...LAN, runtime: 'TensorRT' })).toThrow(/uses ONNX Runtime/);
    expect(() => checkedAiDestination({ ...LAN, formats: ['tflite'] })).toThrow(/supports ONNX models/);
    expect(checkedAiDestination({ ...LAN, token: 'session-only' })).not.toHaveProperty('token');
  });

  it('updates and selects an identity, then saves and reloads it with the model', () => {
    let { project } = model();
    const run = (command: Command) => { project = applyCommand(project, command, lookup).project; };
    run({ type: 'ai.destination.set', destination: ENDPOINT });
    run({ type: 'ai.destination.set', destination: LAN });
    const select = { type: 'ai.destination.select', model: 'Vision', destination: ENDPOINT.id } as const;
    expect(scopeOfCommand(select)).toBe('ai');
    run(select);
    run({ type: 'ai.destination.set', destination: { ...ENDPOINT, name: 'Vision service' } });
    run({ type: 'ai.model.set', id: 'vision', description: 'Colour check' });
    expect(aiModelOf(project, 'vision')).toMatchObject({ destination: ENDPOINT.id, description: 'Colour check' });
    expect(aiModelOf(project, 'vision').runsOn).toBeUndefined();
    expect(selectedAiDestination(project, aiModelOf(project, 'vision')).name).toBe('Vision service');
    expect(() => run({ ...select, destination: 'unknown' })).toThrow(/defined in this project/);
    expect(() => run({ type: 'ai.destination.set', destination: { ...ENDPOINT, id: 'second', name: 'Vision service' } })).toThrow(/already uses that name/);
    const pkg = packProject({ project, library: [], generator: 'test' });
    expect(pkg.manifest.files).toContainEqual(expect.objectContaining({ path: 'ai/destinations.json', kind: 'ai', holds: 'project' }));
    const back = normalizeProject(unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]!).project);
    expect(listAiDestinations(back)).toEqual(listAiDestinations(project));
    expect(aiModelOf(back, 'vision').destination).toBe(ENDPOINT.id);
    run({ ...select, destination: null });
    expect(aiModelOf(project, 'vision').destination).toBeUndefined();
  });

  it('cleans invalid saved destinations without losing models and bounds the registry', () => {
    const { project } = model();
    const damaged = normalizeProject({
      ...project,
      aiModels: [{ ...project.aiModels![0], destination: 'missing' }],
      aiDestinations: [ENDPOINT, { ...ENDPOINT }, { ...WORKSTATION, address: 'not-local.lan' }],
    });
    expect(listAiDestinations(damaged).map((target) => target.id)).toEqual([LOCAL_AI_DESTINATION_ID, ENDPOINT.id]);
    expect(aiModelOf(damaged, 'vision').destination).toBeUndefined();
    expect(() => aiDestinationOf(damaged, 'missing')).toThrow(/defined in this project/);
    const full = normalizeProject({
      ...project, aiDestinations: Array.from({ length: MAX_AI_DESTINATIONS }, (_, i) => ({
        ...ENDPOINT, id: 'remote-' + i, name: 'Remote ' + i,
      })),
    });
    expect(() => applyCommand(full, { type: 'ai.destination.set', destination: ENDPOINT }, lookup)).toThrow(/up to 64/);
  });
});
