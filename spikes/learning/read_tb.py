"""L0: what a program can read of a run while it trains — the TensorBoard event file RSL-RL writes.

    uv run python <this file> <run folder> [tag ...]

Prints every scalar tag with its number of points and last value, then the full series of the tags asked for,
as JSON (step, wall time, value). Uses tensorboard's own reader (a dependency of Isaac Lab).
"""

import json
import sys

from tensorboard.backend.event_processing.event_accumulator import EventAccumulator

run = sys.argv[1]
acc = EventAccumulator(run, size_guidance={"scalars": 0})
acc.Reload()
tags = acc.Tags()["scalars"]
summary = {t: {"points": len(acc.Scalars(t)), "last": acc.Scalars(t)[-1].value} for t in tags}
series = {t: [(e.step, round(e.wall_time, 3), e.value) for e in acc.Scalars(t)] for t in sys.argv[2:] if t in tags}
print(json.dumps({"tags": summary, "series": series}, indent=1))
