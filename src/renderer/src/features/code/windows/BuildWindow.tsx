import type { BuildDiagnostic } from '@core/protocol';
import { BuildOutput } from '../BuildOutput';
import { ProgramPanel } from '../ProgramPanel';
import { useCode } from '../ide/codeStore';
import type { Controller } from '../ide/controllers';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/** Build: the guided steps from source to a running board (toolchain → … → upload), then what the compiler said. */
export function BuildWindow({ controller }: { controller: Controller | null }) {
  const open = useCode((s) => s.openFile);
  const reveal = (d: BuildDiagnostic) => controller && open({ partId: controller.part.id, path: d.file }, { line: d.line, column: d.column });
  return (
    <ToolWindowFrame id="build" head={controller && <span className="ide-tw-sub">{controller.part.id} · {controller.def.name}</span>}>
      {controller ? (
        <div className="ide-build">
          <ProgramPanel part={controller.part} def={controller.def} />
          <BuildOutput partId={controller.part.id} onReveal={reveal} />
        </div>
      ) : (
        <div className="ide-empty">Open a controller's file to build it.</div>
      )}
    </ToolWindowFrame>
  );
}
