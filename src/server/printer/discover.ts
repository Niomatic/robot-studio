import { createSocket, type Socket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { bambuFound, foundPrinters, mdnsQuery, type FoundPrinter } from '@core/discovery';
import { isLocalHost } from '@core/printerLink';

const MDNS_GROUP = '224.0.0.251';
const MDNS_PORT = 5353;
/**
 * Where Bambu Lab printers announce themselves: an SSDP notice about every five seconds, in turn to these two
 * ports — to this group, or broadcast to everybody (a socket bound to the port hears both).
 */
const SSDP_GROUP = '239.255.255.250';
const BAMBU_PORTS = [2021, 1990];

const shut = (socket: Socket) => {
  try {
    socket.close();
  } catch {
    /* closed already */
  }
};

/**
 * Looks for the printers of the local network by themselves, for a few seconds, on every network this computer
 * is on: asks by multicast DNS who offers a printer's web interface (PrusaLink, OctoPrint and Moonraker announce
 * themselves so), and listens for the notices Bambu Lab printers send of themselves — long enough for a notice
 * to come by on either port. Nothing but the one question leaves the computer, and it goes no further than the
 * local network. Never rejects: a network that cannot be asked gives no printers.
 */
export function discoverPrinters(waitMs = 8000): Promise<FoundPrinter[]> {
  return new Promise((resolve) => {
    const answers: Uint8Array[] = [];
    const notices = new Map<string, FoundPrinter>();
    const own = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address));
    const sockets: Socket[] = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sockets.forEach(shut);
      // An answer that names an address outside the local network is not a printer of this network.
      const found = [...foundPrinters(answers), ...notices.values()].filter((p) => isLocalHost(p.kind === 'bambu' ? p.address : new URL(p.address).hostname));
      resolve(found.sort((a, b) => a.name.localeCompare(b.name)));
    };

    const asking = createSocket({ type: 'udp4', reuseAddr: true });
    sockets.push(asking);
    asking.on('message', (msg) => answers.push(new Uint8Array(msg)));
    asking.on('error', () => undefined);
    asking.bind(0, () => {
      for (const address of own) {
        try {
          asking.setMulticastInterface(address);
          asking.send(mdnsQuery(), MDNS_PORT, MDNS_GROUP);
        } catch {
          /* a network that cannot be asked is left out */
        }
      }
    });

    for (const port of BAMBU_PORTS) {
      const listening = createSocket({ type: 'udp4', reuseAddr: true });
      sockets.push(listening);
      listening.on('message', (msg) => {
        const printer = bambuFound(msg.toString('utf8'));
        if (printer) notices.set(printer.serial ?? printer.address, printer);
      });
      // A port somebody else holds (the maker's own program) is left to them: the other port may still hear.
      listening.on('error', () => undefined);
      listening.bind(port, () => {
        for (const address of own) {
          try {
            listening.addMembership(SSDP_GROUP, address);
          } catch {
            /* not a network that carries multicast */
          }
        }
      });
    }
    setTimeout(finish, waitMs).unref?.();
  });
}
