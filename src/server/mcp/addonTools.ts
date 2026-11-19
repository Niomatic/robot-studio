import { z } from 'zod';
import { OWN_SOURCE, providesText } from '@core/addons';
import type { AddonService } from '../addons/AddonService';
import type { ApprovalBroker } from '../Approvals';
import type { ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

const kilobytes = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`);
const from = (source: string) => (source === OWN_SOURCE ? 'the add-ons that came beside Robot Studio' : new URL(source).host);

/**
 * MCP tools for add-ons (brief 200): what is installed on this computer, what is offered, and installing one —
 * which waits for the person's yes, because an add-on is code that then runs on their computer. An agent never
 * gives an address: a source is added by the person, in the window.
 */
export function registerAddonTools(tool: ToolRegistrar, addons: AddonService, approvals: ApprovalBroker): void {
  tool(
    'list_addons',
    {
      description:
        'The add-ons of this computer. Robot Studio keeps what every robot needs in the app; what is one maker\'s alone, or heavy and not for everybody — a printer that is reached its maker\'s own way, later a machine controller or a file format — is an add-on: installed when the person needs it, never by default. The answer lists the installed ones (what each brings, whether its code is running) and the ones that are offered and not installed, by the folder of add-ons that came beside the app ("own") and by the addresses the person added. When the person\'s machine needs something no tool here does — find_printers finds no Bambu Lab printer, set_machine refuses a link kind — look here first, and ask for the add-on with install_addon.',
      input: { refresh: z.boolean().optional().describe('Read every source again before answering (may reach the network)') },
    },
    async (a) => {
      await addons.start();
      const state = a.refresh ? await addons.refresh() : addons.state;
      return {
        installed: state.installed.map(({ provides, bytes, ...addon }) => ({ ...addon, size: kilobytes(bytes), brings: providesText(provides), ...(provides.printerLinks ? { printerLinks: provides.printerLinks.map((spec) => ({ kind: spec.kind, is: spec.label, fields: (spec.fields ?? []).map((f) => f.key) })) } : {}) })),
        offered: state.offers.map(({ provides, bytes, ...offer }) => ({ ...offer, size: kilobytes(bytes), brings: (provides.printerLinks ?? []).map((link) => `Printer link: ${link.label}`) })),
        sources: state.sources,
        ...(state.offers.length || state.installed.length ? {} : { note: 'No add-on is installed and none is offered. The person adds a source of add-ons in the window: Settings → Add-ons.' }),
      };
    },
  );

  tool(
    'install_addon',
    {
      description:
        'Installs an add-on that is offered (list_addons → offered), or brings an installed one up to the version its source has now. An add-on is code that runs on the person\'s computer with Robot Studio\'s own rights, so the person at the window is asked first, told what it is and where it comes from. Every file is held to the size and SHA-256 its manifest gives before it is written; it is then loaded, and what it brings is there at once (a new kind of printer link for set_machine, more for find_printers). Install one only when the person\'s own machine needs it. You cannot give an address: only an add-on of a source that is there.',
      write: true,
      input: { source: z.string().describe('The source that offers it, as list_addons gives it: "own" or an address'), id: z.string().describe('The id of the add-on') },
    },
    async (a) => {
      const offer = await addons.offering(a.source, a.id);
      if (offer.state === 'installed') return { installed: true, note: `${offer.name} ${offer.version} is installed already.` };
      const work = approvals
        .require('addon', `Install the add-on ${offer.name}`, `An agent wants to install the add-on "${offer.name}" ${offer.version} (${offer.id}, ${kilobytes(offer.bytes)}) from ${from(a.source)}. An add-on is a program: it runs on this computer as part of Robot Studio. ${offer.description}`)
        .then(() => addons.install(a.source, a.id))
        .then(({ provides, bytes: _bytes, ...addon }) => ({ installed: true, ...addon, brings: providesText(provides) }));
      return settleWithin(work, 'Installing the add-on', 'list_addons');
    },
  );

  tool(
    'remove_addon',
    {
      description: 'Takes an installed add-on off this computer: what it brought is gone at once and its files are deleted. A printer keeps the link it had, which cannot be used until the add-on is installed again. Only when the person asks for it.',
      write: true,
      input: { id: z.string().describe('The id of an installed add-on') },
    },
    async (a) => {
      const gone = addons.state.installed.find((addon) => addon.id === a.id);
      addons.remove(a.id);
      return { removed: a.id, ...(gone ? { name: gone.name } : {}) };
    },
  );
}
