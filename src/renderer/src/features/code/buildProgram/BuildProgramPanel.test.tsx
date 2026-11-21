import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { ESP32_DEVKITC_32UE as def } from '@core/catalog/pcbModules/esp32';
import type { FirmwareState } from '@core/protocol';
import type { PartInstance } from '@core/types';
import { ProgramPanel } from '../ProgramPanel';

let firmware: FirmwareState;
vi.mock('@/state/store', () => ({
  useApp: (select: (state: { firmware: FirmwareState }) => unknown) => select({ firmware }),
}));

const part: PartInstance = { id: 'U1', moduleId: def.id, name: 'Controller', position: [0, 0, 0], rotation: [0, 0, 0] };

it('shows only the relevant install action and keeps advanced firmware controls in closed disclosures', () => {
  firmware = { toolchain: { available: true, managed: false, installable: null, cores: [], ports: [] }, job: null, results: {} };
  const html = renderToStaticMarkup(<ProgramPanel part={part} def={def} variant="build" />);
  const visible = html.split('<details', 1)[0];
  expect(visible).toContain('Install board package');
  expect(visible).not.toContain('>Program</button>');
  expect(html).toContain('Programming checklist');
  expect(html).toContain('Board &amp; port');
  expect(html).not.toMatch(/<details[^>]*\bopen\b/);
});

it('offers direct programming before the first compile when the toolchain and matching board are ready', () => {
  firmware = {
    toolchain: {
      available: true, managed: false, installable: null,
      cores: [{ id: 'esp32:esp32', version: '3.0.0' }],
      ports: [{ address: 'COM3', label: 'USB serial', fqbn: def.programmable!.fqbn }],
    },
    job: null, results: {},
  };
  const visible = renderToStaticMarkup(<ProgramPanel part={part} def={def} variant="build" />).split('<details', 1)[0];
  expect(visible).toContain('>Build</button>');
  expect(visible).toContain('Program</button>');
  expect(visible).toContain('Remove the controller completely from the carrier');
});
