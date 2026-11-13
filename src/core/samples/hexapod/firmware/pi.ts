/**
 * Program of the vision computer (Raspberry Pi Zero 2 W, Python). A starting point, not a
 * finished navigator: it looks for open floor in the camera image and steers the gait
 * controller toward it. It has not been run on the robot.
 */

const main = `"""Hexapod H1 — vision computer.

Looks at the floor ahead through the camera, steers toward the widest stretch that is
free of edges (obstacles show up as edges in the lower half of the image) and tells the
gait controller where to walk, as text lines over the serial link:

    V <vx mm/s> <vy mm/s> <wz deg/s>

Needs: python3-picamera2, python3-opencv, python3-serial; the serial port enabled and
the login console on it disabled (raspi-config). Pin numbers are in pins.py (generated
from the schematic): PIN_PI_TO_ESP is the Pi's TXD, PIN_ESP_TO_PI its RXD.
"""
import time

import cv2
import numpy as np
import serial
from picamera2 import Picamera2

import pins  # noqa: F401  (documents which header pins the link uses)
from planner import steer

LINK = "/dev/serial0"
SPEED_MM_S = 60
FRAME_SIZE = (320, 240)


def free_floor(frame: np.ndarray) -> np.ndarray:
    """Per image column, how far up from the bottom the floor is free of edges (0..1)."""
    grey = cv2.cvtColor(frame, cv2.COLOR_RGB2GRAY)
    edges = cv2.Canny(cv2.GaussianBlur(grey, (5, 5), 0), 50, 150)
    lower = edges[edges.shape[0] // 2 :, :]
    blocked = lower[::-1, :] > 0                    # row 0 is now the bottom of the image
    first = np.where(blocked.any(axis=0), blocked.argmax(axis=0), lower.shape[0])
    return first / lower.shape[0]


def main() -> None:
    camera = Picamera2()
    camera.configure(camera.create_preview_configuration(main={"size": FRAME_SIZE, "format": "RGB888"}))
    camera.start()
    with serial.Serial(LINK, 115200, timeout=0) as link:
        try:
            while True:
                forward, turn = steer(free_floor(camera.capture_array()))
                link.write(f"V {forward * SPEED_MM_S:.0f} 0 {turn:.0f}\\n".encode())
                time.sleep(0.1)
        finally:
            link.write(b"S\\n")
            camera.stop()


if __name__ == "__main__":
    main()
`;

const planner = `"""Path choice for the hexapod: where to walk, given how free the floor is in each direction.

Kept apart from the camera and the serial link so it can be tested on a desk.
"""
import numpy as np

FIELD_OF_VIEW_DEG = 66.0   # horizontal, Camera Module 3
MAX_TURN_DEG_S = 40.0
STOP_BELOW = 0.25          # with less free floor than this straight ahead: turn on the spot


def steer(free: np.ndarray) -> tuple[float, float]:
    """Returns (forward 0..1, turn in deg/s, counter-clockwise positive).

    \`free\` holds, per image column from left to right, the free floor depth 0..1.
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
`;

export const piFirmware = (): Record<string, string> => ({ 'main.py': main, 'planner.py': planner });
