import type { GridPoint } from '../types/schema';

const key = (p: GridPoint): string => `${p.gx},${p.gy}`;
export function findPath(start: GridPoint, goal: GridPoint, blocked: ReadonlySet<string> = new Set()): GridPoint[] {
  const a = { gx: Math.round(start.gx), gy: Math.round(start.gy) }, b = { gx: Math.round(goal.gx), gy: Math.round(goal.gy) };
  const heuristic = (p: GridPoint): number => Math.abs(p.gx - b.gx) + Math.abs(p.gy - b.gy);
  const open = [a], came = new Map<string, GridPoint>(), cost = new Map<string, number>([[key(a), 0]]), closed = new Set<string>();
  while (open.length) {
    open.sort((p, q) => cost.get(key(p))! + heuristic(p) - cost.get(key(q))! - heuristic(q));
    const current = open.shift()!, ck = key(current);
    if (closed.has(ck)) continue;
    if (ck === key(b)) {
      const result = [current]; let prev = came.get(ck);
      while (prev) { result.unshift(prev); prev = came.get(key(prev)); }
      if (b.gx !== goal.gx || b.gy !== goal.gy) result.push(goal);
      return result;
    }
    closed.add(ck);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { gx: current.gx + dx, gy: current.gy + dy }, nk = key(next);
      if (Math.abs(next.gx) > 9 || Math.abs(next.gy) > 9 || (blocked.has(nk) && nk !== key(b)) || closed.has(nk)) continue;
      const nextCost = cost.get(ck)! + 1;
      if (nextCost < (cost.get(nk) ?? Infinity)) { cost.set(nk, nextCost); came.set(nk, current); open.push(next); }
    }
  }
  return [];
}
