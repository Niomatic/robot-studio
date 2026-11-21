import { pruneBuses } from './schematicBuses';
import { applyAnnotationCommand, isAnnotationCommand, type AnnotationCommand } from './commands/annotations';
import { applyAssemblyCommand, type AssemblyCommand } from './commands/assemblies';
import { applyBoardCommand, type BoardCommand } from './commands/boards';
import { applyBoardRobotCommand, pruneBoardModules, type BoardRobotCommand } from './commands/boardRobot';
import { applyControlCommand, type ControlCommand } from './commands/controls';
import { setDriveBase, type DriveBaseCommand } from './commands/driveBase';
import { setActuator, type ActuatorCommand } from './commands/actuators';
import { applySensorCommand, type SensorCommand } from './commands/sensors';
import { applyExtensionCommand, type ExtensionCommand } from './commands/extensions';
import { applyAiCommand, type AiCommand } from './commands/ai';
import { applyAiDestinationCommand, type AiDestinationCommand } from './commands/aiDestinations';
import { applyAssemblyStepsCommand, pruneAssemblySteps, type AssemblyStepsCommand } from './commands/assemblySteps';
import { applyFirmwareCommand, type FirmwareCommand } from './commands/firmware';
import { applyGroupCommand, type GroupCommand } from './commands/groups';
import { applyJointCommand, type JointCommand } from './commands/joints';
import { applyMateCommand, type MateCommand } from './commands/mates';
import { applyModuleCommand, type ModuleCommand } from './commands/modules';
import { applyDrawingCommand, type DrawingCommand } from './commands/drawing';
import { applyMotionCommand, type MotionCommand } from './commands/motions';
import { applyNetCommand, type NetCommand } from './commands/nets';
import { applyPartCommand, type PartCommand } from './commands/parts';
import { applyPcbCommand, type PcbCommand } from './commands/pcb';
import { applyPcbConfigurationCommand, type PcbConfigurationCommand } from './commands/pcbConfiguration';
import { applyPcbZoneCommand, type PcbZoneCommand } from './commands/pcbZones';
import { addTestPoint, type PcbTestPointCommand } from './commands/pcbTestPoint';
import { arrangePcb, type PcbArrangeCommand } from './commands/pcbArrange';
import { applyPcbFinishingCommand, type PcbFinishingCommand } from './commands/pcbFinishing';
import { applyPcbCopperCommand, type PcbCopperCommand } from './commands/pcbCopper';
import { applyPcbGraphicCommand, type PcbGraphicCommand } from './commands/pcbGraphics';
import { applyPcbPadCommand, type PcbPadCommand } from './commands/pcbPads';
import { applyPcbRuleCommand, type PcbRuleCommand } from './commands/pcbRules';
import { applyPcbOutlineCommand, type PcbOutlineCommand } from './commands/pcbOutline';
import { applyProjectCommand, type ProjectCommand } from './commands/project';
import { setPurchaseDetails, type PurchaseCommand } from './commands/purchase';
import { applySchematicSheetCommand, type SchematicSheetCommand } from './commands/schematicSheets';
import { applySchematicAppearanceCommand, type SchematicAppearanceCommand } from './commands/schematicAppearance';
import { applyOverviewLayoutCommand, type OverviewLayoutCommand } from './commands/schematicOverview';
import { normalizeSchematicOverview } from './schematicOverview';
import { stampSchematicEdits } from './schematicEdits';
import { attachedParts } from './commands/shared';
import { applyWireCommand, type WireCommand } from './commands/wires';
import { applySchematicCopyCommand, type SchematicCopyCommand } from './commands/schematicCopy';
import { applySchematicNoteCommand, type SchematicNoteCommand } from './commands/schematicNotes';
import { applySchematicAlignCommand, type SchematicAlignCommand } from './commands/schematicAlign';
import { swapPartModule, type PartSwapCommand } from './commands/partSwap';
import { applySchematicPageCommand, type SchematicPageCommand } from './commands/schematicPage';
import { applySchematicErcCommand, type SchematicErcCommand } from './commands/schematicErc';
import { applySettingsCommand, type SettingsCommand } from './commands/settings';
import { applySchematicSymbolCommand, type SchematicSymbolCommand } from './commands/schematicSymbol';
import { addPartOfModule, defineComponent, type ComponentCommand, type ModulePartCommand } from './commands/kicadPart';
import { addDesignBlock, placeDesignBlock, type DesignBlockCommand } from './commands/designBlock';
import { writeSchematic, type SchematicWriteCommand } from './commands/schematicWrite';
import { pruneControls } from './controls';
import { pruneExtensions } from './extensions';
import { pruneAiModels } from './ai/models';
import { pruneMotions } from './motion';
import { pruneRoutes } from './routes';
import { prunePcbRoutingReferences } from './pcbRoutingReferences';
import { prunePcbZoneReferences } from './pcbZoneReferences';
import { pruneSchematicWires } from './schematicWires';
import { makeLookup } from './project';
import { clonePlain } from './share';
import type { ModuleLookup, Project } from './types';

/**
 * Every change to a project is one of these commands.
 * The UI and the MCP server both go through `applyCommand` — there is no other way to mutate.
 */
export type Command = ActuatorCommand | SensorCommand | AiCommand | AiDestinationCommand | AnnotationCommand | AssemblyCommand | AssemblyStepsCommand | BoardCommand | BoardRobotCommand | ControlCommand | DriveBaseCommand | ExtensionCommand | GroupCommand | JointCommand | MotionCommand | PartCommand | NetCommand | MateCommand | ModuleCommand | DrawingCommand | PcbCommand | PcbConfigurationCommand | PcbZoneCommand | PcbTestPointCommand | PcbArrangeCommand | PcbFinishingCommand | PcbCopperCommand | PcbGraphicCommand | PcbPadCommand | PcbRuleCommand | PcbOutlineCommand | FirmwareCommand | ProjectCommand | PurchaseCommand | SchematicSheetCommand | SchematicAppearanceCommand | OverviewLayoutCommand | WireCommand | SchematicCopyCommand | SchematicNoteCommand | SchematicAlignCommand | PartSwapCommand | SchematicPageCommand | SchematicErcCommand | SettingsCommand | SchematicSymbolCommand | ModulePartCommand | ComponentCommand | DesignBlockCommand | SchematicWriteCommand;

export type CommandType = Command['type'];

export { attachedParts };

export interface CommandOutcome {
  project: Project;
  result: Record<string, unknown>;
}

/**
 * Pure: returns a new project and a small result object. Throws an Error with an
 * actionable message when the command is invalid; the input project is never modified.
 */
export function applyCommand(project: Project, cmd: Command, library: ModuleLookup): CommandOutcome {
  // A note for the agent (brief 204) is no edit of the design: nothing of the robot is checked, pruned or stamped for it.
  if (isAnnotationCommand(cmd)) { const p: Project = { ...project }; return { result: applyAnnotationCommand(p, cmd), project: p }; }
  // A test point is three commands as one Undo step (brief 159): each runs as it always does.
  if (cmd.type === 'pcb.testpoint.add') return addTestPoint(project, cmd, library, applyCommand);
  if (cmd.type === 'pcb.place.many' || cmd.type === 'pcb.align') return arrangePcb(project, cmd, library, applyCommand);
  if (cmd.type === 'part.addModule') return addPartOfModule(project, cmd, library, applyCommand);
  if (cmd.type === 'component.define') return defineComponent(project, cmd, library, applyCommand);
  if (cmd.type === 'schematic.block.place') return placeDesignBlock(project, cmd, library, applyCommand);
  // A page written in one step (brief 193): the commands it is made of, each as it always runs.
  if (cmd.type === 'schematic.write') return writeSchematic(project, cmd, library, applyCommand);
  const p: Project = clonePlain(project);
  const lookup = makeLookup(p, library);
  let result: Record<string, unknown>;

  switch (cmd.type) {
    case 'pcb.zone.set':
    case 'pcb.zone.remove':
    case 'pcb.zone.lock':
    case 'pcb.keepout.set':
    case 'pcb.keepout.remove':
    case 'pcb.keepout.lock':
    case 'pcb.zoneFill.set':
    case 'pcb.regions.rebuild':
      result = applyPcbZoneCommand(p, cmd, lookup);
      break;
    case 'pcb.teardrops.set':
    case 'pcb.stitching.set':
    case 'pcb.stitching.remove':
      result = applyPcbFinishingCommand(p, cmd, lookup);
      break;
    case 'pcb.copper.set':
      result = applyPcbCopperCommand(p, cmd, lookup);
      break;
    case 'pcb.graphic.set':
    case 'pcb.graphic.remove':
    case 'pcb.graphic.move':
    case 'pcb.graphic.lock':
    case 'pcb.mask.set':
    case 'pcb.drawing.generate':
      result = applyPcbGraphicCommand(p, cmd, lookup);
      break;
    case 'pcb.pad.set':
      result = applyPcbPadCommand(p, cmd, lookup);
      break;
    case 'pcb.rule.set':
    case 'pcb.rule.remove':
      result = applyPcbRuleCommand(p, cmd);
      break;
    case 'pcb.outline.set':
      result = applyPcbOutlineCommand(p, cmd);
      break;
    case 'pcb.configure':
      result = applyPcbConfigurationCommand(p, cmd);
      break;
    case 'overview.layout.set':
      result = applyOverviewLayoutCommand(p, cmd);
      break;
    case 'schematic.appearance.set':
      result = applySchematicAppearanceCommand(p, cmd, lookup);
      break;
    case 'schematic.sheet.create':
    case 'schematic.sheet.update':
    case 'schematic.sheet.remove':
    case 'schematic.sheet.assign':
    case 'schematic.sheet.move':
      result = applySchematicSheetCommand(p, cmd);
      break;
    case 'board.create':
    case 'board.update':
    case 'board.remove':
    case 'board.assign':
      result = applyBoardCommand(p, cmd, lookup);
      if (cmd.type === 'board.remove') normalizeSchematicOverview(p);
      break;
    case 'board.place':
    case 'board.sync':
      result = applyBoardRobotCommand(p, cmd, library);
      break;

    case 'part.add':
    case 'part.update':
    case 'part.remove':
    case 'part.duplicate':
      result = applyPartCommand(p, cmd, lookup);
      break;

    case 'net.connect':
    case 'net.disconnect':
    case 'net.remove':
    case 'net.rename':
    case 'schematic.arrange':
    case 'schematic.move':
    case 'schematic.wires.set':
    case 'schematic.shift':
    case 'schematic.noConnect':
    case 'schematic.labels':
      result = applyNetCommand(p, cmd, lookup);
      break;
    case 'schematic.copy':
    case 'schematic.repeat':
      result = applySchematicCopyCommand(p, cmd, lookup);
      break;
    case 'schematic.block.add':
      result = addDesignBlock(p, cmd, lookup);
      break;
    case 'schematic.note.set':
    case 'schematic.note.remove':
      result = applySchematicNoteCommand(p, cmd);
      break;
    case 'schematic.frame.set':
    case 'schematic.shape.set':
    case 'schematic.shape.remove':
    case 'schematic.bus.set':
    case 'schematic.bus.remove':
      result = applySchematicPageCommand(p, cmd, lookup);
      break;
    case 'schematic.erc.settings':
      result = applySchematicErcCommand(p, cmd);
      break;
    case 'settings.project':
      result = applySettingsCommand(p, cmd);
      break;
    case 'schematic.symbol.set':
    case 'schematic.symbol.units':
    case 'schematic.unit.move':
      result = applySchematicSymbolCommand(p, cmd, lookup);
      break;
    case 'schematic.align':
      result = applySchematicAlignCommand(p, cmd, lookup);
      break;
    case 'part.swap':
      result = swapPartModule(p, cmd, lookup);
      break;

    case 'mate.create':
    case 'mate.remove':
      result = applyMateCommand(p, cmd, lookup);
      break;

    case 'module.define':
    case 'module.remove':
    case 'module.tolerances':
    case 'module.making':
      result = applyModuleCommand(p, cmd, library);
      break;
    case 'drawing.sheet':
    case 'drawing.item':
    case 'drawing.remove':
    case 'drawing.annotation':
      result = applyDrawingCommand(p, cmd, library);
      break;

    case 'pcb.board':
    case 'pcb.place':
    case 'pcb.unplace':
    case 'pcb.placement.lock':
    case 'pcb.placements.lock':
    case 'pcb.autoplace':
    case 'pcb.trace.add':
    case 'pcb.path.add':
    case 'pcb.trace.remove':
    case 'pcb.trace.clear':
    case 'pcb.via.add':
    case 'pcb.route.set':
      result = applyPcbCommand(p, cmd, lookup);
      break;

    case 'firmware.write':
    case 'firmware.writeMany':
    case 'firmware.remove':
    case 'firmware.config':
      result = applyFirmwareCommand(p, cmd, lookup);
      break;

    case 'project.meta':
    case 'project.cover.set':
      result = applyProjectCommand(p, cmd);
      break;

    case 'purchase.set':
      result = setPurchaseDetails(p, cmd, lookup);
      break;

    case 'assembly.create':
    case 'assembly.update':
    case 'assembly.assign':
    case 'assembly.transform':
    case 'assembly.duplicate':
    case 'assembly.remove':
      result = applyAssemblyCommand(p, cmd, lookup);
      break;

    case 'joint.define':
    case 'joint.move':
      result = applyJointCommand(p, cmd, lookup);
      break;

    case 'control.set':
    case 'control.remove':
    case 'connection.set':
    case 'connection.remove':
      result = applyControlCommand(p, cmd, lookup);
      break;

    case 'actuator.set':
      result = setActuator(p, cmd, lookup);
      break;

    case 'sensor.set':
    case 'sensor.remove':
      result = applySensorCommand(p, cmd);
      break;

    case 'driveBase.set':
      result = setDriveBase(p, cmd, lookup);
      break;

    case 'assembly.steps.set':
      result = applyAssemblyStepsCommand(p, cmd);
      break;
    case 'extension.set':
    case 'extension.remove':
      result = applyExtensionCommand(p, cmd, lookup);
      break;
    case 'ai.model.set':
    case 'ai.model.remove':
    case 'ai.run.set':
    case 'ai.run.remove':
    case 'ai.task.set':
    case 'ai.task.remove':
      result = applyAiCommand(p, cmd, lookup);
      break;
    case 'ai.destination.set':
    case 'ai.destination.select':
      result = applyAiDestinationCommand(p, cmd);
      break;

    case 'part.group':
      result = applyGroupCommand(p, cmd, lookup);
      break;

    case 'wire.route':
    case 'wire.set':
      result = applyWireCommand(p, cmd, lookup);
      break;

    case 'motion.set':
    case 'motion.remove':
    case 'motion.flow':
    case 'motion.keyframe':
    case 'motion.keyframe.remove':
      result = applyMotionCommand(p, cmd);
      break;

    default: {
      const never: never = cmd;
      throw new Error(`Unknown command: ${JSON.stringify(never)}`);
    }
  }

  // A board that left the project, or left the robot, takes the module its PCB made with it (brief 181).
  pruneBoardModules(p);
  // A joint that is gone (its mate or part removed, made rigid again) leaves the motions too.
  pruneMotions(p);
  pruneControls(p);
  // An extension forgets the board or control it was for when that goes; its files stay.
  pruneExtensions(p);
  // A model forgets the computer it ran on when that part goes; the model and its files stay.
  pruneAiModels(p);
  // A written assembly step forgets the parts that are gone (brief 174).
  pruneAssemblySteps(p);
  // A wire goes when the parts it was tied to go.
  pruneRoutes(p);
  // A drawn run goes when its net or one of its pins leaves.
  pruneSchematicWires(p);
  // A bus loses the members whose nets are gone, and goes with the last (brief 166, S3b).
  pruneBuses(p);
  if (['net.connect', 'board.assign', 'board.remove'].includes(cmd.type)) { prunePcbRoutingReferences(p); prunePcbZoneReferences(p); }
  const now = new Date().toISOString();
  stampSchematicEdits(project, p, makeLookup(project, library), makeLookup(p, library), now);
  p.updatedAt = now;
  return { project: p, result };
}
