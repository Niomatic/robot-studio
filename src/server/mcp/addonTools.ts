import { z } from 'zod';
import { OWN_SOURCE, providesText } from '@core/addons';
import type { AddonService } from '../addons/AddonService';
import type { ApprovalBroker } from '../Approvals';
import type { ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

const kilobytes = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`);
const from = (source: string) => (source === OWN_SOURCE ? "Robot Studio's own folder of add-ons — an official add-on, part of this app's code; nothing is downloaded" : new URL(source).host);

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
        'The add-ons of this computer. Robot Studio keeps what every robot needs in the app; what is one maker\'s alone, or heavy and not for everybody — a slicer for the printers PrusaSlicer does not know (OrcaSlicer), a printer that is reached its maker\'s own way (Bambu Lab), later a machine controller or a file format — is an add-on: added when the person needs it, never by default. The official add-ons are part of Robot Studio\'s own code — all of them in its folder of add-ons (source "own"), none of them part of the running studio until it is added; an added one is used in place, as it came with this copy of the app. A person may also add the address of another source. The answer lists the added ones (what each brings, whether its code is running) and the ones that are offered and not added. When the person\'s machine needs something no tool here does — get_slicer has no profiles for their printer, find_printers finds no Bambu Lab printer, set_machine refuses a link kind or a bed plate — look here first, and ask for the add-on with install_addon.',
      input: { refresh: z.boolean().optional().describe('Read every source again before answering (may reach the network)') },
    },
    async (a) => {
      await addons.start();
      const state = a.refresh ? await addons.refresh() : addons.state;
      return {
        installed: state.installed.map(({ provides, bytes, ...addon }) => ({ ...addon, size: kilobytes(bytes), brings: providesText(provides), ...(provides.printerLinks ? { printerLinks: provides.printerLinks.map((spec) => ({ kind: spec.kind, is: spec.label, fields: (spec.fields ?? []).map((f) => f.key) })) } : {}) })),
        offered: state.offers.map(({ provides, bytes, ...offer }) => ({ ...offer, size: kilobytes(bytes), brings: providesText(provides) })),
        sources: state.sources,
        ...(state.offers.length || state.installed.length ? {} : { note: 'No add-on is added and none is offered. The person adds a source of add-ons in the window: Settings → Add-ons.' }),
      };
    },
  );

  tool(
    'install_addon',
    {
      description:
        'Adds an add-on that is offered (list_addons → offered) to the running studio, or brings one of another source up to the version that source has now. An add-on is code that runs on the person\'s computer with Robot Studio\'s own rights, so the person at the window is asked first, every time, told what it is and where it comes from. One of Robot Studio\'s own (source "own") is used in place from the app\'s folder of add-ons — nothing is downloaded; one of an address is fetched. Every file is held to the size and SHA-256 its manifest gives before it is used; it is then loaded, and what it brings is there at once (a slicer for get_slicer and install_slicer, a new kind of printer link for set_machine, more for find_printers). A program an add-on runs — a slicer — is still a download of its own, asked for with install_slicer. Add one only when the person\'s own machine needs it. You cannot give an address: only an add-on of a source that is there.',
      write: true,
      input: { source: z.string().describe('The source that offers it, as list_addons gives it: "own" or an address'), id: z.string().describe('The id of the add-on') },
    },
    async (a) => {
      const offer = await addons.offering(a.source, a.id);
      if (offer.state === 'installed') return { installed: true, note: `${offer.name} ${offer.version} is added already.` };
      const work = approvals
        .require('addon', `Add the add-on ${offer.name}`, `An agent wants to add the add-on "${offer.name}" ${offer.version} (${offer.id}, ${kilobytes(offer.bytes)}) from ${from(a.source)}. An add-on is a program: it runs on this computer as part of Robot Studio. ${offer.description}`)
        .then(() => addons.install(a.source, a.id))
        .then(({ provides, bytes: _bytes, ...addon }) => ({ installed: true, ...addon, brings: providesText(provides) }));
      return settleWithin(work, 'Adding the add-on', 'list_addons');
    },
  );

  tool(
    'remove_addon',
    {
      description: 'Takes an added add-on out of the running studio: what it brought is gone at once. One of Robot Studio\'s own stays in the app\'s folder of add-ons, to be added again; one fetched from an address is deleted. A printer keeps the link, the profiles and the bed plate it had, which cannot be used until the add-on is added again. Only when the person asks for it.',
      write: true,
      input: { id: z.string().describe('The id of an added add-on') },
    },
    async (a) => {
      const gone = addons.state.installed.find((addon) => addon.id === a.id);
      addons.remove(a.id);
      return { removed: a.id, ...(gone ? { name: gone.name } : {}) };
    },
  );
}
