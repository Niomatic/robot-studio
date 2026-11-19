import type { PoseTrack } from '../behaviour';
import { LEGS } from '../dims';
import { TRAVEL } from '../mechanics';

export function poseHeader(tracks: PoseTrack[]): string {
  const order = LEGS.flatMap((leg) => ['coxa', 'femur', 'tibia'].map((segment) => `${leg.id} ${segment}`));
  return `#pragma once
// Generated from the same IK keyframes as Robot Studio. mm, degrees, seconds.
const uint8_t JOINTS = 9, TRACKS = ${tracks.length}, FRAMES = 17;
const float MINIMUM[3] = {${Object.values(TRAVEL).map((range) => range[0]).join(',')}};
const float MAXIMUM[3] = {${Object.values(TRAVEL).map((range) => range[1]).join(',')}};
const float DURATION[TRACKS] = {${tracks.map((track) => track.frames[16].at).join(',')}};
const float POSES[TRACKS][FRAMES][JOINTS] = {
${tracks.map((track) => `  { // ${track.name}
${track.frames.map((frame) => `    {${order.map((joint) => `${frame.joints[joint].toFixed(2)}f`).join(',')}}`).join(',\n')}
  }`).join(',\n')}
};
inline void samplePose(uint8_t track, float seconds, float target[JOINTS]) {
  float phase = fmodf(seconds, DURATION[track]) / DURATION[track] * (FRAMES - 1);
  uint8_t a = min((uint8_t)phase, (uint8_t)(FRAMES - 2));
  float blend = phase - a;
  for (uint8_t joint = 0; joint < JOINTS; ++joint)
    target[joint] = POSES[track][a][joint] * (1 - blend) + POSES[track][a + 1][joint] * blend;
}
`;
}
