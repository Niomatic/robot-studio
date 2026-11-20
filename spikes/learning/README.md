# Spike L0: the learning chain, once, by hand

Package L0 of `docs/robot-building-plan.md` (brief 217): the gate for track L. Run on 2026-11-20 on the owner's computer
(Windows 11 Pro 10.0.26300, RTX 4090 24 GB, driver 610.88, 128 GB RAM, Python 3.12.5) with the owner's yes for every
download. **Result: the spike passed** — Isaac Lab 3.0.0 installed kit-less, a stock task trained and exported with LEAPP,
Hexapod H1 written as a URDF with STL meshes, converted, and taught to walk at a commanded speed on Newton in
72 minutes, its policy run from ONNX inside Electron. What was not run is at the end.

## Where things are

Nothing large is in the repository. The scratch folder is **`D:\RS-L0`** (`L0` in `env.sh`):

| Path | What |
| --- | --- |
| `tools/uv/` | uv 0.13.9 (the official zip, SHA-256 checked); not on the PATH of the system |
| `IsaacLab/` | the clone of `v3.0.0` (112 MB, 4,578 files) and its `.venv` (4.8 GB) |
| `projects/hexapod_h1/` | the generated external project, its own `.venv` (4.7 GB), its runs under `logs/rsl_rl/` |
| `h1/` | H1 by hand: `h1.urdf`, `meshes/*.stl` (68 MB), `usd/` (converted) |
| `h1-l2/` | H1 as package L2 writes it: `h1.urdf` and `meshes/` (`export_robot_description urdf`), `usd/`; `mjcf/` (`… mjcf`) and `mjcf-usd/` |
| `ort/` | `onnxruntime-node` 1.31.1 (296 MB unpacked) |
| `uv-cache/` (6.0 GB), `warp-cache/` (68 MB) | downloaded wheels; Warp's compiled kernels |
| `logs/` | every command's output (`<name>.log`), the GPU's memory once a second (`<name>.gpu.csv`), `summary.txt` |

Isaac Lab also writes outside it, and it is said here so nobody is surprised: small USD files fetched at run time and
lock files of NVIDIA's asset client go to `%TEMP%` (`isaaclab_usd_*`, `hub-*.lock`, a few KB), and the converters write
temporary stages to `%TEMP%`.

In this folder: `env.sh` (the environment every command needs), `run-logged.sh` (a command with its time and GPU memory),
`h1-urdf/` (`h1Urdf.spike.ts`: H1 → URDF by hand; `l2Urdf.spike.ts`: H1 as L2's writer makes it; run with
`npx vitest run --config spikes/learning/vitest.config.mts <name>`), `hexapod_h1/` (the files of the generated project
that were written by hand: the robot, the two walk tasks, PPO's settings, `gait_stats.py` that measures a played gait), `read_tb.py` and `plot_run.py` (a run read from its event file), `extra_size.py` (an extra's
download size from Isaac Lab's lock, nothing fetched), `onnx-electron/run.cjs` (the policy in Node, Electron and a worker
thread), `h1-walk.png` and `h1-walk-frames.jpg` (the result; the clip itself is `D:\RS-L0\h1-walk-clip.mp4`, 0.6 MB).

## Versions that ran

| | |
| --- | --- |
| Isaac Lab | **3.0.0**, tag `v3.0.0`, commit `e3f7d9f` — published 2026-10-20 as "generally available", not a prerelease (GitHub release). The docs' release notes page still ends at v3.0.0-beta2.patch1: it is stale, not the release |
| uv | 0.13.9 |
| Python | CPython 3.12.5 of this computer (`C:\Python312`), not a uv-managed one (see "What broke", 2) |
| PyTorch | 2.11.0+cu130, torchvision 0.26.0+cu130 (the Windows wheel is 1.9 GB) |
| Physics | Newton 1.6.1, MuJoCo and MuJoCo Warp 3.12.0, Warp 1.17.0 (its runtime says CUDA Toolkit 12.9, driver 13.3) |
| Learning | RSL-RL 5.5.1 (`rsl-rl-lib`) |
| Export | LEAPP 0.7.2, ONNX 1.22.0, onnxruntime (Python) 1.26.0, opset 20 |
| Converters (`importers` extra) | isaacsim-asset-isolated 6.2.0.0, urdf-usd-converter 0.3.2, mujoco-usd-converter 0.6.1, usd-exchange 3.0.1 |
| Running the policy | onnxruntime-node 1.31.1 (CPU), Electron 45.3.2 (Node 24.22.2), Node 22.14.0 |

## Commands that worked

In Git Bash, `source spikes/learning/env.sh` first (it sets the scratch folder, the caches, and the three uv settings
below). Every `uv run` names the same extras, or uv takes the others out again (see "What broke", 3).

```bash
# uv: the release zip into the scratch folder, checked against its .sha256
curl -sSLO https://github.com/astral-sh/uv/releases/download/0.13.9/uv-x86_64-pc-windows-msvc.zip       # 15.6 MB, 3 s
# Isaac Lab (long paths were already enabled on this computer; git needs core.longpaths)
git -c core.longpaths=true clone --branch v3.0.0 --depth 1 https://github.com/isaac-sim/IsaacLab.git     # 44 s
cd IsaacLab && git config core.longpaths true
uv sync                                                    # 170 packages, 10 min 43 s, mostly downloading
uv sync --extra leapp --extra importers                    # +13 packages, 22 s

# a stock task, trained, exported
uv run isaaclab train --rl_library rsl_rl --task Isaac-Cartpole --max_iterations 150 physics=newton_mjwarp
uv run --extra leapp isaaclab leapp export --rl_library rsl_rl --task Isaac-Cartpole physics=newton_mjwarp

# H1: written by hand (in the repo), converted
npx vitest run --config spikes/learning/vitest.config.mts h1Urdf                          # 45 s: builds H1, writes D:/RS-L0/h1
uv run --extra leapp --extra importers isaaclab -p scripts/tools/convert_urdf.py D:/RS-L0/h1/h1.urdf D:/RS-L0/h1/usd/h1.usd \
    --joint_stiffness 0.0 --joint_damping 0.0 --joint_target_type none                     # 11 s

# a project of its own, H1 given to it, trained, exported, recorded
uv run isaaclab --new --non_interactive --project_path D:/RS-L0/projects --name hexapod_h1 --author "Robot Studio L0 spike" \
    --task_name walk --robot_name h1 --workflow manager-based:single-agent --rl_library rsl_rl      # 1 s
#   then: the files of hexapod_h1/ here copied over the generated ones, the USD into src/hexapod_h1/assets/data/h1
cd ../projects/hexapod_h1 && uv sync --extra leapp --extra importers --extra video                  # 3 min 22 s + 1 min 22 s
uv run --extra leapp --extra importers --extra video isaaclab train --rl_library rsl_rl --task HexapodH1-Walk-H1 \
    --num_envs 4096 --max_iterations 4500 physics=newton_mjwarp
uv run --extra leapp --extra importers --extra video isaaclab leapp export --rl_library rsl_rl --task HexapodH1-Walk-H1 \
    physics=newton_mjwarp
H1_VIDEO=1 uv run --extra leapp --extra importers --extra video isaaclab play --rl_library rsl_rl --task HexapodH1-Walk-H1 \
    --num_envs 4 --checkpoint <run>/model_4499.pt --video --video_length 400 physics=newton_mjwarp
#   with H1_STATS=<file.json> as well, the same play also writes what the gait does (gait_stats.py)

# the same walk on the URDF L2 writes
npx vitest run --config spikes/learning/vitest.config.mts l2Urdf                          # 18 s: writes D:/RS-L0/h1-l2
uv run --extra leapp --extra importers isaaclab -p scripts/tools/convert_urdf.py D:/RS-L0/h1-l2/h1.urdf D:/RS-L0/h1-l2/usd \
    --joint_stiffness 0.0 --joint_damping 0.0 --joint_target_type none                     # 18 s (in the clone)
uv run --extra leapp --extra importers --extra video isaaclab train --rl_library rsl_rl --task HexapodH1-Walk-L2 \
    --num_envs 4096 --max_iterations 400 physics=newton_mjwarp                             # 8 min 17 s
uv run --extra leapp --extra importers isaaclab -p scripts/tools/convert_mjcf.py D:/RS-L0/h1-l2/mjcf/h1.xml \
    D:/RS-L0/h1-l2/mjcf-usd/h1                                                              # 17 s (in the clone)

# the policy in Electron's main process and a worker thread
electron.exe spikes/learning/onnx-electron/run.cjs <policy.onnx> D:/RS-L0/ort     # ELECTRON_RUN_AS_NODE unset
```

The settings in `env.sh` that matter beyond paths: `UV_PYTHON_PREFERENCE=only-system`, `UV_PYTHON=C:/Python312/python.exe`,
`UV_PYTHON_DOWNLOADS=never`, `UV_LINK_MODE=copy`, `PYTHONUTF8=1`, and `WARP_CACHE_PATH`, `UV_CACHE_DIR`, `HF_HOME`
pointing into the scratch folder.

## Times and sizes

| Step | Wall time | Notes |
| --- | --- | --- |
| Isaac Lab environment (`uv sync`) | 10 min 43 s | 170 packages; 4.4 GB downloaded into the cache, 4.4 GB installed |
| `leapp` + `importers` extras | 22 s | onnxruntime 12.4 MB, usd-optimize 75 MB among them |
| Generated project's environment | 3 min 22 s | a second environment of 4.7 GB, resolved on its own (What broke, 4) |
| Cartpole, 150 iterations, 4096 envs | 115 s | 62 s of training (≈199 k steps/s); start-up ≈ 50 s, of it 17.6 s compiling Warp's kernels the first time; +0.6 GB of GPU memory |
| Cartpole LEAPP export | 93 s | most of it starting the environment |
| H1 → URDF (by hand) | 45 s | building H1 through the kernel; 19 links, 18 joints, 2.52 kg, 68 MB of STL (base 360 k triangles) |
| URDF → USD | 11 s | 17 MB of USD: the six identical legs are stored once |
| H1, 5 iterations, 512 envs | 117 s | 0.6 s an iteration; scene 9.5 s, solver 10 s |
| **H1 walk, 4,500 iterations, 4096 envs** | **72 min 38 s** | 4,318 s of training, ≈ 0.96 s an iteration, ≈ 108 k steps/s (442 M steps in all); the card held 7.1 GB on average against 6.3 GB idle (it has no per-process figure under WDDM) |
| H1 LEAPP export | 34–38 s | |
| L2's URDF → USD; 400 iterations on it | 18 s; 8 min 17 s | 1.9 MB of USD (with the parts' colours); 1.1 s an iteration, ≈ 92 k steps/s |
| A 400-step clip, 4 envs, 960 × 540 | ≈ 60 s | rendered on the GPU by Newton's Warp renderer, no window |
| ONNX in Electron | see below | |

## The result

H1 learned to walk at a commanded speed (forward and sideways up to 0.2 / 0.1 m/s, turning up to 0.6 rad/s) on flat
ground. **Most of it was learned in the first 10 minutes**: the mean reward rose from −2.6 to 26 by iteration 600 and
ended at 27.8; the speed error fell from 0.19 to 0.021 m/s and the turn-rate error from 0.8 to 0.052 rad/s; from the
second minute on every episode ran its full 20 s without the body touching the ground.

Played with a fixed command of 0.15 m/s straight ahead (16 robots, 8 s, `gait_stats.py` reading the contact sensor every
step), it **walks at 0.148 m/s with its body level** (the body's frame stays 2–9 mm above where it was built), and every foot
steps — about three touch-downs a second each, so it is not sliding. **But it is not the tripod gait of H1's firmware**: two
diagonal legs, front left (L1) and rear right (R3), carry the robot about 60 % of the time while the other four tap the ground for about 50 ms at
a time; on average two feet are down. Nothing in the reward asked for a particular gait (the feet-in-the-air term, which
pays for steps longer than 0.2 s, stayed near zero), and the servos are an assumed model (`hexapod_h1/assets/h1.py`):
this is a policy that works in this simulator, not one that has been shown to work on the robot.

![Curves of the walk](h1-walk.png)

![The learned walk, four moments of an 8 s clip, left to right](h1-walk-frames.jpg)

## What the exported bundle holds (LEAPP 0.7.2)

`isaaclab leapp export` writes, next to the checkpoint, a folder named after the task with `<task>.onnx`, `<task>.yaml`,
`<task>.png` (the pipeline as a graph), `log.txt`, and — when the policy has state to feed back — `<task>_initial_values.safetensors`.
H1's YAML (abridged; Cartpole's has the same form):

```yaml
models:
  HexapodH1-Walk-H1:
    inputs:
    - {name: robot_root_lin_vel_b, shape: [1, 3], kind: state/body/linear_velocity, element_names: [[x, y, z]], isaaclab_connection: state:robot:root_lin_vel_b}
    - {name: robot_root_ang_vel_b, shape: [1, 3], kind: state/body/angular_velocity, ...}
    - {name: robot_root_quat_w,    shape: [1, 4], kind: state/body/rotation, element_names: [[qx, qy, qz, qw]], ...}
    - {name: base_velocity,        shape: [1, 3], kind: command/body/velocity, element_names: [[lin_vel_x, lin_vel_y, ang_vel_z]]}
    - {name: robot_joint_pos,      shape: [1, 18], kind: state/joint/position, element_names: [[L1_coxa, L1_femur, L1_tibia, L2_coxa, …, R3_tibia]]}
    - {name: robot_joint_vel,      shape: [1, 18], kind: state/joint/velocity, element_names: [[… the same order …]]}
    - {name: last_action_in,       shape: [1, 18]}
    outputs:
    - {name: joint_pos,          shape: [1, 18], kind: target/joint/position, element_names: [[…]], isaaclab_connection: write:robot:set_joint_position_target_index}
    - {name: last_action_out,    shape: [1, 18]}
    - {name: joint_pos_kp_gains, shape: [1, 18], kind: kp, …}
    - {name: joint_pos_kd_gains, shape: [1, 18], kind: kd, …}
    parameters: {model_path: HexapodH1-Walk-H1.onnx, sha256sum: …, backend: onnx, opset_version: 20}
pipeline:
  configs: {frequency: 50.0}
  feedback_flow: {HexapodH1-Walk-H1/last_action_out: [HexapodH1-Walk-H1/last_action_in]}
  initial_values: HexapodH1-Walk-H1_initial_values.safetensors
system information: {leapp version: 0.7.2, torch version: 2.11.0+cu130, os: Windows-11-10.0.26300-SP0, …}
```

So, for the plan's question: **joint names and their order — yes**, by name on every joint input and output, in the
articulation's order (leg by leg: `L1_coxa, L1_femur, L1_tibia, L2_coxa …` — here the same order both URDFs list their
joints in, which nothing promises);
**the observation terms — yes**, each as a raw quantity with its meaning (`kind`) and where it comes from
(`isaaclab_connection`); the gravity vector is computed inside the graph from the quaternion; **the control rate — yes**
(`frequency`); **gains — yes**, as outputs (constant tensors); **feedback state — yes** (the last action, with its initial
values); **scales and offsets — not in the YAML**: the default joint positions subtracted from the inputs and the action's
scale and offset (H1: 0.25 rad around the default pose; Cartpole: ×100 N) are constants inside the ONNX graph, which is
what a runtime needs but not what a person reads. Observation noise is not exported (it is training-only). The order of
a vector's elements is the YAML's `element_names` — a runtime must map by name, never by position.

## Following a run from a program

- **stdout**: RSL-RL prints a block per iteration: `Learning iteration 1374/4500`, `Mean reward: 27.26`,
  `Mean episode length`, every reward term and metric, `Iteration time: 0.94s`, `Time elapsed: 0:21:37`, `ETA`. Lines carry
  ANSI colour codes; the banner is box-drawn Unicode (hence `PYTHONUTF8=1` on a cp1252 console).
- **Files**: `logs/rsl_rl/<experiment_name>/<YYYY-MM-DD_HH-MM-SS>/` holds `events.out.tfevents.*` (TensorBoard),
  `model_<iteration>.pt` every `save_interval` (and the last), `params/agent.yaml` and `params/env.yaml` (the whole
  configuration as run), `git/IsaacLab.diff`, `run.json` (task, library, start time). The folder is printed in the first
  lines (`[INFO] Logging experiment in directory: …`, `Exact experiment name requested from command line: …`); `--run_timestamp`
  sets it.
- **The event file is readable while the run writes it** (`read_tb.py`, `plot_run.py`, with tensorboard's own reader, a
  dependency of Isaac Lab): one point per iteration of `Train/mean_reward`, `Train/mean_episode_length`, every
  `Episode_Reward/<term>`, `Metrics/base_velocity/error_vel_xy` / `error_vel_yaw`, `Loss/*`, `Perf/total_fps`,
  `Perf/collection_time`, `Perf/learning_time`, `Policy/mean_std`, with the wall time of each.
- **Stopping a run** takes the whole process tree: `bash → uv.exe → isaaclab.exe → python.exe → python.exe`. Killing uv
  alone leaves the training running.

## The policy in Electron (onnxruntime-node 1.31.1, CPU, one thread)

| Policy | Where | Load | A step |
| --- | --- | --- | --- |
| Cartpole (16 KB) | Node 22.14.0 main thread | 73 ms | 29 µs |
| | Node worker thread | 2 ms | 27 µs |
| | **Electron 45.3.2 main process** | 92 ms | 66 µs |
| | Electron worker thread | 2 ms | 23 µs |
| H1 walk (210 KB, 7 inputs, 4 outputs) | Node main thread | 51 ms | 51–58 µs |
| | Node worker thread | 4–6 ms | 57–59 µs |
| | **Electron 45.3.2 main process** | 74–80 ms | 86–103 µs |
| | **Electron worker thread** | 4–5 ms | 48–52 µs |

Both load and infer in Electron's main process and in a worker thread there, with the package's own prebuilt Windows
binary (`bin/napi-v6/win32/x64`, installed with `--ignore-scripts`: nothing is downloaded at install on Windows). Three
runs each, the computer otherwise idle; the first load in a process pays for loading the library (the second, in the
worker, does not). In Electron's main process a step costs about twice what it costs in a worker thread. At 50 Hz a step
of 0.1 ms is 0.5 % of its 20 ms. The ONNX's outputs were not compared with the PyTorch policy's (LEAPP reports
"Success" after tracing; L6 should check the two agree on recorded inputs).

## What broke, and how it was worked around

1. **uv's own installer** would change the PATH; the release zip was used instead (`tools/uv`). In Git Bash a PATH entry
   `D:/…` is split at its colon: `env.sh` adds it as `/d/…`.
2. **Isaac Lab says `python-preference = "only-managed"`** in its `pyproject.toml`. With this computer's Python (no
   download), uv deleted and rebuilt the whole 4.4 GB environment on *every* `uv run` (23 s each). `UV_PYTHON_PREFERENCE=only-system`
   fixes it; the alternative is to let uv fetch its own CPython (a further download to ask about).
3. **`uv run` makes the environment exact**: a run without `--extra leapp` uninstalls LEAPP again. Every command names
   the same extras.
4. **The generated external project has no lock of its own**: it resolved its own versions (gymnasium 1.4.0 against
   Isaac Lab's 1.3.0, hydra-core 1.4.0rc3 against dev10, newer certifi, grpcio, gitpython …), and made a second 4.7 GB
   environment. It points at the Isaac Lab clone by a relative path (`../../IsaacLab`), so the two must stay side by side.
   The pins that matter (torch, newton, warp, mujoco, usd-exchange) are held by its `override-dependencies`.
5. **The template's only content is Cart-pole.** The walk was written by hand by subclassing Isaac Lab's own
   `LocomotionVelocityRoughEnvCfg` (`isaaclab_tasks.core.velocity`), as its flat ANYmal task does, with what a 2.5 kg robot
   needs changed (`hexapod_h1/tasks/walk/config/h1/env_cfg.py`).
6. **The URDF converter nests the links** (`/Robot/Geometry/base/L1_coxa/L1_femur/L1_tibia`); the stock task's contact
   sensor looks one level down (`{ENV_REGEX_NS}/Robot/[^/]*`) and had to be `{ENV_REGEX_NS}/Robot/.*`. Body names stay the
   URDF's link names.
7. **The two converters read their output argument differently**: `convert_urdf.py <in> X` writes into the folder `X`
   (`X/<name>/<name>.usda`), `convert_mjcf.py <in> X` writes beside `X` (`dirname(X)/<name>/<name>.usda`). The
   `Generated USD file:` line of their output is the place to read it from.
8. **`--video` without a visualizer starts a headless Kit visualizer, which needs Isaac Sim**; `--viz newton_gl` opens a
   real window on Windows even with `headless=True` (pyglet's headless mode is Linux EGL only). What worked: a camera
   sensor with `renderer_cfg=NewtonWarpRendererCfg()` (a camera's default renderer is Isaac Sim's RTX: "Isaac Sim is not
   installed") and `video_recorders=[VideoRecorderCfg(source="sensor:video_cam")]`. A camera made under a link of the
   robot did not follow it: the camera stands at the side of each environment instead.
9. **Stock tasks fetch their assets at run time** from NVIDIA's S3 (`omniverse-content-production`): `cartpole.usd` and
   `default_ground_plane.usda` (a few KB, into `%TEMP%`). H1's own USD is local; its flat ground still came from there.
   Training offline was not tried.
10. **11 of H1's modules have no mass** in the catalogue (both computers, both servo drivers, the IMU, the regulator, the
    antenna, the four test pads): 1 g each was used, by my script and by L2's writer alike.
11. **`play` writes a second export of its own** every time it runs: RSL-RL's `exported/policy.pt` and `exported/policy.onnx`
    beside the checkpoint — the bare network, without LEAPP's wiring, rate or names. Only LEAPP's folder is the bundle.

## Answers to the plan's open questions (section 7)

- **Is Isaac Lab 3.0.0 the general release?** Yes: `v3.0.0`, 2026-10-20, "generally available", not a prerelease; it is
  what was installed and run. (`isaaclab==3.0.0` is also on PyPI.) 2.3.2 on Isaac Sim 5.1 is not needed as a fallback.
- **Mesh formats the URDF converter takes**: binary STL loads as it is — relative path, metres, no `package://`, no change
  to the URDF. OBJ (`tinyobjloader`) and DAE (`pycollada`) are among the converter's dependencies but were not tried.
- **What LEAPP's YAML holds beyond the rate**: joint names and order, every input's meaning and source, every output's
  target, gains, feedback state with initial values, the model's hash; not the scales and offsets (in the graph). See above.
- **The LeRobot version GR00T's fine-tuning takes**: not settled — package L8's; nothing of GR00T was run.
- **Every Jetson figure against its datasheet**: package L1's (built the same day), not this spike's.

## Recommendations

**L2 — the robot description** (built the same day; checked here against NVIDIA's converter):
- L2's URDF of H1 (`export_robot_description urdf`) converts with Isaac Lab's `convert_urdf.py` in 18 s with nothing
  changed, and **the same walk trains on it as well as on the hand-written one** (`HexapodH1-Walk-L2`, 400 iterations:
  mean reward 25.6, speed error 0.032 m/s, turn error 0.080 rad/s; the hand-written robot had 25.2, 0.033 and 0.087 at
  the same iteration). It agrees with the hand-written one: the same 19 bodies, 18 joints, frames and joint origins,
  2.52 kg; the base's inertia differs by about 2 %. It simulates about 15 % slower (92 k against 108 k steps/s): its
  bodies have several collision shapes each (the base 52) where the hand-written one has one convex hull a link.
- **Name links for a trainer**: L2 names a link after its body's first part (`body0_Top_plate`, `body3_L1_tibia_servo`),
  so a task names the base and the feet by those; the hand-written URDF named links after the joint that moves them
  (`base`, `L1_tibia`). Task templates want stable names: `base` for the root, and a link name from which the foot can be
  told (L5 can also generate the regex from the description — it knows which bodies touch the ground).
- Keep binary STL, metres, relative `meshes/` paths, frames parallel to the world: all of it loaded as it is.
- The catalogue's missing masses (above) should be filled; the description already says so in its notes.

**L4 — the trainer contract, Isaac Lab as an add-on**:
- **Pin** Isaac Lab by tag (`v3.0.0`) and use its `uv.lock`; pin uv (0.13.9). Run every command with the same `--extra`
  set (`leapp`, `importers`, plus `video` when recording). Set `UV_PYTHON_PREFERENCE=only-system` (or let the person agree
  to uv's own Python), `UV_CACHE_DIR`, `WARP_CACHE_PATH`, `HF_HOME` and `PYTHONUTF8=1`; enable `core.longpaths` for the
  clone.
- The install is two downloads to ask about separately: the clone and `uv sync` (≈ 4.4 GB, 11 min here), and nothing
  else for Newton; Isaac Sim is a third (6.34 GiB of 24 wheels, the largest the 5.5 GB `isaacsim-extscache-kit`, measured
  from the lock without downloading — `extra_size.py`) with a licence only the person accepts.
- **Progress** from the TensorBoard event file (readable while it is written, one point per iteration); stdout as the
  fallback. The run's folder is known before it starts (`--run_timestamp`). **Stop** by killing the process tree.
  A first run spends ≈ 20 s compiling Warp's kernels into `WARP_CACHE_PATH`; later runs reuse them.
- Recording a clip needs no window: a camera sensor on Newton's Warp renderer (8, above). A fixed camera per environment;
  for a camera that follows the robot, write the camera's pose each step (not tried).
- Read the converter's output path from its `Generated USD file:` line (7, above).

**L5 — learning tasks from the robot**:
- Generate the task as the spike's `env_cfg.py` is written: subclass Isaac Lab's own task family
  (`LocomotionVelocityRoughEnvCfg` for walking) and override what the robot changes — the robot, the foot / thigh / base
  link names, command ranges and tracking widths for its size and speed, push and reset ranges, action scale, torque
  penalty for its actuators. Do not copy the template's Cart-pole content; do not write a task from nothing.
- Generate the robot's `ArticulationCfg` from the description: `UsdFileCfg` on the converted USD with
  `activate_contact_sensors=True`; a `DCMotorCfg` per servo family from the catalogue (`saturation_effort` = stall torque,
  `actuator_velocity_limit` = no-load speed), with stiffness, damping and armature as the studio's own MJCF has them
  (stated as assumed until L3 identifies a servo).
- Give the generated project Isaac Lab's lock (or a `uv export` of it as constraints) so it does not resolve its own
  versions (4, above); keep it beside the clone or write the clone's absolute path into `[tool.uv.sources]`.
- The stock walk observes the body's linear velocity, which a real hexapod cannot measure without an estimator: a template
  for robots without one should leave it out.
- **Say which gait is wanted.** Asked only to track a speed, H1 found a gait of its own (two diagonal legs bearing the
  load, four tapping), not the tripod its firmware walks. A template for a multi-legged walk should carry a gait term — a
  contact pattern or phase per leg, or the feet-in-the-air term with a threshold suited to the robot's step (0.2 s here
  was too long for H1's quick steps) — and the generated task should state what it rewards.
- Fix the contact sensor's prim path for nested links (6, above).
- H1 learned nearly all of it in 10 minutes of the 72; how long a run goes should be the agent's choice, with the curve
  to decide by (L4 reads it while it runs).

**L6 — policies as project data, played here**:
- Import the whole LEAPP folder: `.onnx`, `.yaml`, `_initial_values.safetensors` (and keep `.png` as the picture of it).
- Map every input and output **by name**, from `element_names`, never by position: the policy's joint order is the
  articulation's, which matched the URDF's here but is the simulator's to choose. Feed `last_action_out` back into `last_action_in`, starting from the
  safetensors' values. Inputs are raw: body velocities in the body frame, the orientation as a quaternion `x, y, z, w`,
  joint positions and velocities as measured — the graph subtracts the default pose and scales the action.
- Run at `pipeline.configs.frequency` (50 Hz for H1). onnxruntime-node runs in Electron's main process and in a worker
  thread: put it in the physics worker, beside our MuJoCo (a step ≈ 0.05 ms there; twice that in the main process).
  Pin `onnxruntime-node` and install it with `--ignore-scripts` (the Windows binary is in the package).
- Apply the outputs as Isaac Lab does: `joint_pos` as position targets of a PD with the exported `kp`/`kd`, clipped by the
  actuator's torque — our MuJoCo's position servo is the same shape. Check `sha256sum` of the ONNX against the YAML.

## What was not run

- **Isaac Sim with PhysX** (step 6): the owner chose to leave it ("کنارش بگذار"). It would be 6.34 GiB of downloads and
  a licence only the owner accepts. Nothing of PhysX was compared.
- The policy was **not played in our own MuJoCo** (L6's), not deployed, not run on hardware; no robot has walked by it.
- L2's MJCF (`export_robot_description mjcf`) converts with `convert_mjcf.py` (17 s, nothing changed) but was **not
  loaded** into a task; the URDF is the route that was trained on.
- A run over **SSH or in NVIDIA's container**; training **offline**; **OBJ / DAE** meshes; a camera that follows the robot.
- GR00T, LeRobot datasets, Jetson figures (L8, L1).
