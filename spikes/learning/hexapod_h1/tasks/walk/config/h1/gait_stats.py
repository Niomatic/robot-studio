"""L0: what the learned gait does, measured from the simulation while a policy plays (``H1_STATS=<file.json>``).

Called every environment step as an interval event: each foot's contact from the contact sensor (net force over 0.5 N),
touch-downs counted, the body's speed and height. Written to the file every 25 steps; read after the run.
"""

import json

import torch


def _t(x):
    return x.torch if hasattr(x, "torch") else x


def gait_stats(env, env_ids, path: str, feet: str = "_tibia"):
    sensor, robot = env.scene.sensors["contact_forces"], env.scene["robot"]
    ids = [i for i, name in enumerate(sensor.body_names) if name.endswith(feet) or (feet in name)]
    force = _t(sensor.data.net_forces_w)[:, ids, :].norm(dim=-1)
    contact = force > 0.5
    s = env.__dict__.setdefault("_l0_gait", {"steps": 0, "contact": torch.zeros_like(force), "touchdowns": torch.zeros_like(force), "prev": contact.clone(), "vx": 0.0, "z": []})
    s["steps"] += 1
    s["contact"] += contact.float()
    s["touchdowns"] += (contact & ~s["prev"]).float()
    s["prev"] = contact.clone()
    s["vx"] += float(_t(robot.data.root_lin_vel_b)[:, 0].mean())
    s["z"].append(float(_t(robot.data.root_pos_w)[:, 2].mean()))
    if s["steps"] % 25 == 0:
        seconds = s["steps"] * env.step_dt
        with open(path, "w", encoding="utf-8") as f:
            json.dump({
                "steps": s["steps"], "seconds": round(seconds, 2), "feet": [sensor.body_names[i] for i in ids],
                "contact_share": [round(v, 3) for v in (s["contact"] / s["steps"]).mean(0).tolist()],
                "touchdowns_per_s": [round(v, 2) for v in (s["touchdowns"] / seconds).mean(0).tolist()],
                "mean_feet_down": round(float(contact.float().sum(1).mean()), 2),
                "forward_speed_m_s": round(s["vx"] / s["steps"], 4),
                "base_height_m": [round(min(s["z"]), 4), round(max(s["z"]), 4)],
            }, f, indent=1)
