import {
  AudioLines, Blocks, Cable, Check, CircleAlert, Dices, Drum, FileMusic, GitFork, KeyboardMusic,
  ListMusic, Network, PanelTop, Piano, SlidersHorizontal, StickyNote, SwatchBook, TextQuote,
  Waypoints, Flag, Route, Music, Guitar, Layers, Gauge, Eye, Timer, Music2, type LucideIcon,
} from 'lucide-react';
import type { AuditNode, Kind } from './model';

const types: Record<Kind, LucideIcon> = {
  seed: Dices, pool: SwatchBook, rule: Blocks, manual: SlidersHorizontal, note: StickyNote, output: FileMusic,
};
const icons: Record<string, LucideIcon> = {
  seed: Dices, style: SwatchBook, key: Piano, form: GitFork, edges: AudioLines, groove: ListMusic, abc: KeyboardMusic,
  sections: Route, markers: Flag, modulation: Waypoints, harmony: Music,
  drums: Drum, bass:Guitar, comp:Piano, pad: AudioLines, audition: Eye, plan: Network,
  mode:Music2, complexity:SlidersHorizontal, tempo:Timer,
  arranger:Layers, harmonizer:KeyboardMusic, expression:Gauge,
  score: TextQuote, perform: Cable, output: FileMusic,
};
export function Glyph({node}: {node: AuditNode}) {
  const Icon = icons[node.id] ?? types[node.kind] ?? PanelTop;
  return <span className="glyph"><Icon size={20} strokeWidth={1.9}/></span>;
}
export function StatusMark({node}: {node: AuditNode}) {
  if (node.status === 'done') return <span className="flag done" title="已确认"><Check size={12} strokeWidth={3}/></span>;
  if (node.status === 'review') return <span className="flag review" title="待复核"><CircleAlert size={15} strokeWidth={2.2}/></span>;
  if (node.note) return <span className="flag"><StickyNote size={14}/></span>;
  return null;
}

