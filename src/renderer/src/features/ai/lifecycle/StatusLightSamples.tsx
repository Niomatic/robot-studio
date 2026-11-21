import { STATUS_LIGHT_SAMPLES, statusLightImage, type StatusLightSample } from '@core/ai/statusLight';

export const sampleImages = Object.fromEntries(STATUS_LIGHT_SAMPLES.map((sample) => [sample, statusLightImage(sample)]));
export const sampleNames: Record<StatusLightSample, string> = { green: 'Green light', amber: 'Amber light' };

export function StatusLightSamples({ sample, onSample, disabled }: {
  sample: StatusLightSample;
  onSample(sample: StatusLightSample): void;
  disabled?: boolean;
}) {
  return (
    <div className="lc-sample-buttons" role="group" aria-label="Sample image">
      {STATUS_LIGHT_SAMPLES.map((value) => (
        <button type="button" key={value} aria-pressed={sample === value} onClick={() => onSample(value)} disabled={disabled}>
          <img src={sampleImages[value]} alt="" width={20} height={20} />
          {sampleNames[value]}
        </button>
      ))}
    </div>
  );
}
