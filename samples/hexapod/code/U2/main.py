"""Hexapod H1 — vision computer.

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
                link.write(f"V {forward * SPEED_MM_S:.0f} 0 {turn:.0f}\n".encode())
                time.sleep(0.1)
        finally:
            link.write(b"S\n")
            camera.stop()


if __name__ == "__main__":
    main()
