# The AI place — design and plan

Brief 220 (2026-11-20). Robot Studio is a tool for designing and building robots; this document is the design of the
part of that tool where a robot's **AI models** are made and managed, what of it is built, and the work packages that
finish it. It replaces the proposal of `docs/robot-building-plan.md` section 3 for *where training lives in the window*
(package L9); the engines that plan chose — Isaac Lab for reinforcement learning, a robot description with MJCF and
URDF writers, AI computers as typed parts — stand, and are what this place is built on.

## 1. The rule: three places, never mixed

| Place | What is made there | What it never holds |
| --- | --- | --- |
| **AI** | The robot's trained brain: a model's architecture and weights, where it came from (a file, a hub, a training run, a fine-tune), its datasets and runs, how well it does, which computer runs it | Programs. No firmware, no control code |
| **Code** | Every program of the robot: firmware, controllers, interfaces, later FPGA, the software that runs on a server or a PC | Weights, and how they were made. Code *uses* a model through a generated, read-only interface |
| **Build** | Getting it onto the real thing: programming boards, deploying a computer's files — the models that run on it among them | Design |

A model is put on a computer of the robot in the AI place. That computer's code is then given `robot_ai.py`
(`robot_ai.h` on a microcontroller), which names the model's file beside the code and its tensors; the program loads it
with the runtime of its choice and calls it. A vision model that finds a path is an AI model; the loop that reads the
camera, calls the model and commands the motors is code.

## 2. What a model is

Project data (`Project.aiModels`, `ai/models.json` in the package) with its files as bytes on disk
(`ai/models/<id>/`), like an extension's files: listed by the manifest, never rewritten by a save, not in the undo
history.

| Field | What it says |
| --- | --- |
| `id`, `name`, `task`, `description`, `license`, `notes` | What it is. `task`: policy, vision, language (and multimodal), speech, other — how the place groups models |
| `origin` | A file of a computer (its name, never its path), or a hub with the repository and the exact revision |
| `files`, `main`, `format` | Its files with size and SHA-256; which one is the model itself; ONNX, safetensors, GGUF, TensorFlow Lite, PyTorch, TensorRT engine, other |
| `inputs`, `outputs`, `parameters`, `precision`, `producer`, `opset`, `architecture`, `missing` | **Read from the file**, never typed: an ONNX graph's inputs and outputs with their shapes, the count and type of its weights, what wrote it; a safetensors header's tensors; the architecture a `config.json` names |
| `runsOn`, `needs` | The part that runs it (a programmed board, or a part with a compute profile), and what it takes of it — which the compute budget of package L1 holds that computer to |

Planned beside it (packages below): `versions` (a model's lineage: fine-tuned from, converted from, trained by which
run), `runs`, `datasets`, `evaluations`.

## 3. The place in the window

One place in the top bar, **AI**, after Code. On the left the robot's models by task and one button, *Add a model*. On
the right the picked model on one page:

1. its name, where it came from, its task;
2. **its way into the robot as a strip of steps** — today four: *In the project → Tried here → On a computer → Used by
   code*; the strip grows as the lifecycle is built (*Trained* before "Tried here") and never shows a step that does
   nothing, nor one a model could never take (*Tried here* for a format nothing on this computer runs);
3. what it is in four numbers (format, parameters, size, licence);
4. **what it reads and gives**, as a picture: inputs → the model → outputs, with their shapes;
4a. **trying it here** (AI3): one button, what its inputs are fed with, a size for each dimension it leaves open; then
   what a call costs, how long it loads, the memory it took, and each output with its shape, range and first numbers —
   said as measured on this computer, never as the robot's;
4b. **playing it on the robot** (AI3; a policy whose wiring was read and whose joints are this robot's): the command and
   one button; then the body's path seen from above and what it did against what it was told — and the way to control
   mode of the Robot place, where the policy drives the robot live and the keys tell it where to go;
5. **where it runs**: the robot's computers as cards, a meter of the memory it takes against what that computer has;
6. **how code uses it**: the generated file's name, three lines of use, a button into the Code place;
7. its files.

Adding is one dialog with the ways a model comes in as tabs: *From this computer*, *From Hugging Face*; *Train* and
*Fine-tune* join them when they are built (AI4, AI6). Everything is a command or a service method with an MCP tool:
an agent does all of it.

## 4. The lifecycle, and what each step stands on

Principle 7 (integrate, do not reinvent) and principle 9 (the app holds what is universal; a program is a pinned
download; what is one maker's or heavy is an add-on) decide every row.

| Step | What the person or the agent does | Stands on | State |
| --- | --- | --- | --- |
| **Source** | Bring a model in: files of this computer; a public model of Hugging Face (search, files, download checked against the hub's checksums) | Readers of our own for ONNX (protobuf, read through a window) and safetensors; Hugging Face's public HTTP API behind `ModelHub` | **Built (AI1, AI2)** |
| **Data** | What a model learns from: episodes recorded from the simulation or the robot, pictures with labels, a dataset of a hub | LeRobot's dataset format for episodes; a hub's datasets API | AI5 |
| **Train** | A run: a recipe (the task or the dataset, the trainer, the machine), started, followed live, stopped; its checkpoints become versions of a model | **Trainers as add-ons** behind one contract: Isaac Lab (reinforcement learning, on Newton without Isaac Sim or on PhysX), and a *script trainer* for any Python training project — LeRobot (imitation, vision-language-action), Ultralytics (detection), a `transformers` Trainer. Runs are background jobs on this computer, over SSH, or in a container | AI4 (after spike L0) |
| **Simulate** | The world a policy is trained and tried in | The robot description of package L2 (MJCF, URDF with meshes): our own MuJoCo for play and quick checks; Isaac Lab's Newton for training at scale | L2 and L3 built. Generated Newton tasks carry explicit actuator settings and become stale when those settings change. MuJoCo also reads declared IMUs, joint encoders and foot contacts. Connecting their channels to training observations remains open. |
| **Fine-tune** | Start from a model the project has (or a hub's) and a dataset; the result is a new version | The same trainer contract; GR00T's fine-tuning needs a 40 GB GPU — a remote machine | AI6 |
| **Evaluate** | Run a model here: a policy played in our physics before it moves hardware; a vision model on sample pictures; latency and memory measured | ONNX Runtime (`onnxruntime-node` 1.31.1, pinned in `runtimes/onnx`, a process a run) as the runtime in the app; other formats through their own runtime on the device | **Built in part (AI3)**: an ONNX model run on made-up or given inputs and measured here; a policy played on the robot in our physics by the wiring its exporter wrote (LEAPP), as a run with numbers and live in control mode. A vision model on pictures: not yet |
| **Convert** | Make the file the computer needs: export to ONNX, quantise, build a TensorRT engine on the Jetson it will run on, a C array for TensorFlow Lite Micro | The frameworks' own exporters, run as jobs; TensorRT only on the target (an engine is tied to its GPU) | AI7 |
| **Deploy** | Put it on the computer with the code that uses it | Run and Deploy of the Code place: a model's files are copied beside the code, under `models/<id>/` | **Built (AI1)** for copying; runtime set-up on the device: AI8 |
| **Use** | The program loads the model and calls it | The generated `robot_ai.py` / `robot_ai.h` (package C4's generators) | **Built (AI1)** |

Robot Studio implements no learning algorithm, no optimiser and no inference engine: it starts, follows and records the
work of the tools that do.

## 5. Work packages — track AI

One agent each, by AGENTS.md sections 4, 7 and 8; a package that adds a surface to the window looks at it in a sandbox
in both themes before it is called done.

| Id | Package | Owns | Depends on | Done when |
| --- | --- | --- | --- | --- |
| **AI1** | **Models as project data, and the AI place** — *built 2026-11-20* | `core/ai/`, `core/commands/ai.ts`, `core/codegen/aiFile.ts`, `server/ai/ModelService.ts`, `mcp/aiTools.ts`, `features/ai/` | C4, L1 | A model brought in from files, read (ONNX, safetensors), kept in the package, put on a computer and held to its memory, named to that computer's code, copied beside it on Run and Deploy; the place in both themes; an agent does all of it |
| **AI2** | **Model hubs: Hugging Face** — *built 2026-11-20* | `server/ai/ModelHub.ts` | AI1 | Search, a repository's files at an exact revision, a download as a background job checked against the hub's sizes and SHA-256, recorded with its origin and licence; an agent's download waits for the person's yes. Tested against a stand-in; the real hub was searched and read, nothing was downloaded from it |
| **AI3** | **A runtime in the app: run and measure a model** — *first and second part built 2026-11-20* | `runtimes/onnx/`, `core/ai/trial.ts`, `server/ai/runtime/` behind `InferenceRuntime`, `get_ai_runtime` and `run_ai_model`, the sheet's *Try it here* block and the strip's *Tried here* step | AI1; the owner's yes for `onnxruntime-node` (given 2026-11-20) | **Built:** an ONNX model run on made-up or given inputs with its outputs, its time per call and the memory its process gained measured here (said as this computer's, not the robot's); the H1 policy of spike L0 read and run by hand. **Built, second part:** a policy played in our MuJoCo before it moves hardware (the plan's L6) from the wiring LEAPP's YAML holds — what each input and output is, the joint order, the rate, the action fed back; the gains it gives are not used —: `core/ai/{wiring,policy,policyRun}.ts`, `server/ai/runtime/PolicyPlayer.ts`, `simulate_policy`, the sheet's *Play it on the robot*, and live in control mode (*Policy*: the policy moves the servos, the keys tell it where to go). The H1 policy of spike L0 walks H1 there: 0.141 m/s told 0.15, 0.57 rad/s told 0.5, standing when told nothing. **Still open:** a policy as a control (keys and commands linked to it) and the robot's own controller loop generated from the wiring; other exporters' wiring and more kinds of input (a height scan, contacts, a gait phase); a vision model run on pictures of the project; real inputs given in the window; a run on the robot's own computer |
| **AI4** | **Training runs and the trainer contract** — *base built 2026-11-20* | `core/ai/runs.ts`, `server/training/` (jobs, local and SSH runners, log readers), host contract 3, `addons/isaac-lab/`, the *script trainer* | L0 (its findings), AI1 | A run as project data (recipe, machine, status, metrics, checkpoints); started, followed with live curves, stopped and resumed from the window and over MCP; Isaac Lab as an official add-on and a generic trainer that runs a training script of the project and reads its metrics; a finished run's checkpoint becomes a model version (replaces the plan's L4) **Built:** a run as project data (`core/ai/training.ts`, `ai/runs.json`), the service that runs, logs, follows and stops a trainer's programs and brings the model in (`server/training/`), host contract 3, the script trainer in the app, Isaac Lab as the official add-on `addons/isaac-lab`, six MCP tools, the runs in the AI place with their curves and a dialog; proved by Isaac Lab 3.0.0 training H1 for 3 iterations with 64 environments, its LEAPP export brought in and played once in our physics. **Still open:** installing Isaac Lab, runners over SSH and in a container, resume, TensorBoard's event files, a run's checkpoints as versions (AI8) |
| **AI5** | **Tasks and datasets** | `core/ai/datasets.ts`, `core/ai/tasks.ts`, `core/ai/robotBrief.ts`, `server/training/TaskService.ts`, the Isaac Lab add-on's `task.mjs` | AI4, L2, L3 | A reinforcement-learning task generated from the robot as an Isaac Lab task the agent edits as code (the plan's L5); a dataset as project data — recorded episodes in LeRobot's format, labelled pictures, one taken from a hub — with what it holds shown, not its bytes. **First half built 2026-11-20**: a learning task written from the robot by its trainer's add-on (host contract 4) — Isaac Lab's walk, run with the clone's Python through the task's launcher (AGENTS.md section 6, "Learning tasks"); datasets not built |
| **AI6** | **Fine-tuning** | `core/ai/finetune.ts`, trainer recipes | AI4, AI5 | A fine-tune started from a model and a dataset on this computer or a remote one, its result a new version that names its base; GR00T's as a recipe for a machine with the memory it needs (the plan's L8) |
| **AI7** | **Convert and optimise** | `server/ai/convert/` | AI3 | ONNX exported from a PyTorch checkpoint by its own exporter, quantised variants, a TensorRT engine built on the target over SSH, a C array for a microcontroller — each a job whose output is a version with its lineage |
| **AI8** | **Versions and deployment** | `core/ai/versions.ts`, Build → Program | AI4, C2 | A model's versions with what made each, the one deployed marked; the runtime a computer needs installed and checked there; a deployed model's checksum read back from the device (the plan's L7) |
| **AI9** | **More formats and hubs** | `core/ai/inspect.ts`, `ModelHub` implementations | AI1 | GGUF and TensorFlow Lite read like ONNX; gated models with the person's own token kept on this computer; a second hub behind the same interface |

How it maps to the plan of brief 217: L4 → AI4, L5 → AI5, L6 → AI3, L7 → AI8, L8 → AI6, L9 → AI1 (the place is built,
as a place of its own, by the owner's decision). L0, L1, L2 and L3 are unchanged.

## 6. Open points for the owner

1. **A runtime inside the app** (AI3): `onnxruntime-node` is a dependency of some 100 MB with native binaries. As a
   dependency of the app, or as a program fetched after a yes like the slicers? *Answered 2026-11-20 ("yes, build it"):
   it comes with the project — pinned in `runtimes/onnx`, a folder of its own beside the app as `eda/` is, installed by
   the project's `npm install` and pruned to this computer's binaries (68 MB on Windows x64). Say so if it should be
   fetched on first use instead.*
2. **Hugging Face in the app or as an add-on.** It is in the app: about 200 lines, and it is to models what KiCad's
   libraries are to footprints. By the test of principle 9 it is *light* but one service; say so if it should move out.
3. **Large models.** All models of a project together are at most 768 MB, because a project is exported as one plain
   zip. A language or vision-language-action model of gigabytes needs a model store outside the project, referenced
   by source and checksum and fetched again on another computer — proposed as part of AI8.
4. **Gated models** need the person's Hugging Face token. Kept on this computer like a printer's key, never shown to an
   agent — proposed in AI9.
5. **The downloads training needs** (Isaac Lab, a Python environment for the script trainer) are still the owner's yes,
   as in the plan's section 6.

## 7. What is not built

Fine-tuning, datasets, conversion and versions — everything of section 4 not marked built — and of evaluation all but the
trial of AI3's first part. The place says so by not offering them. Training is built as AI4's base: a run of a trainer —
the script trainer, or Isaac Lab as an add-on — on this computer only, followed by what it prints; Isaac Lab is found where it was
laid out by hand (the studio installs nothing of it), Isaac Sim was not run, and no run longer than a few minutes was made. GGUF, TensorFlow Lite, PyTorch and TensorRT files are kept and deployed but not read, and only ONNX is run. A
model's memory need is what somebody states, else the size of its weights taken as the least — what a trial measures on
this computer is not taken for it. A model is run here as a check that it loads and answers, on made-up or given
inputs. A policy with LEAPP's wiring moves the simulated robot in Robot Studio's own physics — a check before hardware, not a
proof —; no policy has moved a real robot, and nothing generates the loop that would run one there.
