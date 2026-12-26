# Robot Studio for education, engineering and research

A student asks why a robot's foot hits its body. A mentor wants to see which joint
limit the controller uses. A researcher wants to repeat the test after the student
graduates. Each needs a different view of the same leg.

[Robot Studio](../README.md) is an open-source desktop application that keeps a
robot's mechanical assembly, motion, wiring, circuit board, code and manufacturing
information in one editable project. The goal is to let people start with one
question and work up to designing their own machines.

![Hexapod H1 in the Motion workspace with foot paths and gait timing](readme/motion.jpg)

## Follow one design decision

Open [Hexapod H1](../samples/hexapod/project.rsproj) and choose a leg. Its three
joints have limits, its servos have driver channels, and its links have lengths.
The [firmware test](../src/server/samples/hexapod.test.ts) checks these values
against the design. A reviewer can trace what the controller will read and ask
whether it agrees with the intended movement.

An agent can use the [Model Context Protocol](agent-context-plan.md) to work on
the project while a person reviews changes in the desktop app. The person can
edit the result, undo a change or annotate the part that needs attention.
[Uploading firmware through the agent](../src/server/mcp/firmwareTools.ts)
requires approval in the Studio window.

![H1 electronics and actuator connections](readme/system-overview.jpg)

## What a grant could test

| Audience | A task to try | Evidence to collect |
| --- | --- | --- |
| Learners with an educator | Predict a movement, change a virtual joint and explain the result. | Time to a correct change, explanations and help needed. |
| Engineers and makers | Trace a changed limit into controller code and review the parts to make. | Missed inconsistencies, review time and bench measurements. |
| Instructors and researchers | Give another team a versioned [project package](project-format.md) and a test procedure. | Independent attempts, deviations and undocumented dependencies. |

## What exists today

- The [Tripod T2 record](verification/2026-11-15-tripod-t2-detail.md)
  distinguishes simulated pose cycles and firmware compilation from physical tests.
- A [dual-carriage CNC table](verification/cnc-belt-drive-v1/README.md)
  connects motor rotation to slide travel and documents a 22-step assembly plan.
  Its firmware was uncompiled in the recorded study.
- A [digital reconstruction](verification/prusa-i3-mk3s-v1/README.md) of the
  [Original Prusa i3 MK3S+](https://github.com/prusa3d/Original-Prusa-i3)
  identifies assumptions, missing components and a collision missed by a coarse
  motion check.

![The manufacturing plan for the H1 parts](readme/build-make.jpg)

These images show software. Physical performance, classroom accessibility and
learning outcomes all need independent testing. Some operations use separately
installed [engineering tools](../README.md#built-on-open-source-cores). The Studio
source is available under the [GNU AGPL v3 or later](../LICENSE). Check the
individual notices for external assets and designs.
