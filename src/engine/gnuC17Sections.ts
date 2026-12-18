import { SPLIT_DROP_PERCENT } from './bandDirector';
import {
  arrangeParts, autoBassStart, BODY_SOURCE_BARS, bodySectionLabel,
  DRUM_IDS, FORM_IDS, INTRO_IDS, INTRO_WEIGHTS, OUTRO_IDS, OUTRO_WEIGHTS,
  roleSectionLength, sectionBars, SONG_FORM_SKELETONS, STYLES, type LocalChord,
} from './sectionArrangement';
import { GROOVE_MODES } from './corpus100';
import type { BarParts, ChordQualityId } from './types';

// Keep the common orchestration in the spare byte of native BarDirective.
const flags = { DRUM_SPARSE: 1, BASS_OFF: 2, BASS_SPARSE: 4, COMP_SOLO: 8,
  COMP_SPARSE: 16, CONNECT: 32, BODY: 64, PAD_SLOT: 128 } as const;
function encodeParts(parts: BarParts) {
  return (parts.drumSparse ? flags.DRUM_SPARSE : 0) |
    (parts.bass === 'off' ? flags.BASS_OFF : parts.bass === 'support' ? flags.BASS_SPARSE : 0) |
    (parts.compSolo ? flags.COMP_SOLO : 0) | (parts.compSparse ? flags.COMP_SPARSE : 0) |
    (parts.allowPassing ? flags.CONNECT : 0);
}

// Index order defines the SP_* enum and every generated table keyed by section.
export const SECTION_PROFILES = [...new Set<string>(FORM_IDS.flatMap(id => [...SONG_FORM_SKELETONS[id]])),
  ...INTRO_IDS.map(id => 'in_' + id), ...OUTRO_IDS.map(id => 'out_' + id)];

export const songFormEnum = (id: typeof FORM_IDS[number]) => 'SONG_FORM_' + id.toUpperCase();

// Intern common bar programs and relative chords once. Firmwares select by section, arc and mode at runtime.
export function sectionTables(qualityEnum: (id: ChordQualityId) => string) {
  const profiles = SECTION_PROFILES;
  const maxBodySections = Math.max(...FORM_IDS.map(id => SONG_FORM_SKELETONS[id].length));
  const forms = FORM_IDS.map(id => {
    const sections = SONG_FORM_SKELETONS[id];
    const masks = (['A', 'B', 'C'] as const).map(role => {
      const length = roleSectionLength(id, role);
      if (!length) return 0;
      let mask = 0;
      for (const bars of BODY_SOURCE_BARS[length]) {
        if (bars >= 16) throw new RangeError('Source length exceeds uint16_t section mask');
        mask |= 1 << bars;
      }
      return mask;
    });
    return `    [${songFormEnum(id)}] = {${sections.length},{${sections.map(s => 'SP_' + s).join(',')}},{${masks.join(',')}}}`;
  });
  let maxBars = 0;
  const chordRows = ['{0}'], programs = ['{0}'], spans: string[] = [];
  function intern(rows: string[], row: string) {
    const index = rows.indexOf(row);
    if (index >= 0) return index;
    rows.push(row);
    return rows.length - 1;
  }
  function chordIndex(ch: LocalChord | null) {
    return ch ? intern(chordRows, `{${ch.root},${ch.bass},${qualityEnum(ch.quality)},${ch.scale},${JSON.stringify(ch.roman)}}`) : 0;
  }
  const indexRows = profiles.map(profile => {
    const indexes: number[] = [];
    for (const arc of ['progressive', 'dramatic'] as const) for (const minor of [false, true]) for (const style of STYLES) {
      const bars = sectionBars(profile, arc, minor, style);
      maxBars = Math.max(maxBars, bars.length);
      const indices = bars.map((b, i) => {
        const [a, c] = b.chords?.map(chordIndex) ?? [];
        const d = b.directive;
        const parts = (sub: number, last: boolean, simple: boolean) =>
          arrangeParts(style, GROOVE_MODES[STYLES.indexOf(style)*2 + sub], profile,
            arc, i, bars.length, last, simple, d, 'on', i);
        const plain = encodeParts(parts(0, false, false));
        const sparse = encodeParts(parts(0, false, true));
        // Per subgroove / last reprise. Low 5 bits are the full PAD row.
        // Bit 5 is its light tier. Bits 6 and 7 encode the auto Bass window.
        const players = [0, 1].flatMap(sub => [false, true].map(last => {
          const full = parts(sub, last, false), light = parts(sub, last, true);
          if (encodeParts(full) !== plain || encodeParts(light) !== sparse ||
              light.pad.tier > 1 || light.pad.swell !== full.pad.swell || light.pad.cutBeforeFill !== full.pad.cutBeforeFill)
            throw new Error('Subgroove requires a separate native parts row: ' + profile);
          const start = autoBassStart(GROOVE_MODES[STYLES.indexOf(style)*2 + sub], d.energy);
          if (start !== -1 && start !== 0 && start !== 4) throw new Error('Unsupported auto Bass window');
          return full.pad.tier | (full.pad.swell << 2) | (+full.pad.cutBeforeFill << 4) |
            (light.pad.tier << 5) | (start < 0 ? 64 : start === 4 ? 128 : 0);
        }));
        return intern(programs, `{${b.source},${+!!b.pedal},${a ?? 0},${c ?? 0},{SD_${d.drum.toUpperCase()},${d.tier},0,${+d.entry},${d.hold ?? 0},0,0,${plain}},${sparse},{${players.join(",")}},${d.energy}}`);
      });
      indexes.push(intern(spans, `{${indices.length},${+(bars[0]?.mood === 'intimate')},{${indices.join(',') || 0}}}`));
    }
    return '{' + indexes.join(',') + '}';
  });
  const barIdxType = programs.length > 255 ? 'uint16_t' : 'uint8_t';
  const spanIdxType = spans.length > 255 ? 'uint16_t' : 'uint8_t';
  return `
enum { ${profiles.map(p => 'SP_' + p.toUpperCase()).join(', ')} };
enum { ${DRUM_IDS.map(id => 'SD_' + id.toUpperCase()).join(', ')} };
typedef struct { uint8_t root, bass, quality; uint16_t scale; const char *roman; } LocalChord;
enum { ${Object.entries(flags).map(([k,v]) => 'ARR_' + k + '=' + v).join(', ')} };
typedef struct { int8_t source; uint8_t pedal, first, second; BarDirective dir; uint8_t sparse_parts, players[4]; double energy; } SectionBar;
enum { MAX_SONG_SECTIONS = ${maxBodySections} + 2, MAX_SECTION_BARS = ${maxBars} };
typedef struct { uint8_t count, intimate; ${barIdxType} ids[MAX_SECTION_BARS]; } SectionSpan;
/* Each role admits a source of N bars iff bit N is set. An absent role has mask zero. */
typedef struct { uint8_t count, ids[${maxBodySections}]; uint16_t source_masks[3]; } BodyFormC;
static const LocalChord ESP_RODATA SECTION_CHORDS[] = {${chordRows.join(',\n')}};
static const SectionBar ESP_RODATA SECTION_BARS[] = {${programs.join(',\n')}};
static const SectionSpan ESP_RODATA SECTION_SPANS[] = {${spans.join(',\n')}};
static const ${spanIdxType} ESP_RODATA SECTION_INDEX[][20] = {${indexRows.join(',\n')}};
static const BodyFormC ESP_RODATA BODY_FORMS[SONG_FORM_COUNT] = {
${forms.join(',\n')}
};
static const char *const SECTION_NAMES[] = {${profiles.map(p => JSON.stringify(bodySectionLabel(p))).join(',')}};
static const uint8_t SPLIT_DROP_PERCENT[5] = {${STYLES.map(style => SPLIT_DROP_PERCENT[style]).join(', ')}};
static const uint8_t ESP_RODATA INTRO_WEIGHTS[5][${INTRO_IDS.length}] = {${INTRO_WEIGHTS.map(w => '{' + w + '}').join(',')}};
static const uint8_t ESP_RODATA OUTRO_WEIGHTS[5][${OUTRO_IDS.length}] = {${OUTRO_WEIGHTS.map(w => '{' + w + '}').join(',')}};
`;
}

// Read-only view of the finalized score. Caller owns the plan buffer (suitable for scratch storage).
export const sectionPlanSource = `
enum { PART_BASS=1, PART_COMP=2, PART_PAD=4, PART_LEAD=8, PART_DRUM=16 };
enum { ROLE_INTRO, ROLE_VERSE, ROLE_CHORUS, ROLE_BRIDGE, ROLE_OUTRO };
enum { CAD_OPEN, CAD_HALF, CAD_AUTHENTIC, CAD_CLIMAX };
typedef struct {
    uint16_t first_slot, slot_count;
    uint8_t first_bar, last_bar, role, voice_mask, peak_tier, energy_pct, seam;
    int8_t reprise_of;
} SectionInfo;
typedef struct { uint8_t shift, target_pc, minor, continued, borrow_scope; int16_t first_shifted_slot; } SectionModulation;
typedef struct { uint8_t section, first_bar, last_bar, cadence; } PhraseInfo;
typedef struct { uint32_t start_tick, grid_tick; uint16_t duration_ticks, section; } SlotTiming;
typedef struct {
    uint8_t section_count, phrase_count;
    uint16_t slot_count;
    SectionInfo sections[14];
    SectionModulation modulation[14];
    PhraseInfo phrases[28];
    SlotTiming slots[HARMONY_PLAN_SLOT_CAP]; /* index into ChordArray, straight 480 PPQN */
} SectionPlan;
_Static_assert(MAX_SONG_SECTIONS <= 14, "SectionPlan section capacity");
_Static_assert(MAX_SONG_SECTIONS * ((MAX_SECTION_BARS + 3) / 4) <= 28, "SectionPlan phrase capacity");

/* Contract 1 is available before any track is rendered. A planned voice
 * may still rest when a player has no legal attacks in this section. */
static inline bool build_planned_sections(const GeneratorOptions *o, const ChordArray *score,
                                          const MasterClockBus *clock, SectionPlan *plan) {
    if (!plan || !is_assembled_song(o) || !score->count || score->count > HARMONY_PLAN_SLOT_CAP) return false;
    SongPaletteC p = song_palette_options(o,o->groove_form/2,effective_song_minor(o),o->song_assembly);
    PlannedSection source[MAX_SONG_SECTIONS];
    int count = plan_sections(&p,source);
    M3BridgePivot pivot = { .section = -1 };
    plan_song_modal_interchange_c(source,count,&p,o->seed,resolve_effective_l2_mask(o),o->key_root_pc,NULL,&pivot);
    plan->section_count = (uint8_t)count;
    plan->phrase_count = 0;
    plan->slot_count = (uint16_t)score->count;
    uint32_t tick = 0;
    size_t pos = 0;
    int bar = 1;
    for (int i = 0; i < count; ++i) {
        const PlannedSection *s = &source[i];
        unsigned role = s->profile >= SP_OUT_BUTTON ? ROLE_OUTRO : s->profile >= SP_IN_NONE ? ROLE_INTRO :
            s->label[0] == 'B' ? ROLE_CHORUS : s->label[0] == 'C' ? ROLE_BRIDGE : ROLE_VERSE;
        SectionInfo *info = &plan->sections[i];
        *info = (SectionInfo){.first_slot=(uint16_t)pos, .first_bar=bar, .last_bar=bar+s->bars->count-1,
            .role=role, .reprise_of=-1, .voice_mask=PART_COMP, .seam=s->seam,
            .energy_pct=(uint8_t)lround(SECTION_BARS[s->bars->ids[0]].energy*100)};
        for (int j = 0; j < i; ++j) {
            if (plan->sections[j].role == role && source[j].tpl == s->tpl) { info->reprise_of=(int8_t)j; break; }
        }
        plan->modulation[i] = (SectionModulation){s->modal_shift,pc12(o->key_root_pc+s->modal_shift),p.is_minor,s->modal_sustain,s->borrow_scope,-1};
        for (unsigned j = 0; j < s->bars->count; ++j) {
            uint8_t tier = SECTION_BARS[s->bars->ids[j]].dir.tier;
            if (tier > info->peak_tier) info->peak_tier = tier;
        }
        while (bar <= info->last_bar) {
            int end = bar+3 < info->last_bar ? bar+3 : info->last_bar;
            while (pos < score->count && tick < (uint32_t)end*1920u) {
                const ChordSpec *ch = &score->items[pos];
                if (ch->cycle_index != i) return false;
                if (ch->bass_planned) info->voice_mask |= PART_BASS;
                if (ch->pad_tier) info->voice_mask |= PART_PAD;
                if (o->drums_enabled && ch->directive.drum != SD_TACET) info->voice_mask |= PART_DRUM;
                if (ch->borrow_scope == BORROW_SCOPE_LOCAL)
                    plan->modulation[i].borrow_scope = BORROW_SCOPE_LOCAL;
                if (s->modal_shift && ch->modal_shift == s->modal_shift && plan->modulation[i].first_shifted_slot < 0)
                    plan->modulation[i].first_shifted_slot = (int16_t)pos;
                /* An assembled slot must fit its section.
                 * Reject an oversized slot before narrowing the compact timing. */
                if (!(ch->duration_beats > 0 && ch->duration_beats <= 4u * s->bars->count)) return false;
                const long dur = lroundf((float)ch->duration_beats * 480);
                if (dur <= 0 || dur > UINT16_MAX) return false;
                uint32_t grid = (uint32_t)lround(chord_change_grid(score,pos,tick/480.0f,o,clock->contract)*480);
                plan->slots[pos++] = (SlotTiming){tick,grid,(uint16_t)dur,(uint16_t)i};
                tick += (uint32_t)dur;
            }
            if (!pos || plan->phrase_count >= 28) return false;
            const ChordSpec *tail = &score->items[pos-1];
            int cadence = role == ROLE_CHORUS && end == info->last_bar ? CAD_CLIMAX :
                tail->tsd_func == TSD_D ? CAD_HALF :
                pc12(o->key_root_pc+tail->rel_root) == tail->tonal_domain_pc && pos > 1 &&
                score->items[pos-2].tsd_func == TSD_D ? CAD_AUTHENTIC : CAD_OPEN;
            plan->phrases[plan->phrase_count++] = (PhraseInfo){i,bar,end,cadence};
            bar = end+1;
        }
        info->slot_count = (uint16_t)(pos-info->first_slot);
        if (tick != (uint32_t)info->last_bar*1920u) return false;
    }
    return pos == score->count;
}

/* Compatibility view for the workbench after playback events are available.
 * Use a separate output buffer if the host retains the planned masks. */
static inline bool build_section_plan(const GeneratorOptions *o, const ChordArray *score,
                                      const NoteArray *bass, const NoteArray *pad, const DrumArray *drums,
                                      const MasterClockBus *clock, SectionPlan *plan) {
    if (!bass || !drums || !build_planned_sections(o, score, clock, plan)) return false;
    const int count = plan->section_count;
    for (int i = 0; i < count; ++i) plan->sections[i].voice_mask = PART_COMP;
    for (size_t j = 0; j < bass->count; ++j) {
        uint16_t k = bass->items[j].chord_index;
        if (k >= score->count) return false;
        plan->sections[plan->slots[k].section].voice_mask |= PART_BASS;
    }
    if (pad) {
        for (size_t j = 0; j < pad->count; ++j) {
            uint16_t k = pad->items[j].chord_index;
            if (k >= score->count) return false;
            plan->sections[plan->slots[k].section].voice_mask |= PART_PAD;
        }
    }
    for (size_t j = 0; j < drums->count; ++j) {
        int b = drums->items[j].bar;
        for (int i = 0; i < count; ++i) {
            if (b <= plan->sections[i].last_bar) { plan->sections[i].voice_mask |= PART_DRUM; break; }
        }
    }
    return true;
}
`;
