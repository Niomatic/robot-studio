import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef } from '@core/types';
import { CategoryIcon } from '@/ui/CategoryIcon';

/** What kind of thing a module is — its category, whether it is bought or made — and its description. */

export function ModuleHeader({ def }: { def: ModuleDef }) {
  return (
    <>
      <div className="row wrap" style={{ marginTop: 8, gap: 6 }}>
        <span className="badge">
          <CategoryIcon category={def.category} size={12} />
          &nbsp;{CATEGORY_LABEL[def.category]}
        </span>
        {def.manufacturing ? (
          <span className="badge agent" title={def.manufacturing.note ?? 'A custom part that has to be made'}>
            Make · {PROCESS_LABEL[def.manufacturing.process]}
            {def.manufacturing.material ? ` · ${def.manufacturing.material}` : ''}
          </span>
        ) : (
          <span className="badge" title="A standard part that is bought">
            Buy
          </span>
        )}
      </div>
      {def.description && (
        <p className="desc" style={{ margin: '9px 0 0' }}>
          {def.description}
        </p>
      )}
    </>
  );
}
