import { findSeedMatching, nextFunnelSeedStart, type SeedInvariants } from './engine/seedFunnel';
import { GROOVE_MODE_META, GROOVE_STYLE_META } from './engine/corpus100';

// The workbench and audit canvas share this boundary. The engine also supports
// internal corpus probes. Those must never enter a user's list of constraints.
export type Conditions = Pick<SeedInvariants,
  'style' | 'groove' | 'keyRootPc' | 'songMinor' | 'textureComplexity'>;

export type SongSelection = { seed: number; constraints: Conditions };

export const DEFAULT_SEED = 202604;

export function validSeed(seed: number) {
  return Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff;
}

export function readSeed(search: string) {
  const value = new URLSearchParams(search).get('seed') ?? '';
  return /^\d{1,10}$/.test(value) && validSeed(Number(value)) ? Number(value) : DEFAULT_SEED;
}

export const auditUrlFor = (seed: number) => '/architecture.html?seed=' + seed;
export const workbenchUrlFor = (seed: number) => '/?seed=' + seed;

/** A groove fixes its parent style. Only an incompatible child is released. */
export function withCondition<K extends keyof Conditions>(
  current: Conditions, key: K, value: Conditions[K]
): Conditions {
  const next = { ...current };
  if (value === undefined) delete next[key];
  else next[key] = value;
  if (next.groove) {
    const parent = GROOVE_MODE_META[next.groove].bankGroove;
    if (key === 'groove') next.style = parent;
    if (key === 'style' && next.style !== parent) delete next.groove;
  }
  return next;
}

export function rollSeed(current: number, conditions: Conditions): number | null {
  const { style, groove, keyRootPc, songMinor, textureComplexity } = conditions;
  if (style && groove && !GROOVE_STYLE_META[style].grooves.includes(groove)) return null;
  const constraints = { style, groove, keyRootPc, songMinor, textureComplexity };
  const start = nextFunnelSeedStart(current);
  if (Object.values(constraints).every(v => v === undefined)) return start;
  // The strict search can wrap around to the current seed. Resume at the
  // next readable number without relaxing any selected field.
  const match = findSeedMatching(constraints, start);
  if (match !== current) return match;
  const next = findSeedMatching(constraints, current);
  return next !== current ? next : null;
}

/** A number replays a song. Any set of filters, including {}, requests a fresh song.
 * Commit the seed and its filters together, or neither if the search fails. */
export function selectSong(current: number, request: number | Conditions): SongSelection | null {
  if (typeof request === 'number') {
    return validSeed(request) ? { seed: request, constraints: {} } : null;
  }
  const seed = rollSeed(current, request);
  return seed === null ? null : { seed, constraints: request };
}
