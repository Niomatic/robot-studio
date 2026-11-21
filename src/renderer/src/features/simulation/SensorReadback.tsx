import { useEffect, useState } from 'react';
import type { SensorReading, SimulationSensor } from '@core/sensors';
import { useApp } from '@/state/store';
import { sensorReadingText, SENSOR_LABEL } from './sensorText';
import './sensorReadback.css';

const READBACK_MS = 150;

function Readings({ sensors }: { sensors: SimulationSensor[] }) {
  const [values, setValues] = useState<Record<string, SensorReading> | undefined>(() => useApp.getState().simFrame?.sensors);
  useEffect(() => {
    const timer = window.setInterval(() => setValues(useApp.getState().simFrame?.sensors), READBACK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return values ? <dl className="sensor-readings">
    {sensors.map((sensor) => <div key={sensor.id}>
      <dt>{sensor.name} <small>{SENSOR_LABEL[sensor.kind]}</small></dt>
      {values[sensor.id] ? sensorReadingText(values[sensor.id]).map((line) => <dd key={line}>{line}</dd>) : <dd>Unavailable in this simulation</dd>}
    </div>)}
  </dl> : <p className="sensor-reading-note">Waiting for sensor data from the simulation.</p>;
}

export function SensorReadback({ sensors, physics }: { sensors: SimulationSensor[]; physics: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="sensor-readback" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Simulation sensors <span>{sensors.length}</span></summary>
      {open && (physics ? <Readings sensors={sensors} /> : <p className="sensor-reading-note">Turn on Physics to read the sensors.</p>)}
    </details>
  );
}
