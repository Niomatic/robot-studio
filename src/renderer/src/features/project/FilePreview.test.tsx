import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { MANIFEST_NAME } from '@core/package';
import { createProject } from '@core/project';
import { FilePreview } from './FilePreview';
import { fileTree, type PackageFile } from './treeModel';

const project = createProject('Hexapod H1');
vi.mock('@/state/store', () => ({
  useApp: (select: (state: { project: typeof project }) => unknown) => select({ project }),
  useLookup: () => () => undefined,
}));
vi.mock('@/app/workspaces', () => ({ workspaceInfo: () => ({ label: 'Schematic' }) }));
vi.mock('./views/overviewOf', () => ({ overviewOf: () => () => <img src="preview.webp" alt="Picture preview" /> }));
vi.mock('./SourceView', () => ({ SourceView: () => <div>Source editor</div> }));

function preview(file: PackageFile) {
  const listing = { folder: 'project', files: [file] };
  return renderToStaticMarkup(<FilePreview file={file} listing={listing} root={fileTree(listing.files)} onSelect={() => {}} />);
}

it.each(['picture', 'project-cover'])('shows the %s preview without a Source tab', (kind) => {
  const markup = preview({ path: 'assets/preview.webp', holds: 'image', kind, title: 'Picture', bytes: 100 });
  expect(markup).toContain('alt="Picture preview"');
  expect(markup).not.toContain('role="tab"');
  expect(markup).not.toContain('Source editor');
});

it('keeps Source available for the project manifest', () => {
  const markup = preview({ path: MANIFEST_NAME, holds: 'project', kind: 'manifest', title: 'Hexapod H1', bytes: 100 });
  expect(markup).toContain('>Project overview</h1>');
  expect(markup).toContain('role="tab"');
  expect(markup).toContain(' Source</button>');
});
