# Project skills

## Ponytail — the coding skill of this project

Adopted at the owner's request (2026-11-13) from
<https://github.com/DietrichGebert/ponytail> (MIT, © 2026 DietrichGebert), commit
`96608e078b2d5ea607c5c3b8b5a54d1c1fba6846`, plugin version 5.3.3.

| Skill | Use |
| --- | --- |
| `ponytail` | Every coding task: the smallest change that fully solves it. |
| `ponytail-review` | Review a change (`/ponytail-review`). |
| `ponytail-audit` | Audit the whole repo (`/ponytail-audit`). |
| `ponytail-debt` | List every `shortcut:` comment (`/ponytail-debt`). |

The `SKILL.md` files are verbatim copies; do not edit them — update by copying a newer
version from upstream. Project-specific coding rules live in `AGENTS.md` (section 8) and
win where the two disagree.

Only the instruction files were copied. The upstream plugin also ships lifecycle hooks
(status band, per-task cost ledger, optional webhook); those are **not** installed here.
To get the full plugin, the owner can run `/plugin marketplace add DietrichGebert/ponytail`
and `/plugin install ponytail@ponytail` in Claude Code.
