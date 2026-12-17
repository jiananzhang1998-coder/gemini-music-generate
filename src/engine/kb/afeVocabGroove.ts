/**
 * Separate accessor for the larger copied AFE KB tables (`chord_vocab.json` 152KB,
 * `afe_groove_kb.json` 110KB) so browser UI bundles do not pull them unless explicitly imported.
 */
import chordVocabRaw from './afe_source/chord_vocab.json';
import grooveKbRaw from './afe_source/afe_groove_kb.json';

export interface AfeVocabApproach {
  readonly targetPc: number;
  readonly fromPcs: readonly number[];
}

export interface AfeVocabVoicing {
  readonly name: string;
  readonly type: string;
  readonly notesMidi: readonly number[];
}

export interface AfeChordVocabDef {
  readonly canonical: string;
  readonly ivSuffix: string;
  readonly aliases: readonly string[];
  readonly family: string;
  readonly key: string;
  readonly spell: readonly number[];
  readonly color: readonly number[];
  readonly priority: readonly number[];
  readonly approach: readonly AfeVocabApproach[];
  readonly voicings: readonly AfeVocabVoicing[];
  readonly scales: readonly string[];
  readonly extensions: readonly string[];
  readonly substitutes: readonly string[];
  readonly avoid: readonly string[];
  readonly sourceLine: number;
}

export const AFE_CHORD_VOCAB_DEFS: readonly AfeChordVocabDef[] =
  chordVocabRaw.defs as readonly AfeChordVocabDef[];

const VOCAB_BY_KEY = new Map<string, AfeChordVocabDef>();
for (const def of AFE_CHORD_VOCAB_DEFS) {
  VOCAB_BY_KEY.set(def.canonical, def);
  if (def.ivSuffix) VOCAB_BY_KEY.set(def.ivSuffix, def);
  for (const alias of def.aliases) {
    if (alias && !VOCAB_BY_KEY.has(alias)) VOCAB_BY_KEY.set(alias, def);
  }
}

export function afeLookupChordVocab(key: string): AfeChordVocabDef | undefined {
  return VOCAB_BY_KEY.get(key);
}

export const AFE_GROOVE_KB = grooveKbRaw;
