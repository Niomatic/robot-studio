/**
 * The description NVIDIA's LEAPP 0.7.2 wrote beside the walking policy Isaac Lab 3.0.0 trained for Hexapod H1 (spike L0,
 * spikes/learning) — as written, byte for byte: what a policy's wiring is read from, for the tests.
 */
export const LEAPP_H1_YAML = `models:
  HexapodH1-Walk-H1:
    inputs:
    - name: robot_root_lin_vel_b
      dtype: float32
      shape: [1, 3]
      type: tensor
      kind: state/body/linear_velocity
      element_names: [[x, y, z]]
      isaaclab_connection: state:robot:root_lin_vel_b
    - name: robot_root_ang_vel_b
      dtype: float32
      shape: [1, 3]
      type: tensor
      kind: state/body/angular_velocity
      element_names: [[x, y, z]]
      isaaclab_connection: state:robot:root_ang_vel_b
    - name: robot_root_quat_w
      dtype: float32
      shape: [1, 4]
      type: tensor
      kind: state/body/rotation
      element_names: [[qx, qy, qz, qw]]
      isaaclab_connection: state:robot:root_quat_w
    - name: base_velocity
      dtype: float32
      shape: [1, 3]
      type: tensor
      kind: command/body/velocity
      element_names: [[lin_vel_x, lin_vel_y, ang_vel_z]]
      isaaclab_connection: command:base_velocity
    - name: robot_joint_pos
      dtype: float32
      shape: [1, 18]
      type: tensor
      kind: state/joint/position
      element_names: [[L1_coxa, L1_femur, L1_tibia, L2_coxa, L2_femur, L2_tibia, L3_coxa,
          L3_femur, L3_tibia, R1_coxa, R1_femur, R1_tibia, R2_coxa, R2_femur, R2_tibia,
          R3_coxa, R3_femur, R3_tibia]]
      isaaclab_connection: state:robot:joint_pos
    - name: robot_joint_vel
      dtype: float32
      shape: [1, 18]
      type: tensor
      kind: state/joint/velocity
      element_names: [[L1_coxa, L1_femur, L1_tibia, L2_coxa, L2_femur, L2_tibia, L3_coxa,
          L3_femur, L3_tibia, R1_coxa, R1_femur, R1_tibia, R2_coxa, R2_femur, R2_tibia,
          R3_coxa, R3_femur, R3_tibia]]
      isaaclab_connection: state:robot:joint_vel
    - name: last_action_in
      dtype: float32
      shape: [1, 18]
      type: tensor
    outputs:
    - name: joint_pos
      dtype: float32
      shape: [1, 18]
      type: tensor
      kind: target/joint/position
      element_names: [[L1_coxa, L1_femur, L1_tibia, L2_coxa, L2_femur, L2_tibia, L3_coxa,
          L3_femur, L3_tibia, R1_coxa, R1_femur, R1_tibia, R2_coxa, R2_femur, R2_tibia,
          R3_coxa, R3_femur, R3_tibia]]
      isaaclab_connection: write:robot:set_joint_position_target_index
    - name: last_action_out
      dtype: float32
      shape: [1, 18]
      type: tensor
    - name: joint_pos_kp_gains
      dtype: float32
      shape: [1, 18]
      type: tensor
      kind: kp
      element_names: [[L1_coxa, L1_femur, L1_tibia, L2_coxa, L2_femur, L2_tibia, L3_coxa,
          L3_femur, L3_tibia, R1_coxa, R1_femur, R1_tibia, R2_coxa, R2_femur, R2_tibia,
          R3_coxa, R3_femur, R3_tibia]]
      isaaclab_connection: write:robot:write_joint_stiffness_to_sim_index
    - name: joint_pos_kd_gains
      dtype: float32
      shape: [1, 18]
      type: tensor
      kind: kd
      element_names: [[L1_coxa, L1_femur, L1_tibia, L2_coxa, L2_femur, L2_tibia, L3_coxa,
          L3_femur, L3_tibia, R1_coxa, R1_femur, R1_tibia, R2_coxa, R2_femur, R2_tibia,
          R3_coxa, R3_femur, R3_tibia]]
      isaaclab_connection: write:robot:write_joint_damping_to_sim_index
    parameters:
      model_path: HexapodH1-Walk-H1.onnx
      md5sum: 606b2dc74bc213f7101381d3e88021e2
      sha256sum: b9b40813c2d0b9b48bd698ea54a2e713fd52399bc2d6c15252816229e7919dde
      backend: onnx
      warp_segments: 0
      opset_version: 20

pipeline:
  configs:
    frequency: 50.0
  data_flow: {}
  feedback_flow:
    HexapodH1-Walk-H1/last_action_out: [HexapodH1-Walk-H1/last_action_in]
  initial_values: HexapodH1-Walk-H1_initial_values.safetensors
  inputs:
    HexapodH1-Walk-H1: [robot_root_lin_vel_b, robot_root_ang_vel_b, robot_root_quat_w,
      base_velocity, robot_joint_pos, robot_joint_vel]
  outputs:
    HexapodH1-Walk-H1: [joint_pos, joint_pos_kp_gains, joint_pos_kd_gains]

system information:
  cuda version: '13.0'
  leapp config version: '1.3'
  leapp version: 0.7.2
  os: Windows-11-10.0.26300-SP0
  python version: 3.12.5
  torch version: 2.11.0+cu130
  warp version: 1.17.0

`;
