"""H1 walking at a commanded velocity on flat ground (L0 spike; replaces the generator's cart-pole content).

Built on Isaac Lab's own velocity-tracking task, with what a 2.5 kg, 0.2 m robot needs changed: slower commands and
tighter tracking widths, the feet and thighs by H1's link names, gentler pushes and resets, smaller actions.
"""

import math
import os

import isaaclab.sim as sim_utils
from isaaclab.envs.utils.video_recorder_cfg import VideoRecorderCfg
from isaaclab.managers import EventTermCfg as EventTerm
from isaaclab.sensors import CameraCfg
from isaaclab.utils import configclass
from isaaclab_newton.renderers import NewtonWarpRendererCfg

from isaaclab_tasks.core.velocity.velocity_env_cfg import LocomotionVelocityRoughEnvCfg

from hexapod_h1.assets.h1 import H1_CFG, H1_L2_CFG

from .gait_stats import gait_stats


@configclass
class WalkEnvCfg(LocomotionVelocityRoughEnvCfg):
    def __post_init__(self):
        super().__post_init__()
        self.scene.robot = H1_CFG.replace(prim_path="{ENV_REGEX_NS}/Robot")
        # The converted USD nests links (Geometry/base/L1_coxa/...): the sensor looks below the robot, not one level.
        self.scene.contact_forces.prim_path = "{ENV_REGEX_NS}/Robot/.*"
        self.scene.env_spacing = 1.0

        # flat ground, as the stock flat tasks have it
        self.scene.terrain.terrain_type = "plane"
        self.scene.terrain.terrain_generator = None
        self.scene.height_scanner = None
        self.observations.policy.height_scan = None
        self.curriculum.terrain_levels = None
        newton = self.sim.physics.newton_mjwarp
        newton.solver_cfg.njmax = 120
        newton.solver_cfg.nconmax = 40
        newton.solver_cfg.cone = "elliptic"
        newton.solver_cfg.impratio = 100.0
        self.sim.physics.default = newton

        # a slow robot: the firmware's tripod gait walks at about 0.12 m/s
        ranges = self.commands.base_velocity.ranges
        ranges.lin_vel_x, ranges.lin_vel_y, ranges.ang_vel_z = (-0.2, 0.2), (-0.1, 0.1), (-0.6, 0.6)
        self.rewards.track_lin_vel_xy_exp.params["std"] = math.sqrt(0.01)
        self.rewards.track_ang_vel_z_exp.params["std"] = math.sqrt(0.1)

        # H1's names: the tibias carry the feet, the femurs must not touch the ground
        self.rewards.feet_air_time.params["sensor_cfg"].body_names = ".*_tibia"
        self.rewards.feet_air_time.params["threshold"] = 0.2
        self.rewards.feet_air_time.weight = 0.5
        self.rewards.undesired_contacts.params["sensor_cfg"].body_names = ".*_femur"
        self.rewards.flat_orientation_l2.weight = -5.0
        self.rewards.dof_torques_l2.weight = -1.0e-3  # servo torques are ~1 N·m, not ~80 as a quadruped's
        self.rewards.dof_acc_l2.weight = -1.0e-7

        # gentler pushes and resets for a light robot
        self.events.push_robot.params["velocity_range"] = {"x": (-0.1, 0.1), "y": (-0.1, 0.1)}
        self.events.reset_base.params["velocity_range"] = {k: (-0.1, 0.1) for k in ("x", "y", "z", "roll", "pitch", "yaw")}
        self.events.reset_base.params["pose_range"] = {"x": (-0.2, 0.2), "y": (-0.2, 0.2), "yaw": (-3.14, 3.14)}
        self.events.base_com.params["com_range"] = {"x": (-0.01, 0.01), "y": (-0.01, 0.01), "z": (-0.005, 0.005)}
        self.actions.joint_pos.scale = 0.25

    def play_mode(self):
        super().play_mode()
        if os.environ.get("H1_STATS"):
            self.events.gait_stats = EventTerm(func=gait_stats, mode="interval", interval_range_s=(0.02, 0.02), params={"path": os.environ["H1_STATS"]})
        if not os.environ.get("H1_VIDEO"):
            return
        # A clip without a window: a camera per environment, rendered by Newton's Warp renderer on the GPU (Newton's GL
        # viewer opens a real window on Windows even when asked to be headless). A camera made below a link does not
        # follow it here, so it stands still at the side and the robot, reset facing +x, walks across the picture.
        cmd = self.commands.base_velocity
        cmd.heading_command, cmd.rel_standing_envs = False, 0.0
        cmd.ranges.lin_vel_x, cmd.ranges.lin_vel_y, cmd.ranges.ang_vel_z = (0.15, 0.15), (0.0, 0.0), (0.0, 0.0)
        self.events.reset_base.params["pose_range"] = {"x": (-0.3, -0.3), "y": (0.0, 0.0), "yaw": (0.0, 0.0)}
        self.events.reset_base.params["velocity_range"] = {}
        self.scene.video_cam = CameraCfg(
            prim_path="{ENV_REGEX_NS}/VideoCam",
            # 1.3 m to the side, looking along +y and 12 degrees down (quaternion x, y, z, w)
            offset=CameraCfg.OffsetCfg(pos=(0.0, -1.3, 0.4), rot=(-0.0739, 0.0739, 0.7032, 0.7032), convention="world"),
            data_types=["rgb"],
            spawn=sim_utils.PinholeCameraCfg(focal_length=18.0, clipping_range=(0.05, 20.0)),
            renderer_cfg=NewtonWarpRendererCfg(),
            width=960,
            height=540,
        )
        self.video_recorders = [VideoRecorderCfg(source="sensor:video_cam", video_length=400)]


@configclass
class WalkL2EnvCfg(WalkEnvCfg):
    """The same walk on L2's URDF: only the robot and the names of its links differ."""

    def __post_init__(self):
        super().__post_init__()
        self.scene.robot = H1_L2_CFG.replace(prim_path="{ENV_REGEX_NS}/Robot")
        base = "body0_Top_plate"
        for term in (self.events.add_base_mass, self.events.base_com, self.events.base_external_force_torque):
            term.params["asset_cfg"].body_names = base
        self.terminations.base_contact.params["sensor_cfg"].body_names = base
        self.rewards.feet_air_time.params["sensor_cfg"].body_names = ".*_tibia_.*"
        self.rewards.undesired_contacts.params["sensor_cfg"].body_names = ".*_femur_.*"
