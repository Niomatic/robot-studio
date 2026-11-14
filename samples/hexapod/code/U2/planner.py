"""Path choice for the hexapod: where to walk, given how free the floor is in each direction.

Kept apart from the camera and the serial link so it can be tested on a desk.
"""
import numpy as np

FIELD_OF_VIEW_DEG = 66.0   # horizontal, Camera Module 3
MAX_TURN_DEG_S = 40.0
STOP_BELOW = 0.25          # with less free floor than this straight ahead: turn on the spot


def steer(free: np.ndarray) -> tuple[float, float]:
    """Returns (forward 0..1, turn in deg/s, counter-clockwise positive).

    `free` holds, per image column from left to right, the free floor depth 0..1.
    The robot heads for the middle of the widest run of columns that is at least
    half as free as the best one, and slows down as the floor ahead closes in.
    """
    if free.size == 0:
        return 0.0, 0.0
    smooth = np.convolve(free, np.ones(15) / 15, mode="same")
    open_columns = smooth >= max(0.5 * smooth.max(), 1e-6)
    best_start, best_length, start = 0, 0, None
    for i, is_open in enumerate(np.append(open_columns, False)):
        if is_open and start is None:
            start = i
        elif not is_open and start is not None:
            if i - start > best_length:
                best_start, best_length = start, i - start
            start = None
    target = best_start + best_length / 2
    offset = target / max(free.size - 1, 1) - 0.5            # -0.5 left edge .. +0.5 right edge
    ahead = float(smooth[free.size // 3 : 2 * free.size // 3].mean())
    turn = float(np.clip(-offset * FIELD_OF_VIEW_DEG * 1.5, -MAX_TURN_DEG_S, MAX_TURN_DEG_S))
    if ahead < STOP_BELOW:
        return 0.0, turn if abs(turn) > 5 else MAX_TURN_DEG_S
    return min(1.0, ahead), turn
