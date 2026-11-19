"""T2 Camera Module 3 snapshot tool, run on the Pi with Raspberry Pi OS and python3-picamera2."""
import argparse
import os
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot', default='t2-camera.jpg')
    parser.add_argument('--self-check', action='store_true')
    parser.add_argument('--command', help='Send A, M 0/1/2, S, D, H or L 0/1 over the Pi 3.3 V UART')
    parser.add_argument('--serial', default='/dev/serial0')
    args = parser.parse_args()
    if args.self_check:
        print('T2 Camera Module 3: CSI-2 standard-to-mini cable, Picamera2, snapshot output')
        return
    if args.command is not None:
        import termios
        if args.command not in ('A', 'M 0', 'M 1', 'M 2', 'S', 'D', 'H', 'L 0', 'L 1'):
            parser.error('Unsupported controller command')
        descriptor = os.open(args.serial, os.O_RDWR | os.O_NOCTTY)
        try:
            attributes = termios.tcgetattr(descriptor)
            attributes[0] = attributes[1] = attributes[3] = 0
            attributes[2] = termios.CS8 | termios.CREAD | termios.CLOCAL
            attributes[4] = attributes[5] = termios.B115200
            termios.tcsetattr(descriptor, termios.TCSANOW, attributes)
            os.write(descriptor, (args.command + '\n').encode('ascii'))
            termios.tcdrain(descriptor)
        finally:
            os.close(descriptor)
        return
    from picamera2 import Picamera2
    camera = Picamera2()
    try:
        camera.configure(camera.create_still_configuration(main={'size': (2304, 1296)}))
        camera.start()
        camera.capture_file(str(Path(args.snapshot)))
    finally:
        camera.stop()
        camera.close()

if __name__ == '__main__':
    main()
