import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { ControlDeck } from './components/ControlDeck';
import { GROOVE_STYLE_META } from './engine/corpus100';
import { generateProgression, KEY_OPTIONS } from './engine/harmonyEngine';
import { exportProgressionToMidiBytes } from './engine/midiExport';
import { STYLES, STYLE_FORM_OPTIONS } from './engine/sectionArrangement';
import { findSeedMatching, inspectSeedFunnel, nextFunnelSeedStart, resolveSeedToConfig } from './engine/seedFunnel';
import { auditUrlFor, readSeed, rollSeed, selectSong, withCondition, workbenchUrlFor, type Conditions } from './workbenchSeed';

function renderDeck(song: ReturnType<typeof generateProgression>, constraints: Conditions = {}) {
  const noop = () => {};
  return renderToStaticMarkup(<ControlDeck progression={song} constraints={constraints}
    onSeed={noop} onExportMidi={noop} onReroll={noop}/>);
}

function assertFresh(current: number, requested: Conditions) {
  const next = selectSong(current, requested);
  assert.ok(next);
  assert.notEqual(next.seed, current);
  assert.deepEqual(next.constraints, requested);
  const song = inspectSeedFunnel(next.seed);
  for (const key of Object.keys(requested) as (keyof Conditions)[]) {
    assert.equal(song[key], requested[key]);
  }
  return next.seed;
}

test('fixing, replacing, releasing and clearing conditions all roll a new matching seed', () => {
  for (const style of STYLES) for (const groove of GROOVE_STYLE_META[style].grooves)
  for (const songMinor of [true, false]) for (const textureComplexity of ['simple', 'complex'] as const)
  for (const { pc: keyRootPc } of KEY_OPTIONS) {
    const fixed = { style, groove, keyRootPc, songMinor, textureComplexity };
    const seed = assertFresh(1, fixed);
    assertFresh(seed, fixed); // explicit reroll
    assertFresh(seed, withCondition(fixed, 'keyRootPc', (keyRootPc + 1) % KEY_OPTIONS.length));
    for (const key of Object.keys(fixed) as (keyof Conditions)[]) {
      const released = withCondition(fixed, key, undefined);
      assert.equal(released[key], undefined);
      const another = assertFresh(seed, released);
      assertFresh(another, fixed);
    }
    assertFresh(seed, {});
  }
});

test('releasing complexity skips the current song even when it is the first search result', () => {
  const seed = 1563;
  const remaining = { style: 'jazz', groove: 'jazz', keyRootPc: 11, songMinor: true } as const;
  assert.equal(findSeedMatching(remaining, nextFunnelSeedStart(seed)), seed);
  assertFresh(seed, remaining);
});

test('entering a number replays it exactly with no locks, failed requests do not select a song', () => {
  const current = assertFresh(1, { keyRootPc: 0, songMinor: false });
  for (const seed of [1, current, 0xffffffff]) {
    assert.deepEqual(selectSong(current, seed), { seed, constraints: {} });
  }
  for (const invalid of [0, -1, 1.5, Number.NaN, 0x100000000]) assert.equal(selectSong(current, invalid), null);
  assert.equal(selectSong(current, { style: 'jazz', groove: 'pop' }), null);
});

test('only already-fixed choices are disabled, including C and major', () => {
  const fixed = { keyRootPc: 0, songMinor: false };
  const song = generateProgression(resolveSeedToConfig(assertFresh(1, fixed)));
  const disabled = (html: string, name: string) => {
    const tag = html.match(new RegExp(`<button[^>]*data-testid="${name}"[^>]*>`));
    assert.ok(tag);
    return tag[0].includes('disabled=""');
  };
  const locked = renderDeck(song, fixed);
  const auto = renderDeck(song);
  for (const id of ['condition-keyRootPc-0', 'condition-songMinor-false']) {
    assert.equal(disabled(locked, id), true);
    assert.equal(disabled(auto, id), false);
  }
  for (const id of ['condition-keyRootPc-auto', 'condition-songMinor-auto', 'clear-invariants-btn']) {
    assert.equal(disabled(locked, id), false);
    assert.equal(disabled(auto, id), true);
  }
});

test('changing style releases only its incompatible groove, preserving C, major and complexity', () => {
  const base = { keyRootPc: 0, songMinor: false, textureComplexity: 'simple' } as const;
  for (const style of STYLES) for (const groove of GROOVE_STYLE_META[style].grooves) {
    const selected = withCondition(base, 'groove', groove);
    assert.deepEqual(selected, { ...base, style, groove });
    assert.deepEqual(withCondition(selected, 'style', undefined), base);
    assert.deepEqual(withCondition(selected, 'groove', undefined), { ...base, style });
    for (const other of STYLES) {
      assert.deepEqual(withCondition(selected, 'style', other),
        other === style ? selected : { ...base, style: other });
    }
    const seed = rollSeed(1, selected);
    assert.ok(seed);
    const first = generateProgression(resolveSeedToConfig(seed));
    const midi = exportProgressionToMidiBytes(first, 1);
    for (const path of [auditUrlFor(seed), workbenchUrlFor(seed)]) {
      const query = new URL(path, 'http://localhost').search;
      const config = resolveSeedToConfig(readSeed(query + '&textureComplexity=complex&padEnabled=true&bassMode=off'));
      assert.deepEqual(exportProgressionToMidiBytes(generateProgression(config), 1), midi);
    }
  }
});

test('the full-song deck has only five constraint groups and reports actual silent or played parts', () => {
  for (const seed of [6, 217698, 345571]) {
    const song = generateProgression(resolveSeedToConfig(seed));
    const html = renderDeck(song);
    const groups = [...html.matchAll(/role="group"[^>]+data-testid="condition-(\w+)"/g)].map(m=>m[1]);
    assert.deepEqual(groups, ['songMinor','keyRootPc','style','groove','textureComplexity']);
    assert.equal(html.match(/data-testid="condition-groove-(?!auto)/g)?.length, 2);
    const readout = html.split('data-testid="song-readout"')[1].split('</dl></section></div>')[0];
    assert.ok(readout);
    assert.doesNotMatch(readout, /<(?:select|input|button|textarea)\b/);
    if (seed === 6) assert.doesNotMatch(readout, /B 和声/);
    if (seed === 217698) assert.match(readout, /已抽中[\s\S]*13 音 · PC 42[\s\S]*单声部衔接/);
    if (seed === 345571) assert.ok(readout.includes(song.padNotes.length + ' 音 · PC 42'));
  }
});

test('the workbench reports every available song form and only its actual harmony roles', () => {
  for (const style of STYLES) for (const form of STYLE_FORM_OPTIONS[style]) {
    const seed = findSeedMatching({ style, songForm: form.id }, 1);
    assert.ok(seed, `${style}: ${form.id}`);
    const song = generateProgression(resolveSeedToConfig(seed));
    assert.equal(song.songPalette?.form, form.id);
    const html = renderDeck(song);
    assert.ok(html.includes(form.shortLabel), form.id);
    for (const role of ['A', 'B', 'C']) {
      assert.equal(html.includes(`${role} 和声`), song.songPalette?.sections.some(s => s.slotRef === role), form.id);
    }
  }
});
