import { Lock, PencilLine } from 'lucide-react';
import { useMemo } from 'react';
import type { PackageListing } from '@core/package';
import type { Workspace } from '@core/types';
import { workspaceInfo } from '@/app/workspaces';
import { Editor, type Reveal } from '@/features/code/Editor';
import type { EditorLanguage } from '@/features/code/monaco';
import { useDebouncedSave } from '@/features/code/useDebouncedSave';
import { useApp } from '@/state/store';
import { codeLanguage } from './codeOutline';
import type { PackageFile } from './treeModel';
import { useFileText } from './useProjectFiles';

const NO_DIAGNOSTICS: never[] = [];
const languageOf = (path: string): EditorLanguage => {
  const language = codeLanguage(path);
  return language !== 'text' ? language : /\.(json|rsproj)$/i.test(path) ? 'json' : 'plaintext';
};

/** A controller's source file in VS Code's editor: edited here as in Code, saved as it is typed. */
function EditableSource({ partId, path, reveal }: { partId: string; path: string; reveal: Reveal | null }) {
  const projectId = useApp((s) => s.project!.id);
  const text = useApp((s) => s.project!.firmware.find((f) => f.partId === partId && f.path === path)?.content ?? '');
  const all = useApp((s) => s.firmware?.results?.[partId]?.diagnostics);
  const diagnostics = useMemo(() => all?.filter((d) => d.file === path) ?? NO_DIAGNOSTICS, [all, path]);
  const save = useDebouncedSave();
  const file = { partId, path };
  return (
    <>
      <div className="source-bar">
        <PencilLine size={13} />
        Edited here as in Code — saved as you type; Ctrl+Z undoes.
      </div>
      <Editor
        key={`${projectId}:${partId}:${path}`}
        dockPadding
        sourceFile={file}
        value={text}
        language={languageOf(path)}
        readOnly={false}
        diagnostics={diagnostics}
        reveal={reveal}
        onEdit={(content) => save.edit(file, content)}
        isPending={save.isPending}
        lastSent={save.lastSent}
      />
    </>
  );
}

/** Any other file of the package, as the studio writes it: coloured, folded, searchable — never edited here. */
function ReadOnlySource({ file, listing, place }: { file: PackageFile; listing: PackageListing; place?: Workspace }) {
  const text = useFileText(file.path, listing);
  return (
    <>
      <div className="source-bar">
        <Lock size={12} />
        {file.holds === 'file' ? 'Read only — a file of an app made for this robot, kept as it is; an agent changes it (set_extension).' : `Read only — the studio writes this file from the project${place ? `; change what it holds in ${workspaceInfo(place).label}` : ''}.`}
      </div>
      {text === null ? (
        <div className="source-wait">Reading…</div>
      ) : (
        <Editor key={file.path} value={text} language={languageOf(file.path)} readOnly dockPadding diagnostics={NO_DIAGNOSTICS} reveal={null} onEdit={() => undefined} isPending={() => false} lastSent={() => null} />
      )}
    </>
  );
}

/** The file itself, in the editor of VS Code (Monaco): a source file can be edited, the rest is read. */
export function SourceView({ file, listing, place, reveal }: { file: PackageFile; listing: PackageListing; place?: Workspace; reveal: Reveal | null }) {
  return (
    <div className="source-view">
      {file.kind === 'code' && file.controller && file.file ? <EditableSource partId={file.controller} path={file.file} reveal={reveal} /> : <ReadOnlySource file={file} listing={listing} place={place} />}
    </div>
  );
}
