import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { foundPrinters, mdnsQuery, type FoundPrinter } from '@core/discovery';
import { isLocalHost } from '@core/printerLink';

const MDNS_GROUP = '224.0.0.251';
const MDNS_PORT = 5353;

/**
 * Asks the local network who offers a printer's web interface (multicast DNS: OctoPrint and Moonraker announce
 * themselves so), on every network this computer is on, and listens for the answers for a few seconds. Nothing
 * but the question leaves the computer, and it goes no further than the local network. Never rejects: a
 * network that cannot be asked gives no printers.
 */
export function discoverPrinters(waitMs = 2500): Promise<FoundPrinter[]> {
  return new Promise((resolve) => {
    const answers: Uint8Array[] = [];
    const socket = createSocket({ type: 'udp4', reuseAddr: true });
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        socket.close();
      } catch {
        /* closed already */
      }
      // An answer that names an address outside the local network is not a printer of this network.
      resolve(foundPrinters(answers).filter((p) => isLocalHost(new URL(p.address).hostname)));
    };
    socket.on('message', (msg) => answers.push(new Uint8Array(msg)));
    socket.on('error', finish);
    socket.bind(0, () => {
      const query = mdnsQuery();
      const own = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address));
      for (const address of own) {
        try {
          socket.setMulticastInterface(address);
          socket.send(query, MDNS_PORT, MDNS_GROUP);
        } catch {
          /* a network that cannot be asked is left out */
        }
      }
      setTimeout(finish, waitMs).unref?.();
    });
  });
}
