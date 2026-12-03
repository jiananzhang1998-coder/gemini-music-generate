/*
 * Harmonic Atelier 2.0 — Generated Arrangement Entry Point (main.c)
 * Template : jazz_12_bebop_blues (12 bars)
 * Groove   : lofi_boom_bap (84 BPM, Key: F)
 * Texture  : lofi_rhodes_broken
 * Seed     : 202604
 * Compile  : gcc -std=gnu17 -O2 -Wall -Wextra -Werror main.c -o atelier -lm
 */
#include "harmony_engine.h"

int main(void) {
    static const ha_config_t cfg = {
        .seed                = 202604u,
        .key_pc              = 5u,
        .bpm                 = 84u,
        .groove_index        = 0u,
        .piano_texture_index = 0u,
        .drum_variant        = 0u,
        .drums_enabled       = true,
        .drum_fill_enabled   = true,
        .bass_mode           = 0,
        .pad_mode            = 0
    };

    static const ha_groove_contract_t contract = {
        .ppqn                = HA_PPQN,
        .bpm                 = 84u,
        .total_bars          = 12u,
        .total_ticks         = 23040u,
        .swing_ratio         = 0.59,
        .snare_layback_ticks = 14,
        .hat_offset_ticks    = 6,
        .bass_offset_ticks   = 4,
        .piano_offset_ticks  = 8,
        .humanize_max_ticks  = 7,
        .gm_piano_prog       = 4u,
        .gm_bass_prog        = 33u,
        .gm_pad_prog         = 89u,
        .gm_drum_kit         = 0u,
        .default_bass_auto   = true,
        .default_pad_auto    = true
    };

    static const ha_chord_event_t chords[] = {
  { 0u, 0u, 1920u, 5u, 2u, 68u, "F13", "I13" },
  { 1u, 1920u, 1920u, 10u, 1u, 72u, "Bb9", "IV9" },
  { 2u, 3840u, 1920u, 5u, 2u, 70u, "F13", "I13" },
  { 3u, 5760u, 960u, 0u, 9u, 74u, "Cm9", "v9" },
  { 3u, 6720u, 960u, 5u, 14u, 78u, "F7alt", "I7alt" },
  { 4u, 7680u, 1920u, 10u, 9u, 80u, "Bbm9", "iv9" },
  { 5u, 9600u, 1200u, 11u, 16u, 82u, "Bdim7", "#IVdim7" },
  { 5u, 10800u, 720u, 0u, 2u, 88u, "C13", "V/I" },
  { 6u, 11520u, 1920u, 5u, 2u, 74u, "F13", "I13" },
  { 7u, 13440u, 960u, 9u, 8u, 76u, "Am7", "iii7" },
  { 7u, 14400u, 960u, 2u, 13u, 82u, "D7b9", "VI7b9" },
  { 8u, 15360u, 1920u, 7u, 9u, 78u, "Gm9", "ii9" },
  { 9u, 17280u, 1920u, 0u, 2u, 84u, "C13", "V13" },
  { 10u, 19200u, 960u, 5u, 5u, 72u, "F6/9", "I6/9" },
  { 10u, 20160u, 960u, 2u, 14u, 76u, "D7alt", "VI7alt" },
  { 11u, 21120u, 960u, 7u, 9u, 74u, "Gm9", "ii9" },
  { 11u, 22080u, 960u, 0u, 14u, 82u, "C7alt", "V7alt" }
    };
    const size_t chord_count = sizeof(chords) / sizeof(chords[0]);

    ha_arrangement_t *arr = (ha_arrangement_t *)malloc(sizeof(ha_arrangement_t));
    if (!arr) {
        fprintf(stderr, "Allocation failed\n");
        return 1;
    }

    ha_render_arrangement(&cfg, &contract, chords, chord_count, arr);

    size_t overlaps = ha_count_overlaps(&arr->piano)
                    + ha_count_overlaps(&arr->bass)
                    + ha_count_overlaps(&arr->pad)
                    + ha_count_overlaps(&arr->drums);

    printf("Harmonic Atelier 2.0 (GNU C17 Core)\n");
    printf("Form: %u bars | BPM: %u | Seed: %u | Chords: %zu\n",
           contract.total_bars, contract.bpm, cfg.seed, chord_count);
    printf("Locked Policy: SecDom=%u%% ModalBorrow=%u%% RhythmSyncopation=%u\n",
           HA_LOCKED_SEC_DOM_PCT, HA_LOCKED_MODAL_BORROW_PCT, HA_LOCKED_RHYTHM_COMPRESS);
    printf("Tracks -> Piano: %zu | Bass: %zu (CC91=%u) | Pad: %zu (CC11=%zu) | Drums: %zu\n",
           arr->piano.note_count, arr->bass.note_count, arr->bass.reverb_send,
           arr->pad.note_count, arr->pad.cc_count, arr->drums.note_count);
    printf("Overlap check: %zu | Checksum: 0x%08x\n", overlaps, arr->checksum);

    if (overlaps != 0u || arr->bass.reverb_send != 0u) {
        fprintf(stderr, "Hygiene verification failed!\n");
        free(arr);
        return 2;
    }

    if (!ha_export_smf("harmonic_atelier_out.mid", arr)) {
        fprintf(stderr, "Failed to write MIDI output\n");
        free(arr);
        return 3;
    }

    free(arr);
    return 0;
}
