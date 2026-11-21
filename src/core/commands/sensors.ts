import { normalizeSimulationSensor, sensorAttachmentIssue, type SimulationSensor } from '../sensors';
import type { Project } from '../types';

export type SensorCommand =
  | { type: 'sensor.set'; sensor: SimulationSensor }
  | { type: 'sensor.remove'; id: string };

export function applySensorCommand(project: Project, command: SensorCommand): Record<string, unknown> {
  const sensors = project.sensors ?? [];
  if (command.type === 'sensor.remove') {
    if (!sensors.some((sensor) => sensor.id === command.id)) throw new Error(`Simulation sensor ${command.id} does not exist.`);
    const remaining = sensors.filter((sensor) => sensor.id !== command.id);
    if (remaining.length) project.sensors = remaining;
    else delete project.sensors;
    return { removed: command.id };
  }
  const sensor = normalizeSimulationSensor(command.sensor);
  const issue = sensorAttachmentIssue(project, sensor);
  if (issue) throw new Error(issue);
  project.sensors = sensors.some((entry) => entry.id === sensor.id)
    ? sensors.map((entry) => entry.id === sensor.id ? sensor : entry)
    : [...sensors, sensor];
  return { sensor };
}
