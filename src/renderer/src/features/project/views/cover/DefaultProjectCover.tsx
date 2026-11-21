import { Bot } from 'lucide-react';
import { useMemo } from 'react';
import { sceneKey, sceneParts, stageIds } from '@/features/build/ScenePicture';
import { useRecent } from '@/features/home/useRecent';
import { useApp, useLookup } from '@/state/store';
import { useScenePicture } from '@/three/partPictures';

const LIGHT = new URL('./hexapod-h1-light.jpg', import.meta.url).href;
const DARK = new URL('./hexapod-h1-dark.jpg', import.meta.url).href;

function RobotPreview({ name }: { name: string }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const { list } = useRecent();
  const parts = useMemo(() => sceneParts(project, lookup, stageIds(project, 'robot')), [project, lookup]);
  const key = useMemo(() => sceneKey(parts), [parts]);
  const render = useScenePicture(key, parts, [880, 550]);
  const image = render || list?.find((item) => item.current)?.thumbnail;

  return image
    ? <img src={image} alt={`${name} 3D model`} draggable={false} />
    : <span className="project-cover-placeholder"><Bot size={34} strokeWidth={1.5} />{render === null ? 'Preparing 3D preview…' : 'No project image'}</span>;
}

export function DefaultProjectCover({ name }: { name: string }) {
  const theme = useApp((s) => s.theme);
  // Copies and renamed samples keep their module identifiers.
  const isH1 = useApp((s) => s.project?.customModules.some((module) => module.id === 'hexapod.top-cover')
    && s.project.parts.some((part) => part.moduleId === 'hexapod.plate-top'));
  return isH1
    ? <img className="project-cover-sample" src={theme === 'light' ? LIGHT : DARK} alt="Hexapod H1 3D model" draggable={false} />
    : <RobotPreview name={name} />;
}
