import { z } from 'zod';
import type { Command } from '@core/commands';
import { SETTINGS, SETTING_DEFAULTS, resolveSettings, settingSource, settingText } from '@core/settings';
import type { McpContext, ToolRegistrar } from '../mcp';

const value = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** The settings of the studio (brief 177): the person's own for every project, and what the open project sets for itself. */
export function registerSettingsTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  const state = () => {
    const person = ctx.settings?.values ?? {};
    const project = store.project.preferences;
    const inEffect = resolveSettings(person, project);
    return SETTINGS.map((def) => {
      const now = inEffect[def.key];
      return {
        key: def.key,
        page: def.section,
        label: def.label,
        detail: def.detail,
        kind: def.kind,
        ...(def.kind === 'choice' ? { choices: def.choices.map((choice) => choice.value) } : {}),
        ...(def.kind === 'number' ? { min: def.min, max: def.max, step: def.step, unit: def.unit } : {}),
        /** user: follows the person; machine: this computer only. */
        scope: def.scope,
        projectMaySet: !!def.project,
        value: now,
        text: settingText(def.key, now),
        from: settingSource(def.key, person, project),
        default: SETTING_DEFAULTS[def.key],
        ...(person[def.key] !== undefined ? { person: person[def.key] } : {}),
        ...(project?.[def.key] !== undefined ? { project: project[def.key] } : {}),
      };
    });
  };

  tool(
    'get_settings',
    {
      description:
        "The settings of Robot Studio: each with the value in effect for the open project and where it comes from — its default, the person's own (for every project), or the project's own. The Settings place shows the same (the gear in the top bar). The theme and how the robot is drawn are window state: set_ui_state.",
    },
    () => ({ settings: state() }),
  );

  tool(
    'set_settings',
    {
      description:
        "Changes settings. scope \"person\" sets the person's own, for every project — only when the person asks for it: they are theirs. scope \"project\" sets what the open project uses for itself (one Undo step); only settings with projectMaySet can. null puts a setting back: a project then follows the person's, the person's follows the default. Every value is checked first; nothing changes when one is wrong.",
      write: true,
      input: { scope: z.enum(['person', 'project']), values: z.record(z.string(), value) },
    },
    ({ scope, values }) => {
      if (scope === 'project') run({ type: 'settings.project', values });
      else {
        if (!ctx.settings) throw new Error('The person\'s settings are not available here.');
        ctx.settings.set(values);
      }
      const keys = new Set(Object.keys(values));
      return { settings: state().filter((setting) => keys.has(setting.key)) };
    },
  );
}
