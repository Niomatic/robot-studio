"""Hexapod H1 as an Isaac Lab articulation (L0 spike, written by hand; L5 is to generate this file).

The USD comes from ``scripts/tools/convert_urdf.py`` run on the URDF of ``spikes/learning/h1-urdf`` (copied into
``assets/data/h1``). Every joint is driven by a DS3218 hobby servo, modelled as Isaac Lab's DC motor: stall torque and
no-load speed from Robot Studio's catalogue (``motor.servo.ds3218``: 20 kg·cm = 1.961 N·m, 0.16 s/60° = 6.545 rad/s);
stiffness as the studio's own MuJoCo model has it (full torque at 3° of error); armature as in the studio's MJCF.
The servo's inner controller is not identified: this is an assumption, said as one (package L3 measures it).
"""

import isaaclab.sim as sim_utils
from isaaclab.actuators import DCMotorCfg
from isaaclab.assets import ArticulationCfg

from . import HEXAPOD_H1_ASSETS_DIR

STALL_NM = 1.961  # DS3218: 20 kg·cm
NO_LOAD_RAD_S = 6.545  # DS3218: 0.16 s / 60°
KP = STALL_NM / 0.05236  # full torque at 3° of error (the studio's MJCF: SERVO_STIFFNESS_RAD)

H1_CFG = ArticulationCfg(
    spawn=sim_utils.UsdFileCfg(
        usd_path=str(HEXAPOD_H1_ASSETS_DIR / "h1" / "h1.usda"),
        activate_contact_sensors=True,
    ),
    # The URDF's base frame is on the ground under the body; the feet touch z = 0 in the built pose.
    init_state=ArticulationCfg.InitialStateCfg(pos=(0.0, 0.0, 0.01), joint_pos={".*": 0.0}),
    actuators={
        "servos": DCMotorCfg(
            joint_names_expr=[".*"],
            saturation_effort=STALL_NM,
            actuator_effort_limit=STALL_NM,
            actuator_velocity_limit=NO_LOAD_RAD_S,
            stiffness=KP,
            damping=KP * 0.03,
            armature=0.005,
        )
    },
    soft_joint_pos_limit_factor=0.95,
)

# The same robot from the URDF package L2 writes (`export_robot_description urdf`), converted the same way. Its links are
# named after each body's first part ("body0_Top_plate", "body3_L1_tibia_servo"), so the task names them differently.
H1_L2_CFG = H1_CFG.replace(spawn=H1_CFG.spawn.replace(usd_path=str(HEXAPOD_H1_ASSETS_DIR / "h1-l2" / "h1.usda")))
