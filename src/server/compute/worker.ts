import { serve } from '../threads/serve';
import { localCompute } from './ComputeApi';
import type { DistanceField } from '@core/distanceField';

/** Worker-thread entry: the pure computations of ComputeApi, away from the server's own thread. A grid is handed over, not copied. */
serve(localCompute, 'A background computation failed.', (result) => (result as DistanceField | undefined)?.data instanceof Float32Array ? [(result as DistanceField).data.buffer as ArrayBuffer] : []);
