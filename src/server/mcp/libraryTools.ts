import { z } from 'zod';
import type { ApprovalBroker } from '../Approvals';
import type { LibraryService } from '../library/LibraryService';
import type { ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

/**
 * MCP tools for library packages (brief 148): what is installed, what the sources offer, and
 * adding one — which waits for the person's yes. An agent never gives an address: a source is
 * added by the person, in the window.
 */
export function registerLibraryTools(tool: ToolRegistrar, libraries: LibraryService, approvals: ApprovalBroker): void {
  tool(
    'list_libraries',
    {
      description:
        'The standard libraries as packages: the ones that ship with Robot Studio (board components; rolling bearings), the ones the person added, and what each library source — an address the person added in the window — offers: new packages, and newer versions of installed ones. A package holds standard parts as data: families the app makes parts from (bearings by designation, resistors by value) or parts listed one by one. Pass refresh: true to read the sources again.',
      input: { refresh: z.boolean().optional().describe('Read every source again before answering (reaches the network)') },
    },
    async (a) => {
      if (a.refresh) await libraries.refreshAll();
      const state = libraries.state;
      return { ...state, ...(state.sources.length ? {} : { note: 'No library source has been added. The person adds one in the window: project menu → Libraries → the address of an index.json.' }) };
    },
  );

  tool(
    'install_library',
    {
      description:
        'Add a library package that one of the library sources offers (see list_libraries), or bring an installed one up to the version the source has now. The package is downloaded from that source, checked — its form, and every part it makes — and only then put in effect; the person at the window is asked first. You cannot give an address: only a package of a source the person added.',
      write: true,
      input: { source: z.string().describe('The url of the source, as list_libraries gives it'), id: z.string().describe('The id of the package') },
    },
    async (a) => {
      const offer = await libraries.offer(a.source, a.id);
      const work = approvals
        .require('library', `Add the library ${offer.name}`, `An agent wants to download the library "${offer.name}" ${offer.version} (${offer.id}) from ${new URL(a.source).host} and add it to Robot Studio. A library is data — standard parts — and is checked before it is used; it adds parts to the catalogue of every project.`)
        .then(() => libraries.install(a.source, a.id));
      return settleWithin(work, 'Adding the library', 'list_libraries');
    },
  );
}
