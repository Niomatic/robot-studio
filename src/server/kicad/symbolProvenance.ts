import { symbolLayout } from '@core/schematic';
import { symbolGraphic } from '@core/symbols';
import type { ModuleDef } from '@core/types';

export function symbolProvenance(def: ModuleDef): string | undefined {
  const source = def.schematicSymbol ? symbolGraphic(def.schematicSymbol.kind).source : symbolLayout(def).source;
  return source ? `${source.libraryId}; ${source.author}; ${source.license}; ${source.url}; ${source.licenseUrl}; ${source.modifications}` : undefined;
}
