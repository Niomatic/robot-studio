import { Eraser, Plug, PlugZap, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { choosePort } from '@core/programFlow';
import type { SerialMonitorState } from '@core/protocol';
import { client } from '@/state/api';
import { request, useApp } from '@/state/store';
import type { Controller } from '../ide/controllers';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

const BAUDS = [9600, 19200, 38400, 57600, 74880, 115200, 230400, 460800, 921600];
const ENDINGS = [['lf', 'LF'], ['crlf', 'CR LF'], ['cr', 'CR'], ['none', 'No line ending']] as const;

/** The baud rate the controller's code opens its serial port at (`Serial.begin(115200)`), if it says. */
function baudInCode(firmware: { partId: string; content: string }[], partId: string): number | null {
  for (const f of firmware) {
    if (f.partId !== partId) continue;
    const m = /\bSerial\.begin\s*\(\s*(\d{3,7})/.exec(f.content);
    if (m) return Number(m[1]);
  }
  return null;
}

/**
 * Serial (Alt+4, JetBrains' Run window for a board): what the controller prints over USB, and a
 * line to send it. The port is the one the person picks — or the one the toolchain recognised
 * as this board; it is never guessed. An upload takes the port from the monitor by itself.
 */
export function SerialWindow({ controller }: { controller: Controller | null }) {
  const state = useApp((s) => s.serial);
  const text = useApp((s) => s.serialText);
  const ports = useApp((s) => s.firmware?.toolchain.ports ?? []);
  const firmware = useApp((s) => s.project!.firmware);
  const out = useRef<HTMLPreElement>(null);
  const [line, setLine] = useState('');
  const [ending, setEnding] = useState<(typeof ENDINGS)[number][0]>('lf');
  const known = useMemo(() => (controller ? choosePort(ports, controller.part.build?.fqbn ?? controller.def.programmable?.fqbn ?? '', controller.part.build?.port, controller.part.id).port : undefined), [controller, ports]);
  const [port, setPort] = useState<string>(known ?? '');
  const [baud, setBaud] = useState<number>(() => (controller && baudInCode(firmware, controller.part.id)) || 115200);
  const open = !!state?.open;

  useEffect(() => {
    void client.call<SerialMonitorState & { text: string }>('serial.state').then(({ text: received, ...s }) => useApp.setState({ serial: s, serialText: received }), () => undefined);
  }, []);
  useEffect(() => { if (!port && known) setPort(known); }, [known, port]);
  useEffect(() => { out.current?.scrollTo({ top: out.current.scrollHeight }); }, [text]);

  const connect = () => controller && port && void request('serial.open', { partId: controller.part.id, port, baud });
  const send = () => {
    if (!line) return;
    void request('serial.send', { text: line, ending });
    useApp.setState((s) => ({ serialText: `${s.serialText}→ ${line}\n` }));
    setLine('');
  };

  return (
    <ToolWindowFrame
      id="serial"
      head={
        <div className="ide-serial-head">
          <select className="input" value={port} disabled={open} onChange={(e) => setPort(e.target.value)} title="The port the board is on — Robot Studio never guesses one">
            <option value="">Choose a port</option>
            {ports.map((p) => (
              <option key={p.address} value={p.address}>
                {p.address}
                {p.board ? ` — ${p.board}` : p.label !== p.address ? ` — ${p.label}` : ''}
              </option>
            ))}
          </select>
          <select className="input" value={baud} disabled={open} onChange={(e) => setBaud(Number(e.target.value))}>
            {BAUDS.map((b) => (
              <option key={b} value={b}>
                {b} baud
              </option>
            ))}
          </select>
          <select className="input" value={ending} onChange={(e) => setEnding(e.target.value as typeof ending)} title="What is sent after each line">
            {ENDINGS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          {open ? (
            <button className="btn sm" onClick={() => void request('serial.close')}>
              <PlugZap size={13} /> Disconnect
            </button>
          ) : (
            <button className="btn sm primary" disabled={!controller || !port} title={port ? `Open ${port} at ${baud} baud` : 'Choose the port the board is on first'} onClick={connect}>
              <Plug size={13} /> Connect
            </button>
          )}
          <button className="icon-btn sm" title="Clear" onClick={() => { void request('serial.clear'); useApp.setState({ serialText: '' }); }}>
            <Eraser size={13} />
          </button>
        </div>
      }
    >
      <div className="ide-serial">
        <pre ref={out} className="ide-serial-out">
          {text || (open ? 'Waiting for the board to print something…' : state?.error ? `Stopped: ${state.error}` : ports.length ? 'Connect to see what the board prints.' : 'No serial port is connected. Plug the board in with a data cable.')}
        </pre>
        <div className="ide-serial-send">
          <input
            className="input mono"
            value={line}
            disabled={!open}
            spellCheck={false}
            placeholder={open ? `Send a line to ${state?.partId ?? 'the board'} — Enter` : 'Connect first'}
            onChange={(e) => setLine(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') send();
            }}
          />
          <button className="btn sm" disabled={!open || !line} onClick={send}>
            <Send size={13} /> Send
          </button>
        </div>
      </div>
    </ToolWindowFrame>
  );
}
