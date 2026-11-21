import { useEffect, useMemo, useRef, useState } from 'react';
import { joints } from '@core/joints';
import { useApp } from '@/state/store';
import { Assembly3D } from '@/features/robot/Assembly3D';
import { MotionBar } from '@/features/motion/MotionBar';
import { usePlayback } from '@/features/motion/usePlayback';
import { MotionTrace, type TraceClock } from '@/features/motion/trace/MotionTrace';
import { useAnnotatePlace } from '@/features/annotate/targets';

/**
 * The Motion place: the robot, and under it the motions it has — played on the model's
 * own joints, and made by posing the robot and recording the pose at a time.
 */
export function MotionView() {
  const project = useApp((s) => s.project)!;
  const asked = useApp((s) => s.playingMotion);
  const setAsked = useApp((s) => s.setPlayingMotion);
  const [picked, setPicked] = useState<string | null>(null);
  const motion = project.motions.find((m) => m.id === picked) ?? project.motions[0] ?? null;
  const playback = usePlayback(motion);
  // A note written here with no part picked is about the motion shown, and one shown again shows it (brief 204).
  useAnnotatePlace('motion', {
    source: () => (!useApp.getState().selection.length && motion ? { kind: 'motion', ids: [motion.id], label: `Motion ${motion.name}` } : null),
    reveal: (target) => { if (target.kind === 'motion' && target.ids?.[0]) setPicked(target.ids[0]); },
  });
  // The trace (brief 199) reads the moment shown on every frame it draws: the same element all along, not one a frame.
  const trace = useApp((s) => s.robotView.trace);
  const clock = useRef<TraceClock>({ time: 0, watching: false });
  clock.current = { time: playback.time, watching: playback.watching };
  const scene = useMemo(() => (trace && motion ? <MotionTrace motion={motion} clock={clock} /> : null), [trace, motion]);

  // An agent (or another window) asked for a motion to be played: show that one.
  useEffect(() => {
    if (asked && project.motions.some((m) => m.id === asked)) setPicked(asked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);
  useEffect(() => {
    if (asked && asked === motion?.id) playback.play();
    // Asked to stop while it plays: back to the pose the robot stands in.
    else if (!asked && playback.playing) playback.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, motion?.id]);

  return (
    <div className="motion-place">
      <div className="motion-stage workspace-dock-area">
        <Assembly3D extra={scene} />
      </div>
      {joints(project).length === 0 ? (
        <div className="motion-bar empty-bar">
          <span className="muted">This robot has no joints yet. Mount parts on each other in Robot, turn a mount into a joint, and its motions are made here.</span>
        </div>
      ) : (
        <MotionBar
          motions={project.motions}
          motion={motion}
          playback={playback}
          onPick={(id) => {
            setAsked(null);
            setPicked(id);
          }}
          onPlay={() => {
            if (!motion) return;
            setAsked(motion.id);
            playback.play();
          }}
          onPause={() => {
            setAsked(null);
            playback.pause();
          }}
        />
      )}
    </div>
  );
}
