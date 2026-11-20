"""L0: a run's curves as one picture, read from its TensorBoard event file (as a program following a run would).

    uv run python <this file> <run folder> <out.png>
"""

import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from tensorboard.backend.event_processing.event_accumulator import EventAccumulator

run, out = sys.argv[1], sys.argv[2]
acc = EventAccumulator(run, size_guidance={"scalars": 0})
acc.Reload()
panels = [
    ("Train/mean_reward", "Mean reward"),
    ("Metrics/base_velocity/error_vel_xy", "Speed error (m/s)"),
    ("Metrics/base_velocity/error_vel_yaw", "Turn-rate error (rad/s)"),
    ("Train/mean_episode_length", "Episode length (steps of 20 ms)"),
]
fig, axes = plt.subplots(1, len(panels), figsize=(14, 3.2))
t0 = acc.Scalars(panels[0][0])[0].wall_time
for ax, (tag, title) in zip(axes, panels):
    pts = acc.Scalars(tag)
    ax.plot([(p.wall_time - t0) / 60 for p in pts], [p.value for p in pts], lw=1.2, color="#2563eb")
    ax.set_title(title, fontsize=10)
    ax.set_xlabel("minutes")
    ax.grid(alpha=0.3)
fig.suptitle("Hexapod H1 · walk at a commanded speed · Isaac Lab 3.0.0 on Newton (MuJoCo Warp), 4096 robots, RTX 4090", fontsize=10)
fig.tight_layout()
fig.savefig(out, dpi=110)
last = {t: acc.Scalars(t)[-1].value for t, _ in panels}
print({"iterations": len(acc.Scalars(panels[0][0])), "minutes": round((acc.Scalars(panels[0][0])[-1].wall_time - t0) / 60, 1), **last})
