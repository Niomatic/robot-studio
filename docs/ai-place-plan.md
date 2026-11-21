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

## 8. Guided AI workspace redesign

The owner approved the [interactive design review](ai-workspace-mockup.html) on 2026-11-21. The application
uses the approved Overview and guided Add Model and Training flows in both themes. The design review
itself uses sample data. The wizard keeps its draft while the user goes back and shows one main action at each step.

| Screen | What the person sees and does | Existing foundation |
| --- | --- | --- |
| **AI home** | Start with what the robot should do. Vision, speech recognition, robot motion and language have illustrated capability cards with example outcomes. An offline example is a separate entry. Saved models, learning tasks and runs stay reachable from the workspace navigation. | `AiView.tsx`, `ModelList.tsx`, project model and run state |
| **Choose a capability** | Pick the job in ordinary language. Vision offers tasks such as finding objects and classifying images. The wizard carries the selection forward as a search filter and an editable model purpose. | `AI_TASK_INFO`, hub pipeline tags |
| **Find a model** | Browse suggestions, search by task or name, or provide a repository ID. Import a local file or folder as an alternative in this step. Start with the task filter selected. Show a loading state, search results, an empty result with recovery, and a clear retry or local import when offline. | `ModelHub.search`, `ModelHub.repo`, `ModelService.add` |
| **Review and add** | Show the source, licence when supplied, selected format, total bytes, local runtime availability and any files needed for this model. Suggest companion files and place the file list under Details. Prefill the name from the chosen file or repository. Confirm the network download or local project copy explicitly. | `ModelHub.download`, existing project-file limits and model inspection |
| **Model and test** | Show the model's purpose and a short input → model → output diagram. Put the next useful action up front. A local test names its input and displays its output; timing, tensor shapes and raw values sit in expandable diagnostics. If the local runtime lacks the model format, explain its status and offer a compatible model or the model's files. | `ModelSheet.tsx`, `ModelTrials`, installed ONNX Runtime |
| **Use on the robot** | Pick a robot computer once the model is added. Show the known memory budget, with clear wording when only a minimum is known. Open the generated model reference in Code. Device runtime setup and actual execution on the robot have their own states. | `RunsOn.tsx`, `InCode.tsx`, compute budget, Code Run and Deploy |
| **Choose training** | Guide the user to train robot motion from a learning task or run an existing training script. For motion, offer a current task or create one from the robot. Surface missing runtime and stale-task issues with the relevant next step. | `TaskService`, `TrainingService.trainers`, Isaac Lab add-on, script trainer |
| **Configure and review** | Prefill the name, selected task and trainer defaults. A short motion preset is labelled as a smoke run. Advanced settings expose the trainer's recipe fields. The review names the runtime, input, computer, output and settings before Start. | Trainer manifest and recipe validation in `core/ai/training.ts` |
| **Follow a run** | The run has one state and current phase up front. Surface progress and reported curves, a stop action while active, and an Open model action when a model is produced. The detailed recipe and log remain available below. Failed or interrupted runs show the reason and an actionable next step. | `RunSheet.tsx`, `TrainingService` and background jobs |

### Runtime, compatibility and empty states

- Only ONNX models can be tried with the built-in runtime. A format badge is a first check. File completeness
  and a successful trial determine whether the particular model loads. Timing is measured on this computer.
- Hub search results identify the repository and task. The review uses repository details for the exact
  revision, selected-file size and licence. Account-gated downloads, missing external weights, unavailable
  formats and the remaining 768 MiB project limit each have a reason and recovery action.
- With no robot computer, the model can still be tested here or kept in the project. Assignment and the
  generated model reference are distinct from configuring a target runtime and running on the device.
- Training scripts that call conventional Python use the project's selected environment when one is set.
  Isaac Lab reports readiness through its own add-on. Starting a run is a separate action from creating a task.
- The catalogue can help someone find speech and vision models. General image preprocessing, speech recording,
  audio decoding and transcription are separate capabilities; model import alone provides no such pipeline.

### Offline Status light classifier

**Status light classifier** is a 353-byte two-class ONNX graph for green and amber indicator lights.
Its fixed linear weights compare colour channels from the supplied synthetic board images. The preview
images show the same pixels that go into the tensor. Robot Studio adds the actual ONNX file to the project,
runs it with the built-in CPU runtime, and reports the returned class, model scores and measured local latency.
The example's source and checksum stay with the project. The two bundled inputs are the example's test scope.

### Verified in the application

- In a private Windows browser workspace, the wizards added the example, ran both images with ONNX Runtime
  and showed the two actual labels. Assigning it to the T2 controller exposed the generated `robot_ai.py` reference.
- A local Python training script fitted a classifier, reported its metrics, exported an ONNX model and opened it
  from the finished run. The run screen also showed a controlled failure and stopped an active process.
- The Isaac Lab 3.0.0 add-on was detected from the local installation after the initial unavailable state.
  The wizard generated a walking task from a private Hexapod H1 and reviewed the quick setup preset
  (3 iterations, 64 environments, Newton). Verification ended at Review for this trainer.
- Hugging Face search and download were exercised against a localhost stand-in, including a gated model,
  exact-revision review, checksum verification and rejection of an obsolete revision. A stand-in native
  picker and private files exercised local file and folder review. Missing required weights kept Add disabled.

### Review and acceptance order

1. Walk through the home, capability cards, catalogue, review, model result and training flow in light and
   dark themes. Check keyboard navigation, narrow layout, back navigation and the blocked states.
2. After approval, wire Add model and its review to the existing services and approval flow. Check local
   import and use a local stand-in for search and download. Test offline and missing-file recovery.
3. Add the Status light classifier example. Use a disposable project to check its real ONNX outputs for
   both samples, then verify assignment and the generated model reference where a controller exists.
4. Wire the training wizard and run screen. Use private project data and an offline short script run to
   check prefilled settings, validation, progress, stopping, failure and opening the output model. Check the
   Isaac Lab ready and unavailable paths with the declared trainer fields and existing task contracts.
5. Verify the revised desktop flows in an isolated web sandbox in both themes and verify matching MCP actions.
   Keep the owner's running project and window available throughout.

## 9. Model lifecycle design review

Open the [interactive preview](ai-lifecycle-mockup/index.html) offline in either theme. The model
opens on How it works. Use the input thumbnails, play the example or select a step to inspect
what it hands to the next stage. The status-light images are the two bundled 32 × 32 inputs.
The illustrated model shows channel preparation, the centre crop, colour scores and the label
returned to robot code. The speech walkthrough shows microphone input, audio preparation,
transcription and output to a separate command parser.

The shell uses the layout and theme tokens of Robot and Build. Model navigation stays in the
outline, the active sheet has one main action and deeper setup remains behind its own controls.
Lifecycle & deployment keeps the working stages together and traces the selected runtime path
with curved, labelled connections. Deployment, benchmark, test response and monitoring records
in this preview are sample data.

The three initial destinations are practical starting points. Add destination accepts an onboard
computer, workstation, existing API or other host. The record gives the destination a project
identity and declares its board or address, transport, runtime and optional platform and artifact
formats. An agent proposal uses the same fields and opens for review. A definition can be listed
and selected while target compatibility, speed, deployed version and health still await evidence.

| Stage | What the user sees | What supplies the evidence |
| --- | --- | --- |
| Prepare | Source or training run, inputs and outputs, validation results and candidate artifact. Training is optional for an imported model. | Existing model provenance, the Training run and validation inputs. Preserve variant lineage when adding version records. |
| Optimize | A baseline and a proposed variant compared on representative inputs, with quality, size and latency shown where measured. | AI7 exporters or optimizers as jobs. Record tool/runtime, input set and artifact checksums. ONNX Runtime documents [quantization](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) and [profiling](https://onnxruntime.ai/docs/performance/tune-performance/profiling-tools.html) for compatible models. |
| Choose target | A board in the robot, a personal computer on the robot's Wi-Fi, or a cloud API. The animated diagram follows the selected route. | For a board, reuse the project's compute parts and budget. Show hardware capacity, runtime compatibility and benchmark measurements separately. A workstation selects a shared environment and a reachable service. A cloud target selects an existing API or a configured deployment provider. |
| Deploy | Candidate and active version, readiness, transfer, runtime verification, receipt and timestamps. | Reuse Code and Build to move program and artifact files. Record target identity and the exact checksums of model files. Atomically update the active release when the target verifies its version and health. An agent's progress report has its own source label. Attaching an existing endpoint records verification time. |
| Test | Use a known input or choose an image/audio clip where the model has that adapter. Pick a local check or a specific deployed version, and read the returned result and timings. | The existing CPU test covers the bundled status-light images. Target test adapters validate input and output, obtain approval where a sample will be sent, and distinguish inference time from end-to-end request time. |
| Monitor | Last verified version and time, health, response latency, errors and start/stop sampling. Show an unreachable or stale target with its last successful observation. | Versioned health receipts and a bounded sample stream. Keep operational metadata by default. Make capturing sensor data a separate, deliberate choice. |

### Implementation acceptance after design approval

1. Add the lifecycle to the model sheet with live evidence from existing import, training, local test and
   board assignment. Check UI and MCP against the same project records.
2. Add stable target and artifact identities, with shared project commands and matching MCP operations to
   define, inspect, update and select destinations. Offer common presets and allow an agent to describe a kit
   or service through the same fields. Append version-specific checks. Benchmark the exact candidate on
   the target, recording provider/runtime, input shape, latency distribution, throughput and peak memory.
   Show a preflight as a candidate assessment while measured results are pending.
3. Exercise deployment, test and monitoring first with the status-light classifier and a disposable local
   service. Verify health and revision before showing Serving, and check that a staged update preserves the
   previously serving version until activation. Keep the Wi-Fi inference listener separate from Studio.
4. Use the accepted Linux target runner for real board deployment after its SSH, runtime setup and boot gates
   pass. For the cloud path, verify an explicitly configured endpoint first and add managed deployment through
   its provider adapter. Keep the Studio MCP listener local. Check a wrong revision, an unreachable endpoint,
   a stopped sampling session and both supported test adapters before calling these paths ready.

### Local deployment of the status-light example

The owner approved the design and started with deployment on this computer. In the AI model sheet,
How it works follows the two bundled images through the illustrated steps and runs the selected input
with the local CPU runtime. Lifecycle & deployment shows the artifact, target and runtime state using the
same project data as the agent tools. Model testing, board assignment and the generated reference remain
available from the model sheet.

An address-free local workstation can deploy the exact bundled ONNX artifact. Deployment checks SHA-256,
stages a content-addressed copy and opens it in a supervised ONNX process. It tests both reference images
before activation. The deployed test uses that running process and labels its version and response time.
The status panel keeps the version, deployed time and last successful verification. Sampling can be started
and stopped. It records bounded response times and errors from reference inputs. The deployment stops on
project close and its receipt remains available on this computer.

The destination tools `list_ai_destinations`, `define_ai_destination` and `select_ai_destination`
use the same commands and records as the AI sheet. Agents can also read, deploy, test, sample and stop
through the deployment tools. An agent's deployment uses the app's deployment approval. Board, API and
other host definitions can be saved and selected. Their transport and runtime adapters are later delivery
steps. Performance samples are round trips to the local runtime process.

The isolated Windows app check defined and selected a workstation over MCP, staged its actual ONNX
artifact, tested both colours from the model sheet, sampled timings and stopped the deployment. It
then exercised an agent's deployment approval in the app. Service tests also cover a failed candidate
leaving a prior release active, project changes, checksum mismatch and receipt recovery after restart.

### AI Overview

The AI place uses the Build layout with a floating navigation pane and a sheet that fills the available
width. The Models branch opens the model library, the Add model wizard and each project model directly.
Overview starts with an animated SVG introduction to vision, voice, motion and language. **Add model**
offers those four capabilities and **Import files**, which opens the file or folder form directly. The
review checks the files and allows the user to choose the model's capability. **Explore training** opens
the Training page from Overview.

The separate deployment section has an animated preview of a camera frame or voice clip through the
selected route, with play and pause. Both illustrations respect reduced motion.

The destination inspector explains onboard inference, offloading to a personal computer or cloud
server, and calling a provider-hosted API. It reads local ONNX runtime availability and the project's
saved destinations. The local shortcut opens a model's deployment tab or reviews the offline example
in an empty project. Board, cloud and API shortcuts can prefill the destination dialog for a model,
or save a destination directly in an empty project. The same records remain accessible to MCP agents.
Actual deployment from the app is supported for the included classifier on this computer. Board and
remote integration require a deployment runner or a connection to the provider.

### Offload from a robot to this computer

In the Status light classifier model sheet, choose **Lifecycle & deployment → Choose target → Add Wi-Fi server**.
Select this computer's interface on the robot's private network and the port (default 8765). Review and
deploy the model, then use **Connect the robot** to copy the published endpoint, reveal its access token
and download a runnable Python client and reference frame. The robot can connect over Wi-Fi while this
computer uses Wi-Fi or Ethernet on the same reachable network. The inference listener uses HTTP on the
selected private address. If an OS firewall blocks the robot, allow the chosen port on the trusted private
network. The Studio RPC and MCP listeners stay local.

The API accepts `POST /v1/status-light` with `Authorization: Bearer <token>`, content type
`application/octet-stream`, and exactly 3,072 bytes of packed, row-major RGB8 pixels from a 32 × 32 image.
It returns the predicted colour, scores, deployed version, checksum and inference latency. The Python client
captures the centre of a Pi camera image via Picamera2 and produces the required RGB order.
[Picamera2 manual, pixel formats](https://datasheets.raspberrypi.com/camera/picamera2-manual.pdf)

**Test** sends either included colour through the same serving HTTP endpoint and reports its round trip.
**Monitor** labels probe and robot samples separately and counts authenticated API requests. There is no
image storage. Stop or close the project to retire the listener and its token. Starting a stopped
deployment generates a new token. The bundled classifier is intended for the green and amber examples.
