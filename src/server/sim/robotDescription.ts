import { excluding, writeMjcf } from '@core/mjcf';
import type { RobotModel } from '@core/robotModel';
import { overlapsAsBuilt } from './SimEngine';

/**
 * The robot description with the pairs of bodies that overlap as built kept from colliding, as the engine keeps them
 * (found without the looks: they never collide). What every writer of the description for another simulator or a
 * trainer starts from: export_robot_description, and the robot written beside a learning task.
 */
export async function settled(model: RobotModel): Promise<RobotModel> {
  return excluding(model, await overlapsAsBuilt(writeMjcf({ ...model, bodies: model.bodies.map((b) => ({ ...b, visuals: [] })) })));
}
