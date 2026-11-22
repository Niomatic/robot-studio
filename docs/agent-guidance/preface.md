# Robot Studio — AI Agent Guideline

This file is the single source of truth for every AI agent (and human) that works on this
repository. Read it fully before changing anything. If the owner gives a new requirement,
**add it to section 1 in the same change** so it is never lost.

---

## 0. The goal (read this first)

**Any robot — up to humanoids and other very complex machines — designed completely by AI
agents working through Robot Studio.** Its mechanics, its electronics and its programs are
one integrated design, and with it comes the package to make it: manufacturing drawings
that state the material, the tolerances and what each process needs (CNC milling, CNC
turning, laser cutting, acrylic and other sheet, 3D printing …). The agents write the
design; the person sees it, edits it and controls it in the window. Robot Studio is not
meant to become SolidWorks or Altium Designer — it is meant to design *robots* better and
more professionally than any of them (briefs 85–87).

How far the software is from this is measured in `docs/progress-report.html`: the areas the
goal needs, the milestones of each, and what is done. When the owner says "evaluate", that
report is brought up to date (section 7). Read it before choosing what to build next: the
largest gaps are what the goal waits for. What is missing for every class of robot, from the simplest to a humanoid —
and for training it on NVIDIA's stack — is laid out as work packages, one agent each, in `docs/robot-building-plan.md`
(brief 217): an agent that is started on a package finds its scope, its dependencies and its acceptance gate there.

---

