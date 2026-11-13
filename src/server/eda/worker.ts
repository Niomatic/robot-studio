import { serve } from '../threads/serve';
import { localEda } from './Eda';

/** Worker-thread entry: the autorouter blocks its thread for seconds, so it gets its own. */
serve(localEda, 'The EDA core failed.');
