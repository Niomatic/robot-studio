import { joints } from '@core/joints';
import { atRest, type MotionRun } from '@core/drive';
import { baseTargets, checkBaseVelocity, resolveDriveBase, type BaseVelocity } from '@core/drivebase';
import { checkDriveBaseModel } from '@core/drivebaseModel';
import { buildMjcf, type Mjcf } from '@core/mjcf';
import type { ModelShapes } from '@core/robotModel';
import type { Issue, ModuleLookup, Project } from '@core/types';
import { localDrive, type DriveApi } from '../sim/DriveApi';
import type { StandReport } from '../sim/SimEngine';
import { mechanicalInputs, type Analyzer } from './Analyzer';

/** A joint that needs this share of its servo's stall torque just to stand will run hot. */
const HOT_PCT = 70;

/**
 * Stands the robot up in the physics engine, in the pose it is modelled in, and reports
 * what is physically wrong with it: it falls over, or a servo cannot hold its joint.
 * Only robots with driven joints are simulated. The engine is the drive's: in the app that is a worker thread, so
 * the tenth of a second it takes after every mechanical change is not the server's (brief 175).
 */
export class PhysicsAnalyzer implements Analyzer {
  readonly id = 'physics';
  readonly label = 'Standing in the physics engine';
  readonly depends = (project: Project) => [...mechanicalInputs(project), project.driveBase];

  /**
   * `shapes` gives the kernel's hulls of the parts made here (server/sim/PhysicsShapes): without it they collide as
   * their boxes.
   */
  constructor(
    private engine: Pick<DriveApi, 'stand' | 'base'> = localDrive,
    private shapes?: { of(project: Project, lookup: ModuleLookup): Promise<ModelShapes> },
  ) {}

  /** The robot as the engine simulates it, from the project as it is. */
  async mjcf(project: Project, lookup: ModuleLookup): Promise<Mjcf> {
    return buildMjcf(project, lookup, (await this.shapes?.of(project, lookup)) ?? {});
  }

  async stand(project: Project, lookup: ModuleLookup, seconds?: number): Promise<StandReport> {
    return this.engine.stand(await this.mjcf(project, lookup), seconds);
  }

  async simulateBase(project: Project, lookup: ModuleLookup, velocity: BaseVelocity, seconds: number): Promise<MotionRun> {
    const base = resolveDriveBase(project, lookup);
    if (!base) throw new Error('Configure a drive base before asking it to move.');
    const { rates, targets } = baseTargets(base, checkBaseVelocity(velocity));
    const model = await this.mjcf(atRest(project, lookup), lookup);
    checkDriveBaseModel(base, model);
    return this.engine.base(model, targets, rates, seconds);
  }

  async analyze(project: Project, lookup: ModuleLookup): Promise<Issue[]> {
    if (!joints(project).some((m) => m.joint.actuator)) return [];
    let report: StandReport;
    try {
      report = await this.stand(project, lookup);
    } catch (e) {
      return [{ severity: 'info', code: 'physics.unchecked', message: `The robot could not be simulated: ${e instanceof Error ? e.message : String(e)}` }];
    }
    const issues: Issue[] = [];
    if (report.fell) {
      issues.push({ severity: 'error', code: 'physics.falls', message: `The robot does not stand in this pose: within ${report.seconds} s its body sank ${report.dropped_mm} mm and tipped ${report.tilt_deg}° (simulated, ${report.mass_kg} kg).` });
    }
    for (const j of report.joints) {
      if (j.load_pct === undefined || j.load_pct < HOT_PCT) continue;
      const stalled = j.load_pct >= 100;
      const mate = project.mates.find((m) => m.id === j.id);
      issues.push({
        severity: stalled ? 'error' : 'warning',
        code: 'physics.overload',
        message: stalled
          ? `Joint ${j.name} cannot hold this pose: it needs ${j.holding} N·m and its servo stalls at ${j.stall_Nm} N·m.`
          : `Joint ${j.name} needs ${j.load_pct} % of its servo's stall torque (${j.holding} of ${j.stall_Nm} N·m) just to stand — it will run hot.`,
        joint: j.id,
        ...(mate?.joint?.actuator ? { parts: [mate.joint.actuator] } : {}),
      });
    }
    return issues;
  }
}
