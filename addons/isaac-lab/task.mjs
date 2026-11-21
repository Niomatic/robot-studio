// Learning tasks of Isaac Lab written from a robot designed in Robot Studio (package AI5, host contract 4).
//
// Robot Studio gives a neutral brief of the robot (core/ai/robotBrief.ts in the app): its links and joints by the names
// of the URDF it writes beside the task, its base and feet, its actuators, how high it stands. This turns the brief into
// the files of a task as the learning spike wrote them by hand for Hexapod H1 (spikes/learning/hexapod_h1): the robot as
// an articulation, the environment as a subclass of Isaac Lab's own velocity-tracking task with what the robot changes,
// PPO's settings, the gym registration — and a launcher that runs Isaac Lab's own command line with this task on the
// path, so a task needs no Python environment of its own. One template, honestly a starting point: no gait or reward is
// designed for the robot here.

/** A number as Python writes it. */
const py = (n) => {
  if (!Number.isFinite(n)) throw new Error(`${n} is not a number`);
  const value = Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(6)));
  return /^-?\d+$/.test(value) ? `${value}.0` : value;
};
/** A string or a list of them as Python literals: the names are the URDF's (letters, digits, "_", "-", "."). */
const str = (s) => JSON.stringify(String(s));
const list = (names) => `[${names.map(str).join(', ')}]`;
/** Words put into a docstring or a comment of generated Python: one line, with nothing that ends a string or escapes. */
const doc = (s) => String(s).replace(/[\\\r\n]+/g, ' ').replace(/"/g, "'");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = (v, d = 3) => Number(v.toFixed(d));

/** The task's Python package: its id with "_". */
export const packageOf = (id) => `rs_${String(id).replace(/[^a-z0-9]+/g, '_')}`;
/** Its gym id: "RobotStudio-HexapodH1Walk". */
export const gymIdOf = (id) => `RobotStudio-${String(id).split(/[^a-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')}`;

const positionFamily = (family) => !family.profile || family.profile.mode === 'position';
const delayedFamily = (family) => family.profile?.delay_s > 0;

function walkJoints(robot) {
  const families = new Set(robot.families.filter(positionFamily).map((family) => family.id));
  return robot.joints.filter((joint) => joint.type !== 'continuous' && families.has(joint.family)).map((joint) => joint.name);
}

/** What the walk asks of a robot of this size: the ranges the brief's footprint and the options give. Exported for its tests. */
export function walkNumbers(robot, options) {
  const span = robot.standing.span_m > 0.02 ? robot.standing.span_m : 0.3;
  const top = typeof options.top_speed === 'number' ? options.top_speed : clamp(round(span * 0.5, 2), 0.05, 1.5);
  const turn = clamp(round(top / Math.max(span / 2, 0.05), 2), 0.2, 3);
  const stall = Math.max(0.05, ...robot.families.filter(positionFamily).map((f) => f.stall ?? 0));
  return {
    span,
    top,
    turn,
    // Tracking widths a half of the top speed and turn, as the spike's H1 had them (0.1 m/s of 0.2).
    linStd: round(top / 2, 4),
    angStd: round(turn / 2, 4),
    push: round(top / 2, 3),
    spacing: Math.max(1, round(span * 2.5, 2)),
    com: round(clamp(span * 0.03, 0.002, 0.05), 4),
    // Penalise torque as the spike did for ~2 N·m servos (-1e-3), by the square of how much stronger these are.
    torque: Number((-1e-3 * (2 / stall) ** 2).toPrecision(3)),
    observeVelocity: options.observe_body_velocity === 'yes',
  };
}

function robotPy(robot, driven, delayed) {
  const families = robot.families.filter((f) => f.joints.length);
  const actuators = families.map((f) => {
    const stall = f.stall ?? 1;
    const speed = f.speed ?? 10;
    const kp = f.stiffness ?? stall / 0.05236;
    const provenance = f.profile
      ? `${f.profile.mode} control, ${f.profile.source.kind}. ${doc(f.profile.source.reference)}`
      : `${f.stall !== undefined ? `stall torque ${py(stall)} (stated)` : 'no stall torque stated — 1 assumed'}, ${f.speed !== undefined ? `no-load speed ${py(speed)} rad/s (stated)` : 'no speed stated — 10 rad/s assumed'}`;
    return [
      `        ${str(f.id)}: ${delayedFamily(f) ? 'DelayedDCMotorCfg' : 'DCMotorCfg'}(`,
      `            # ${doc(f.module ?? 'its part')}: ${provenance}`,
      `            joint_names_expr=_exact(${list(f.joints)}),`,
      `            saturation_effort=${py(stall)},`,
      `            actuator_effort_limit=${py(stall)},`,
      `            actuator_velocity_limit=${py(speed)},`,
      `            stiffness=${py(kp)},`,
      `            damping=${py(f.damping ?? kp * 0.03)},`,
      `            armature=${py(f.armature)},`,
      '        ),',
    ].join('\n');
  });
  if (robot.passive.length) {
    actuators.push(['        "passive": ImplicitActuatorCfg(', '            # joints nothing drives: free, lightly damped', `            joint_names_expr=_exact(${list(robot.passive)}),`, '            stiffness=0.0,', '            damping=0.05,', '        ),'].join('\n'));
  }
  const delays = delayed ? `
from isaaclab.actuators import DelayedPDActuator, DelayedPDActuatorCfg
from isaaclab.utils import configclass


@configclass
class DelayedDCMotorCfg(DelayedPDActuatorCfg, DCMotorCfg):
    """Newton authors both delay and DC motor clamping from these config types."""

    class_type = DelayedPDActuator


ACTUATOR_DELAY_S = {${families.filter(delayedFamily).map((f) => `${str(f.id)}: ${py(f.profile.delay_s)}`).join(', ')}}
` : '';
  const description = families.some((f) => f.profile)
    ? 'Explicit profiles below give the control mode, joint-side ratings and provenance. Families without profiles use the legacy approximation.'
    : 'Modelled here as Isaac Lab\'s DC motor with the same stiffness, damping and armature — an assumption, said as one.';
  return `"""${robot.name} as an Isaac Lab articulation: written by Robot Studio's Isaac Lab add-on from the robot's description.

The USD is Isaac Lab's own conversion of ../robot/${robot.file}.urdf, which Robot Studio writes from the design (and writes
again when the design changed). Every name below is a name of that URDF.

The servos: ${doc(robot.servoModel)}
${description}
"""

import re
from pathlib import Path

import isaaclab.sim as sim_utils
from isaaclab.actuators import DCMotorCfg, ImplicitActuatorCfg
from isaaclab.assets import ArticulationCfg${delays}

ROBOT_DIR = Path(__file__).resolve().parents[1] / "robot"
URDF_STEM = ${str(robot.file)}
BASE = ${str(robot.base)}
FEET = ${list(robot.feet)}
ABOVE_FEET = ${list(robot.aboveFeet)}
DRIVEN = ${list(driven)}
# How high the base's frame stands above the ground at rest, in metres (every joint at zero there).
STANDING_HEIGHT = ${py(robot.standing.baseHeight_m)}
MASS_KG = ${py(robot.mass_kg)}


def _exact(names):
    """Isaac Lab matches names as regular expressions: these are exact names."""
    return [re.escape(name) for name in names]


def usd_path():
    """The converted robot: Isaac Lab's convert_urdf.py writes it into ../robot/usd/."""
    found = sorted([*ROBOT_DIR.joinpath("usd").rglob("*.usda"), *ROBOT_DIR.joinpath("usd").rglob("*.usd")])
    if not found:
        raise FileNotFoundError(f"The robot is not converted yet: no USD in {ROBOT_DIR / 'usd'}. Robot Studio converts it before a run.")
    # The converter writes usd/<name>/<name>.usda (with layers of its own beside it): that file, else one named as the URDF.
    top = [p for p in found if p.stem == p.parent.name]
    own = [p for p in found if p.stem == URDF_STEM]
    return str((top or own or found)[0])


ROBOT_CFG = ArticulationCfg(
    spawn=sim_utils.UsdFileCfg(usd_path=usd_path(), activate_contact_sensors=True),
    init_state=ArticulationCfg.InitialStateCfg(pos=(0.0, 0.0, STANDING_HEIGHT + 0.01), joint_pos={".*": 0.0}),
    actuators={
${actuators.join('\n')}
    },
    soft_joint_pos_limit_factor=0.95,
)
`;
}

function envPy(robot, n, name, delayed) {
  const delays = delayed ? `
        # Newton stores the positive delay in physics steps, rounded to at least one step.
        self.sim.use_newton_actuators = True
        for family, delay_s in ACTUATOR_DELAY_S.items():
            actuator = self.scene.robot.actuators[family]
            steps = max(1, int(delay_s / self.sim.dt + 0.5))
            actuator.min_delay = actuator.max_delay = steps
` : '';
  return `"""${doc(name)}: ${robot.name} walking at a commanded velocity on flat ground.

Written by Robot Studio's Isaac Lab add-on from the robot's description. It is Isaac Lab's own velocity-tracking task
(LocomotionVelocityRoughEnvCfg) with what this robot changes: the robot and its links by name, commands and tracking
widths for its size (${py(n.top)} m/s, ${py(n.turn)} rad/s at most), gentler pushes and resets, smaller actions, a torque
penalty for its servos. It is a starting point: the rewards and ranges are a template's, not tuned for this robot, and no
gait is asked for — a policy finds one of its own. Edit it as code.
"""

import math
import re

from isaaclab.utils import configclass

from isaaclab_tasks.core.velocity.velocity_env_cfg import LocomotionVelocityRoughEnvCfg

from .robot import ABOVE_FEET, BASE, DRIVEN, FEET, ROBOT_CFG${delayed ? ', ACTUATOR_DELAY_S' : ''}

TOP_SPEED = ${py(n.top)}  # m/s, forward and back
TOP_TURN = ${py(n.turn)}  # rad/s
# The body's linear velocity is observed only when asked: a real robot cannot measure it without an estimator.
OBSERVE_BODY_VELOCITY = ${n.observeVelocity ? 'True' : 'False'}


def _exact(names):
    return [re.escape(name) for name in names]


@configclass
class TaskEnvCfg(LocomotionVelocityRoughEnvCfg):
    def __post_init__(self):
        super().__post_init__()
        self.scene.robot = ROBOT_CFG.replace(prim_path="{ENV_REGEX_NS}/Robot")${delays}
        # The converted USD nests links (base/leg/...): the contact sensor looks at every prim below the robot.
        self.scene.contact_forces.prim_path = "{ENV_REGEX_NS}/Robot/.*"
        self.scene.env_spacing = ${py(n.spacing)}

        # flat ground, as Isaac Lab's flat tasks have it
        self.scene.terrain.terrain_type = "plane"
        self.scene.terrain.terrain_generator = None
        self.scene.height_scanner = None
        self.observations.policy.height_scan = None
        self.curriculum.terrain_levels = None
        newton = self.sim.physics.newton_mjwarp
        newton.solver_cfg.njmax = ${Math.max(120, 6 * robot.joints.length)}
        newton.solver_cfg.nconmax = ${Math.max(40, 8 * robot.feet.length)}
        newton.solver_cfg.cone = "elliptic"
        newton.solver_cfg.impratio = 100.0
        self.sim.physics.default = newton

        # commands and tracking widths for a robot of this size
        ranges = self.commands.base_velocity.ranges
        ranges.lin_vel_x, ranges.lin_vel_y, ranges.ang_vel_z = (-TOP_SPEED, TOP_SPEED), (-TOP_SPEED / 2, TOP_SPEED / 2), (-TOP_TURN, TOP_TURN)
        self.rewards.track_lin_vel_xy_exp.params["std"] = ${py(n.linStd)}
        self.rewards.track_ang_vel_z_exp.params["std"] = ${py(n.angStd)}
        if not OBSERVE_BODY_VELOCITY:
            self.observations.policy.base_lin_vel = None

        # the robot's links by name: the base, the feet that touch the ground, the links above them that must not
        for term in (self.events.add_base_mass, self.events.base_com, self.events.base_external_force_torque):
            term.params["asset_cfg"].body_names = _exact([BASE])
        self.terminations.base_contact.params["sensor_cfg"].body_names = _exact([BASE])
        self.rewards.feet_air_time.params["sensor_cfg"].body_names = _exact(FEET)
        self.rewards.feet_air_time.params["threshold"] = 0.2
        self.rewards.feet_air_time.weight = 0.5
        if ABOVE_FEET:
            self.rewards.undesired_contacts.params["sensor_cfg"].body_names = _exact(ABOVE_FEET)
        else:
            self.rewards.undesired_contacts = None
        self.rewards.flat_orientation_l2.weight = -5.0
        self.rewards.dof_torques_l2.weight = ${py(n.torque)}
        self.rewards.dof_acc_l2.weight = -1.0e-7

        # gentler pushes and resets for a light robot
        self.events.push_robot.params["velocity_range"] = {"x": (-${py(n.push)}, ${py(n.push)}), "y": (-${py(n.push)}, ${py(n.push)})}
        self.events.reset_base.params["velocity_range"] = {k: (-${py(n.push)}, ${py(n.push)}) for k in ("x", "y", "z", "roll", "pitch", "yaw")}
        self.events.reset_base.params["pose_range"] = {"x": (-0.2, 0.2), "y": (-0.2, 0.2), "yaw": (-math.pi, math.pi)}
        self.events.base_com.params["com_range"] = {"x": (-${py(n.com)}, ${py(n.com)}), "y": (-${py(n.com)}, ${py(n.com)}), "z": (-${py(n.com / 2)}, ${py(n.com / 2)})}

        # the policy moves the driven joints, 0.25 rad around where they rest
        self.actions.joint_pos.joint_names = _exact(DRIVEN)
        self.actions.joint_pos.scale = 0.25
`;
}

function agentPy(pkg) {
  return `"""PPO's settings for this task: Isaac Lab's flat ANYmal-D settings, as the learning spike used them for Hexapod H1."""

from isaaclab.utils import configclass

from isaaclab_rl.rsl_rl import RslRlMLPModelCfg, RslRlOnPolicyRunnerCfg, RslRlPpoAlgorithmCfg


@configclass
class PPORunnerCfg(RslRlOnPolicyRunnerCfg):
    num_steps_per_env = 24
    max_iterations = 1500
    save_interval = 100
    experiment_name = ${str(pkg)}
    obs_groups = {"actor": ["policy"], "critic": ["policy"]}
    actor = RslRlMLPModelCfg(
        hidden_dims=[128, 128, 128],
        activation="elu",
        obs_normalization=False,
        distribution_cfg=RslRlMLPModelCfg.GaussianDistributionCfg(init_std=1.0),
    )
    critic = RslRlMLPModelCfg(hidden_dims=[128, 128, 128], activation="elu", obs_normalization=False)
    algorithm = RslRlPpoAlgorithmCfg(
        value_loss_coef=1.0,
        use_clipped_value_loss=True,
        clip_param=0.2,
        entropy_coef=0.005,
        num_learning_epochs=5,
        num_mini_batches=4,
        learning_rate=1.0e-3,
        schedule="adaptive",
        gamma=0.99,
        lam=0.95,
        desired_kl=0.01,
        max_grad_norm=1.0,
    )
`;
}

function initPy(gym) {
  return `"""Registers this task with gymnasium, as an Isaac Lab project's tasks are registered."""

import gymnasium as gym

gym.register(
    id=${str(gym)},
    entry_point="isaaclab.envs:ManagerBasedRLEnv",
    disable_env_checker=True,
    kwargs={
        "env_cfg_entry_point": f"{__name__}.env_cfg:TaskEnvCfg",
        "default_agent": "rsl_rl",
        "rsl_rl_cfg_entry_point": f"{__name__}.agent_cfg:PPORunnerCfg",
    },
)
`;
}

function launcherPy(pkg) {
  return `"""Runs Isaac Lab's own command line with this task on the path: python run_task.py train --task <id> ...

Written by Robot Studio's Isaac Lab add-on. A task made from the robot is not an Isaac Lab project with an environment of
its own (several GB): it is run with the Python of the Isaac Lab clone, which already has everything. This puts the
task's package on the path, imports it (that registers its gym id) and hands the arguments to Isaac Lab's CLI — the same
as \`isaaclab train ...\`, \`isaaclab leapp export ...\`.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import ${pkg}  # noqa: E402,F401  registers the task

from isaaclab.cli import cli  # noqa: E402

sys.argv = ["isaaclab", *sys.argv[1:]]
cli()
`;
}

function readme(robot, n, name, gym, pkg) {
  return `# ${name}

A learning task of Isaac Lab, written by Robot Studio's Isaac Lab add-on from **${robot.name}** as it was designed: walking
at a commanded velocity on flat ground (Isaac Lab's own velocity-tracking task, made for this robot).

- Gym id: \`${gym}\` — package \`${pkg}/\`: \`robot.py\` (the articulation), \`env_cfg.py\` (the environment), \`agent_cfg.py\` (PPO).
- The robot: \`robot/${robot.file}.urdf\`, written by Robot Studio from the design (${robot.links.length} links, ${robot.joints.length} joints, ${py(robot.mass_kg)} kg), converted into \`robot/usd/\` before a run. Never edit \`robot/\`: it is written again when the design changes.
- Base \`${robot.base}\`; feet ${robot.feet.map((f) => `\`${f}\``).join(', ') || 'none found'}.
- Commands up to ${py(n.top)} m/s and ${py(n.turn)} rad/s; the body's linear velocity is ${n.observeVelocity ? '' : 'not '}observed.
- ${robot.families.some((f) => f.profile) ? 'The articulation uses the actuator profiles and sources in `robot.py`. The walking policy targets position-controlled joints.' : 'The servos are the studio\'s assumed model, not identified ones.'}

This is a starting point. Its rewards and ranges are a template's and no gait is asked for; judge them before a long run.
Run it from the AI place (Train this task) or by an agent (start_training with the task); \`run_task.py\` runs it with the
Isaac Lab clone's Python.
`;
}

/** The files of a "walk" task for a robot's brief. Exported for its tests. */
export function writeWalkTask({ options, robot, id, name }) {
  const driven = walkJoints(robot);
  if (!driven.length) throw new Error('This robot has no position-controlled joints. A walking policy needs servos that take position targets.');
  if (!robot.feet.length) throw new Error('No part of the robot touches the ground as a foot does (a part of a moving body at the lowest point): a walk needs feet.');
  const pkg = packageOf(id);
  const gym = gymIdOf(id);
  const n = walkNumbers(robot, options);
  const delayed = robot.families.some(delayedFamily);
  return {
    files: {
      'run_task.py': launcherPy(pkg),
      [`${pkg}/__init__.py`]: initPy(gym),
      [`${pkg}/robot.py`]: robotPy(robot, driven, delayed),
      [`${pkg}/env_cfg.py`]: envPy(robot, n, name, delayed),
      [`${pkg}/agent_cfg.py`]: agentPy(pkg),
      'README.md': readme(robot, n, name, gym, pkg),
    },
    trainerName: gym,
    note: `Walking at up to ${py(n.top)} m/s and ${py(n.turn)} rad/s on flat ground, ${robot.feet.length} feet, ${driven.length} driven joints. A template's rewards: judge them before a long run.`,
  };
}
