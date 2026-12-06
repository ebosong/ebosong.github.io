import type { EntityId } from '../types/schema';
import { clamp, easeOutCubic, lerp } from './constants';

export const ACTIVATE_MS: Record<EntityId, number> = { about: 1050, publications: 620, projects: 700, notes: 600, contact: 560 };
export const RETURN_MS: Record<EntityId, number> = { about: 360, publications: 380, projects: 440, notes: 360, contact: 340 };
export type ActionMode = 'idle' | 'hover' | 'activate' | 'hold' | 'return';
export interface Pose {
  mode: ActionMode; amount: number; time: number; progress: number;
  dogX: number; dogY: number; gait: number; armReach: number; lift: number; grip: number;
  blade: number; leds: number; scan: number; hover: boolean;
}
// One shared clock drives both Projects devices; reverse follows the same physical trajectory.
export function samplePose(entity: EntityId, mode: ActionMode, elapsed: number, time: number, reduced = false): Pose {
  const progress = mode === 'activate' ? clamp(elapsed / ACTIVATE_MS[entity]) : mode === 'return' ? clamp(elapsed / RETURN_MS[entity]) : mode === 'hold' ? 1 : 0;
  const amount = mode === 'return' ? 1 - progress : progress;
  const ms = amount * ACTIVATE_MS[entity];
  const dogProgress = clamp(ms / 620), armProgress = clamp((ms - 80) / 620);
  const armReach = armProgress < 0.42 ? easeOutCubic(armProgress / 0.42) : 1;
  const grip = clamp((armProgress - 0.42) / 0.14);
  const lift = easeOutCubic(clamp((armProgress - 0.56) / 0.44)) * 8;
  return {
    mode, amount, time: reduced ? 0 : time, progress,
    dogX: dogProgress * 8, dogY: dogProgress * 4,
    gait: !reduced && (mode === 'activate' || mode === 'return') && dogProgress < 1 ? Math.sin(dogProgress * Math.PI * 4) : 0,
    armReach, lift, grip, blade: easeOutCubic(clamp(ms / 260)) * 4,
    leds: clamp((ms - 260) / 360) * 8, scan: amount,
    hover: mode === 'hover',
  };
}
export function armTarget(pose: Pose): { x: number; y: number; gap: number } {
  return { x: lerp(9, 3, pose.armReach), y: lerp(-21, -13, pose.armReach) - pose.lift, gap: lerp(pose.hover ? 4 : 2, 0, pose.grip) };
}
