import { ArrowUpRight, Braces, Code2, Cpu, FileCode, Gamepad2, Hash, Play, Workflow } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { controlName } from '@core/controls';
import { generatedNames } from '@core/codegen/names';
import { useApp, useLookup } from '@/state/store';
import { codeOutline } from '../codeOutline';
import { Block, FileLink, Page, Stats, fileOf, plural, type OverviewProps } from './blocks';

/** What the two functions every Arduino program has are for, in words a beginner reads. */
const ROLE: Record<string, string> = {
  setup: 'Runs once, when the board starts.',
  loop: 'Runs again and again, for as long as the board is on.',
  main: 'Where the program starts.',
};

const LANGUAGE = { cpp: 'C++', python: 'Python', text: 'Text' };

/** A source file in words: what it is for, what it defines, what it brings in and what leans on it — the code itself one click away. */
export function CodeOverview({ file, listing, go, showSource }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const openCode = useApp((s) => s.openCode);
  const lookup = useLookup();
  const partId = file.controller!;
  const path = file.file!;
  const text = project.firmware.find((f) => f.partId === partId && f.path === path)?.content ?? '';
  const outline = useMemo(() => codeOutline(path, text), [path, text]);
  const part = project.parts.find((p) => p.id === partId);
  const def = part ? lookup(part.moduleId) : undefined;
  const made = def?.programmable ? generatedNames(def) : [];
  const stem = path.replace(/\.[^.]+$/, '');

  // What leans on this file: other files that bring it in, steps of motions and controls whose code is here.
  const users: { icon: ReactNode; what: ReactNode; path?: string }[] = [];
  for (const other of project.firmware) {
    if (other.partId !== partId || other.path === path) continue;
    const brings = codeOutline(other.path, other.content).includes.some((i) => i.name === path || i.name === stem);
    if (brings) users.push({ icon: <FileCode size={14} />, what: <>{other.path} brings it in</>, path: fileOf.code(listing, partId, other.path) });
  }
  for (const motion of project.motions) {
    for (const step of motion.flow?.steps ?? []) {
      if (step.code?.partId === partId && step.code.path === path) users.push({ icon: <Play size={14} />, what: <>Motion <b>{motion.name}</b> — “{step.title}”</>, path: fileOf.motion(listing, motion.id) });
    }
  }
  for (const control of project.controls) {
    const { action } = control;
    if (action.kind === 'command' && action.controller === partId && action.file === path) users.push({ icon: <Gamepad2 size={14} />, what: <>Control <b>{controlName(project, control)}</b> is handled here</>, path: fileOf.kind(listing, 'controls') });
  }

  const [lead, ...about] = outline.about;
  return (
    <Page lead={lead ? lead.text : `A source file of ${part?.name ?? partId}. Nothing at its top says what it is for.`}>
      {about.length > 0 && (
        <div className="pv-about">
          {about.map((p, i) => (p.pre ? <code key={i}>{p.text}</code> : <p key={i}>{p.text}</p>))}
        </div>
      )}

      <div className="pv-actions">
        <button className="btn primary" onClick={() => showSource()}>
          <Code2 size={14} /> View the code
        </button>
        <button className="btn" onClick={() => openCode({ partId, path, line: 1 })}>
          Open in Code <ArrowUpRight size={13} />
        </button>
      </div>

      <Stats
        items={[
          { value: LANGUAGE[outline.language], label: 'language' },
          { value: outline.lines, label: 'lines' },
          { value: outline.functions.length, label: 'functions' },
          { value: outline.constants.length, label: 'settings' },
          { value: outline.includes.length, label: 'brings in' },
        ]}
      />

      <Block title="Runs on">
        <div className="pv-row">
          <span className="pv-icon tone-electronics">
            <Cpu size={16} />
          </span>
          <span className="pv-row-main">
            <b>
              {partId} · {part?.name ?? 'a controller that is gone'}
            </b>
            <span>{[def?.name, def?.programmable?.fqbn ?? def?.programmable?.platform].filter(Boolean).join(' · ')}</span>
          </span>
          {def?.programmable && <span className="pv-tag">{def.programmable.logicVoltage} V logic</span>}
        </div>
      </Block>

      {outline.functions.length > 0 && (
        <Block title="What it does" aside="a click shows the code there">
          {outline.functions.map((fn) => (
            <button key={`${fn.name}:${fn.line}`} className="pv-row pv-click" onClick={() => showSource(fn.line)}>
              <span className="pv-icon">
                <Workflow size={15} />
              </span>
              <span className="pv-row-main">
                <b className="mono">
                  {fn.name}
                  <span className="pv-args">({fn.args})</span>
                </b>
                {ROLE[fn.name] || fn.doc ? <span>{[ROLE[fn.name], fn.doc].filter(Boolean).join(' ')}</span> : null}
              </span>
              <span className="pv-line">line {fn.line}</span>
            </button>
          ))}
        </Block>
      )}

      {(outline.types.length > 0 || outline.constants.length > 0) && (
        <Block title="Settings and types" aside={plural(outline.constants.length + outline.types.length, 'name')}>
          <div className="pv-pairs">
            {outline.types.map((t) => (
              <button key={`t:${t.name}`} className="pv-pair pv-click" onClick={() => showSource(t.line)}>
                <Braces size={13} />
                <span className="mono">{t.name}</span>
                <span className="pv-value">{t.kind}</span>
              </button>
            ))}
            {outline.constants.map((c) => (
              <button key={`c:${c.name}:${c.line}`} className="pv-pair pv-click" onClick={() => showSource(c.line)}>
                <Hash size={13} />
                <span className="mono">{c.name}</span>
                <span className="pv-value mono">{c.value}</span>
              </button>
            ))}
          </div>
        </Block>
      )}

      {outline.includes.length > 0 && (
        <Block title="Brings in" flat>
          <div className="pv-tags">
            {outline.includes.map((inc, i) => {
              const sibling = fileOf.code(listing, partId, inc.name) ?? fileOf.code(listing, partId, `${inc.name}.py`);
              const generated = made.find((g) => g.path === inc.name || g.path.replace(/\.[^.]+$/, '') === inc.name);
              return (
                <FileLink key={`${inc.name}:${i}`} path={sibling} go={go} title={generated ? `Written by the studio from ${generated.follows}: ${generated.what.charAt(0).toLowerCase()}${generated.what.slice(1)}` : undefined}>
                  <span className="mono">{inc.name}</span>
                  {generated ? <em>generated</em> : !sibling && !inc.local ? <em>library</em> : null}
                </FileLink>
              );
            })}
          </div>
        </Block>
      )}

      <Block title="Used by">
        {users.length ? (
          users.map((user, i) => (
            <button key={i} className="pv-row pv-click" disabled={!user.path} onClick={() => user.path && go(user.path)}>
              <span className="pv-icon">{user.icon}</span>
              <span className="pv-row-main">
                <span className="pv-strong">{user.what}</span>
              </span>
            </button>
          ))
        ) : (
          <div className="pv-none">No other file, motion or control points at it.</div>
        )}
      </Block>
    </Page>
  );
}
