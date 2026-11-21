"""Send one status light frame to a Robot Studio deployment on your LAN."""

import argparse
import getpass
from http.client import HTTPConnection
from ipaddress import IPv4Address, IPv4Network
import json
import os
from pathlib import Path
import time
from urllib.parse import urlsplit


FRAME_BYTES = 32 * 32 * 3
ENDPOINT_PATH = "/v1/status-light"
PRIVATE_NETWORKS = tuple(IPv4Network(net) for net in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def capture_frame():
    from picamera2 import Picamera2

    camera = Picamera2()
    try:
        # Picamera2's BGR888 format yields R, G, B bytes in a Python array.
        camera.configure(camera.create_still_configuration(main={"size": (320, 240), "format": "BGR888"}))
        camera.start()
        time.sleep(1)
        frame = camera.capture_array("main")
        top = (frame.shape[0] - 96) // 2
        left = (frame.shape[1] - 96) // 2
        return frame[top:top + 96:3, left:left + 96:3, :3].tobytes()
    finally:
        camera.close()


def classify(endpoint, token, frame):
    if len(frame) != FRAME_BYTES:
        raise ValueError("A frame must contain exactly 3072 bytes of 32 by 32 packed RGB.")
    connection = HTTPConnection(endpoint.hostname, endpoint.port, timeout=12)
    try:
        connection.request("POST", ENDPOINT_PATH, body=frame, headers={
            "Authorization": "Bearer " + token,
            "Content-Type": "application/octet-stream",
        })
        response = connection.getresponse()
        result = json.loads(response.read(4096))
        if response.status != 200:
            raise ValueError(result.get("error", f"HTTP {response.status}"))
        return result
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("endpoint", help="Inference endpoint shown in Robot Studio")
    parser.add_argument("--frame", type=Path, help="Send a packed 32 × 32 RGB8 file instead of capturing a Pi Camera frame")
    args = parser.parse_args()

    try:
        endpoint = urlsplit(args.endpoint)
        address = IPv4Address(endpoint.hostname)
        if (endpoint.scheme != "http" or endpoint.path != ENDPOINT_PATH or not endpoint.port
                or endpoint.username or endpoint.password or endpoint.query or endpoint.fragment
                or not any(address in network for network in PRIVATE_NETWORKS)):
            raise ValueError("Use the private IPv4 endpoint shown by Robot Studio.")
        token = os.environ.get("ROBOT_STUDIO_AI_TOKEN") or getpass.getpass("Robot Studio deployment token: ")
        if args.frame:
            with args.frame.open("rb") as source:
                frame = source.read(FRAME_BYTES + 1)
        else:
            frame = capture_frame()
        print(json.dumps(classify(endpoint, token, frame)))
    except (ValueError, OSError, ImportError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
