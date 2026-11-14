import { serve } from '../threads/serve';
import { localDrive } from './DriveApi';

/** Worker-thread entry: a robot driven in real time steps the physics many times a second, away from the server's own thread. */
serve(localDrive, 'The physics engine failed.');
