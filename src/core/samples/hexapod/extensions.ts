import { extensionPath } from '../../extensions';
import type { Run } from './assembler';
import { GAIT } from './dims';

/**
 * What was made for this robot beside its design (brief 133): a remote control that runs on the
 * person's computer and gives the gait controller the lines its firmware reads. It is the sample's
 * one extension — an app with its buttons in Build → Apps & tools — and what the feature is tried on.
 */

export const REMOTE = 'remote';

/** Body speeds the remote asks for: well inside the stride the firmware allows (MAX_STRIDE_MM over half a gait period). */
const SPEED = Math.round((GAIT.maxStride / (GAIT.period / 2)) * 0.4);
const TURN = 20;

const remote = `"""Remote control for Hexapod H1.

Drives the robot from this computer over the robot's own Wi-Fi network: join the
network "Hexapod-H1" (the gait controller opens it), then hold a key or a button.
It sends the gait controller the lines its firmware reads (main.ino, handle()):

    V <vx> <vy> <wz>    a body speed: mm/s forward, mm/s to the left, degrees/s counter-clockwise
    S                   stop and stand

A speed is sent ten times a second while a key is held; the firmware stops by
itself one second after the last line it heard.

    python remote.py            the window
    python remote.py --check    print what each key sends, and leave

Python's standard library only. Never tried on a real robot: none has been built yet.
"""
import socket
import sys

HOST, PORT = "192.168.4.1", 4210  # the gait controller's own access point; UDP_PORT in main.ino
SPEED, TURN = ${SPEED}, ${TURN}  # mm/s and degrees/s

KEYS = {
    "w": ("Forward", (SPEED, 0, 0)),
    "s": ("Back", (-SPEED, 0, 0)),
    "a": ("Step left", (0, SPEED, 0)),
    "d": ("Step right", (0, -SPEED, 0)),
    "q": ("Turn left", (0, 0, TURN)),
    "e": ("Turn right", (0, 0, -TURN)),
}
STOP = "S"


def line(held):
    """The line for the keys that are held: their speeds added up, or the stop."""
    if not held:
        return STOP
    return "V %d %d %d" % tuple(sum(KEYS[key][1][axis] for key in held) for axis in range(3))


def check():
    print("Hexapod H1 remote - lines go to %s, UDP port %d" % (HOST, PORT))
    for key, (name, _) in KEYS.items():
        print("  %-6s %-11s %s" % (key.upper(), name, line({key})))
    print("  %-6s %-11s %s" % ("Space", "Stop", STOP))
    print("  %-6s %-11s %s" % ("W + Q", "Both", line({"w", "q"})))


class Remote:
    """What is held, and the link the lines go out on."""

    def __init__(self, link, say=lambda text: None):
        self.link, self.say, self.held, self.moving = link, say, set(), False

    def send(self, text):
        try:
            self.link.sendto((text + "\\n").encode("ascii"), (HOST, PORT))
            self.say("Sending  %s" % text)
        except OSError as error:
            self.say("Not sent (%s) - is this computer on the robot's network?" % error)

    def press(self, key):
        if key in KEYS:
            self.held.add(key)

    def release(self, key):
        self.held.discard(key)

    def stop(self):
        self.held.clear()
        self.moving = False
        self.send(STOP)

    def tick(self):
        """Ten times a second: the speed while a key is held, one stop when the last is let go."""
        if self.held:
            self.moving = True
            self.send(line(self.held))
        elif self.moving:
            self.moving = False
            self.send(STOP)


def window():
    import tkinter as tk

    root = tk.Tk()
    root.title("Hexapod H1 - remote")
    root.resizable(False, False)
    status = tk.StringVar(value="Join the Wi-Fi network Hexapod-H1, then hold a key.")
    remote = Remote(socket.socket(socket.AF_INET, socket.SOCK_DGRAM), status.set)

    pad = tk.Frame(root, padx=16, pady=14)
    pad.pack()
    for key, row, column in (("q", 0, 0), ("w", 0, 1), ("e", 0, 2), ("a", 1, 0), ("d", 1, 2), ("s", 2, 1)):
        button = tk.Button(pad, text="%s\\n%s" % (key.upper(), KEYS[key][0]), width=11, height=3)
        button.grid(row=row, column=column, padx=3, pady=3)
        button.bind("<ButtonPress-1>", lambda _event, key=key: remote.press(key))
        button.bind("<ButtonRelease-1>", lambda _event, key=key: remote.release(key))
    tk.Button(pad, text="Space\\nStop", width=11, height=3, command=remote.stop).grid(row=1, column=1, padx=3, pady=3)
    tk.Label(root, textvariable=status, anchor="w", padx=16).pack(fill="x")
    tk.Label(root, text="To %s, UDP port %d" % (HOST, PORT), anchor="w", padx=16, pady=8, fg="#666666").pack(fill="x")

    root.bind("<KeyPress>", lambda event: remote.stop() if event.keysym == "space" else remote.press(event.keysym.lower()))
    root.bind("<KeyRelease>", lambda event: remote.release(event.keysym.lower()))
    root.bind("<FocusOut>", lambda _event: remote.held.clear())  # a key let go in another window is never heard

    def tick():
        remote.tick()
        root.after(100, tick)

    def close():
        remote.stop()
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", close)
    tick()
    root.mainloop()


if __name__ == "__main__":
    check() if "--check" in sys.argv[1:] else window()
`;

/** The files the sample's extensions bring, by their path in the project package: written beside the project, not into it. */
export const hexapodFiles = (): Record<string, string> => ({ [extensionPath(REMOTE, 'remote.py')]: remote });

/** Adds the remote control: for the gait controller, with a button that opens it and one that only shows what it would send. */
export function buildExtensions(run: Run, controller: string): void {
  run({
    type: 'extension.set',
    id: REMOTE,
    title: 'Remote control',
    description: `Drives the robot from this computer over its own Wi-Fi network (Hexapod-H1): W A S D walk and step, Q E turn, Space stops. It sends the gait controller the lines its firmware reads, on UDP port 4210. Needs Python with tkinter; never tried on a real robot.`,
    icon: 'gamepad',
    color: '#f26b21',
    partId: controller,
    files: ['remote.py'],
    actions: [
      { id: 'open', label: 'Open the remote', detail: 'A small window with the keys; hold one to walk', kind: 'run', file: 'remote.py' },
      { id: 'check', label: 'Show what it sends', detail: 'Prints the line each key sends — opens no window, sends nothing', kind: 'run', file: 'remote.py', args: ['--check'] },
    ],
  });
}
