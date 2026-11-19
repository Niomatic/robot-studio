import { z } from 'zod';
import { annotationForAgent, annotationPlaceName } from '@core/annotations';
import { annotationContext } from '@core/annotationContext';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';

/**
 * The person's notes for the agent (brief 204). While any are queued every answer carries them (mcp.ts); these two tools read
 * the whole list and say where the agent stands with each, which takes them out of the queue.
 */
export function registerAnnotationTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  tool(
    'list_annotations',
    {
      description:
        'The notes the person wrote for you in the window (the purple Annotate button), each on what it is about: a part, a sub-assembly, a connection, tracks of a board, a line of code, a page, or a place as a whole. ' +
        'Each has its id (AN1 …), its text — an instruction from the person —, where it was written ("about"), the target with the ids your other tools take, and its status: queued (waiting for you), received, working, done. ' +
        'status "queued" (the default) lists what is waiting; "taken" what you already took; "all" every note. Every answer of every tool carries the queued notes too ("user_annotations"); this lists them all at once.',
      input: { status: z.enum(['queued', 'taken', 'all']).optional() },
    },
    (a) => {
      const notes = ctx.store.project.annotations ?? [];
      const which = a.status ?? 'queued';
      const shown = notes.filter((note) => (which === 'all' ? true : which === 'queued' ? note.status === 'queued' : note.status !== 'queued'));
      return {
        notes: shown.map((note) => annotationForAgent(note, annotationContext(ctx.store.project, note, ctx.store.lookup))),
        queued: notes.filter((note) => note.status === 'queued').length,
        taken: notes.filter((note) => note.status !== 'queued').length,
        places: [...new Set(shown.map((note) => annotationPlaceName(note.place)))],
      };
    },
  );

  tool(
    'acknowledge_annotations',
    {
      description:
        'Say where you stand with notes of the person, by their ids: "received" as soon as you have read them and take them on, "working" while you are at them, "done" when they are carried out — with a short reply the person reads beside the note (what you did, or why you could not). ' +
        'A note acknowledged leaves the queue: answers no longer carry it, and the window shows it as taken. Acknowledge every note you were given; a note you will not do is still acknowledged, done, with the reason as its reply.',
      write: true,
      input: {
        ids: z.array(z.string()).min(1).max(100).describe('The ids of the notes: AN1, AN2 …'),
        status: z.enum(['received', 'working', 'done']),
        reply: z.string().max(1000).optional().describe('A sentence for the person: what you did, or why not'),
      },
    },
    (a) => run({ type: 'annotation.take', ids: a.ids, status: a.status, ...(a.reply ? { reply: a.reply } : {}) }),
  );
}
