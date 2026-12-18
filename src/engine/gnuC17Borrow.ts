import { LOCAL_BORROW_MODE } from './modalBorrowing';
import { BORROW_KIND, BORROW_PAIRS, BORROW_WEIGHT_BY_GAP } from './borrowPlanner';

// 1:1 GNU C17 mirror of borrowPlanner.ts (integer scoring, fixed storage).
export const borrowPlannerSource = `
enum {
${Object.entries(BORROW_KIND).map(([k, value]) => '    BK_' + k + ' = ' + value).join(',\n')}
};

typedef struct {
    uint8_t head_root, head_bass, head_quality, tail_root, tail_quality;
} M2BorrowSpanC;

static inline M2BorrowSpanC m2_single_chord(uint8_t root, ChordQualityId q) {
    return (M2BorrowSpanC){ root, root, (uint8_t)q, root, (uint8_t)q };
}

static inline bool m2_is_pair(uint8_t kind) {
    return ${Object.keys(BORROW_PAIRS).map(k => 'kind == ' + k + 'u').join(' || ')};
}

static inline M2BorrowSpanC m2_borrow_pair(uint8_t kind, int style) {
    switch (kind) {
${Object.entries(BORROW_PAIRS).map(([k, p]) => {
  const q = p.tailQuality === p.jazzTail
    ? 'QUAL_' + p.tailQuality.toUpperCase()
    : 'style == 1 ? QUAL_' + p.jazzTail.toUpperCase() + ' : QUAL_' + p.tailQuality.toUpperCase();
  return `        case ${k}u: return (M2BorrowSpanC){ ${p.headRoot}, ${p.headRoot}, QUAL_${p.headQuality.toUpperCase()}, ${p.tailRoot}, ${q} };`;
}).join('\n')}
        default: return (M2BorrowSpanC){0};
    }
}

typedef struct {
    uint8_t rel_root;
    uint8_t rel_bass;
    uint8_t quality_id;
    uint8_t category;
    uint8_t dur_half;
} M2ChordSummaryC;

typedef struct {
    uint8_t shift;
    bool phrase_cut;
    bool keep_bar1;
} M2DomainDecisionC;

typedef struct {
    uint8_t shift, root, bass, quality;
} M2PivotC;

typedef struct {
    uint8_t idx;
    uint8_t kind;
    int16_t score;
    bool use_alt;
} M2LocalCandC;

static inline int m2_pc_dist(int a, int b) {
    int d = pc12(a - b);
    return d > 6 ? 12 - d : d;
}

static inline uint16_t m2_chord_pc_mask(int root, ChordQualityId qid) {
    const ChordQualityContractSpec *sp = &CHORD_QUALITY_REGISTRY[qid];
    uint16_t m = 0u;
    for (size_t i = 0; i < sp->interval_count; ++i)
        m |= (uint16_t)(1u << pc12(root + sp->intervals[i]));
    return (uint16_t)(m & 0xfffu);
}

static inline uint16_t m2_rot_mask12(uint16_t mask, int shift) {
    int s = pc12(shift);
    return (uint16_t)((((unsigned)mask << s) | ((unsigned)mask >> (12 - s))) & 0xfffu);
}

static inline int m2_popcount12(uint16_t mask) {
    unsigned x = mask & 0xfffu;
    int c = 0;
    while (x) { x &= x - 1u; ++c; }
    return c;
}

static inline int m2_common_count(int root_a, ChordQualityId qa, int root_b, ChordQualityId qb, int cap) {
    int c = m2_popcount12((uint16_t)(m2_chord_pc_mask(root_a, qa) & m2_chord_pc_mask(root_b, qb)));
    return c > cap ? cap : c;
}

static inline uint32_t m2_mix_hash32(uint32_t a, uint32_t b, uint32_t c) {
    uint32_t h = a ^ (b * 0x9e3779b9u) ^ (c * 0x85ebca6bu);
    h = (h ^ (h >> 16)) * 0x27d4eb2du;
    return h ^ (h >> 15);
}

static inline uint32_t m2_local_draw(uint32_t seed, size_t idx, uint8_t kind, int style, bool is_minor) {
    return m2_mix_hash32(seed, (uint32_t)(idx * 31u + kind), (uint32_t)(style * 17 + (is_minor ? 1 : 0)));
}

static inline bool m2_use_alt_variant(uint32_t h) {
    return ((h >> 24) & 1u) != 0u;
}

static inline M2BorrowSpanC m2_after_iv(int style, uint32_t seed, size_t idx) {
    if (style == 2) return m2_borrow_pair(BK_BACKDOOR_2BAR, style);
    bool u69 = style == 4 || (style == 0 && m2_use_alt_variant(m2_local_draw(seed, idx, BK_IV_TO_IV_FULL, style, false)));
    return m2_single_chord(5, u69 ? QUAL_MIN69 : QUAL_MIN9);
}

static inline M2DomainDecisionC m2_score_domain_shifts(
    int style, bool is_minor, uint32_t seed,
    const M2ChordSummaryC *from, const M2ChordSummaryC *to,
    const M2ChordSummaryC *bridge_tail, const M2ChordSummaryC *next_head,
    M2PivotC pivot, bool phrase_cut, bool keep_bar1) {
    uint16_t from_mask = m2_chord_pc_mask(from->rel_root, (ChordQualityId)from->quality_id);
    uint16_t head_mask = m2_chord_pc_mask(to->rel_root, (ChordQualityId)to->quality_id);
    uint16_t tail_mask = m2_chord_pc_mask(bridge_tail->rel_root, (ChordQualityId)bridge_tail->quality_id);
    uint16_t next_mask = m2_chord_pc_mask(next_head->rel_root, (ChordQualityId)next_head->quality_id);

    bool prev_is_dom = quality_has_dom7((ChordQualityId)from->quality_id) ||
                       quality_has_dom7_sus((ChordQualityId)from->quality_id);
    bool tail_is_dom = quality_has_dom7((ChordQualityId)bridge_tail->quality_id) ||
                       quality_has_dom7_sus((ChordQualityId)bridge_tail->quality_id);
    bool tail_is_sus = quality_has_dom7_sus((ChordQualityId)bridge_tail->quality_id);
    bool next_is_min = l2_is_minor_quality((ChordQualityId)next_head->quality_id);
    bool head_is_min = l2_is_minor_quality((ChordQualityId)to->quality_id);

    static const uint8_t ESP_RODATA shifts[2][3] = { { 3u, 5u, 8u }, { 5u, 9u, 2u } };
    static const int8_t  ESP_RODATA bases[2][3]  = { { 12, 10, 7  }, { 12, 10, 6  } };

    uint8_t best_shift = 0u;
    int best_score = -9999;

    for (int i = 0; i < 3; ++i) {
        int s = (int)shifts[is_minor ? 1 : 0][i];
        int base_sc = (int)bases[is_minor ? 1 : 0][i];
        if (is_minor && s == 2 && style != 1) continue;

        int to_root = pc12((int)to->rel_root + s);
        int to_bass = pc12((int)to->rel_bass + s);
        uint16_t to_mask = m2_rot_mask12(head_mask, s);

        int entry_common = m2_popcount12((uint16_t)(from_mask & to_mask));
        if (entry_common > 4) entry_common = 4;
        int entry_gap = m2_pc_dist((int)from->rel_bass, to_bass);

        if (entry_gap == 6 || (phrase_cut && entry_common < 2)) continue;
        bool is_distant = (!is_minor && s == 8) || (is_minor && s == 9);
        if (is_distant && entry_common < 2 && !(entry_gap <= 2 && entry_common >= 1)) continue;

        int entry_dom_bonus = 0;
        if (!keep_bar1 && prev_is_dom) {
            int entry_change = pc12(to_root - (int)from->rel_root);
            if (entry_change == 5) entry_dom_bonus = 6;
            else if (entry_change == 11 || (entry_change == 2 && !head_is_min)) entry_dom_bonus = 3;
            else if (entry_common == 0 && entry_gap > 2) continue;
        }

        bool linked = s == pivot.shift;
        int exit_root = linked ? pivot.root : pc12((int)bridge_tail->rel_root + s);
        int exit_bass = linked ? pivot.bass : pc12((int)bridge_tail->rel_bass + s);
        uint16_t exit_mask = linked ? m2_chord_pc_mask(pivot.root, (ChordQualityId)pivot.quality)
                                    : m2_rot_mask12(tail_mask, s);
        int exit_common = m2_popcount12((uint16_t)(exit_mask & next_mask));
        if (exit_common > 4) exit_common = 4;
        int exit_gap = m2_pc_dist(exit_bass, (int)next_head->rel_bass);
        int exit_change = pc12((int)next_head->rel_root - exit_root);

        int exit_dom_bonus = 0;
        if (tail_is_dom) {
            if (exit_gap == 6) continue;
            if (exit_change == 5) {
                exit_dom_bonus = 8;
            } else if (exit_change == 11 || (exit_change == 2 && !next_is_min)) {
                exit_dom_bonus = 5;
            } else if (exit_gap == 0) {
                if (exit_common >= 2 && tail_is_sus) exit_dom_bonus = 4;
                else continue;
            } else if (exit_common >= 2) {
                exit_dom_bonus = 1;
            } else if (exit_gap <= 2 && exit_common >= 1) {
                exit_dom_bonus = 0;
            } else {
                continue;
            }
        }

        int jitter = (int)(m2_mix_hash32(seed, (uint32_t)s, 0x62726964u) >> 29);
        int score = base_sc +
            entry_common * 3 +
            exit_common * 3 +
            (entry_gap <= 2 ? 3 : 0) +
            (exit_gap <= 2 ? 3 : 0) -
            (exit_gap == 6 ? 6 : 0) +
            entry_dom_bonus +
            exit_dom_bonus +
            jitter;

        if (score > best_score || (score == best_score && pivot.shift == best_shift && !linked)) {
            best_score = score;
            best_shift = (uint8_t)s;
        }
    }

    return (M2DomainDecisionC){ best_shift, best_shift != 0u && phrase_cut, best_shift != 0u && keep_bar1 };
}

static inline M2DomainDecisionC m2_choose_domain_shift_c(
    int style, bool is_minor, uint32_t seed, int bridge_bars, uint8_t bridge_axis_tier,
    bool has_stepwise_bass,
    const M2ChordSummaryC *prev_tail,
    const M2ChordSummaryC *bridge_head,
    const M2ChordSummaryC *bridge_second,
    const M2ChordSummaryC *bridge_bar4,
    const M2ChordSummaryC *bridge_bar5,
    const M2ChordSummaryC *bridge_tail,
    const M2ChordSummaryC *next_head, M2PivotC pivot) {

    M2DomainDecisionC none = { 0u, false, false };
    if (style <= 0 || style > 4 || bridge_axis_tier >= 2u) return none;

    static const uint8_t ESP_RODATA prob_256[5] = { 0u, 108u, 115u, 115u, 141u };
    uint32_t h0 = m2_mix_hash32(seed, 0x4d344943u, is_minor ? 1u : 0u);
    if ((h0 >> 24) >= prob_256[style]) return none;

    if (bridge_bars == 8 && bridge_axis_tier == 0u && !has_stepwise_bass &&
        bridge_bar4 != NULL && bridge_bar5 != NULL && ((h0 >> 16) & 0xffu) < 77u) {
        M2DomainDecisionC phrase = m2_score_domain_shifts(style, is_minor, seed, bridge_bar4, bridge_bar5,
                                                         bridge_tail, next_head, pivot, true, false);
        if (phrase.shift) return phrase;
    }

    bool keep_bar1 = !has_stepwise_bass && bridge_second != NULL &&
        bridge_head->rel_root == 0u && bridge_head->rel_bass == 0u &&
        bridge_head->category == CAT_DIATONIC &&
        !quality_has_dom7((ChordQualityId)bridge_head->quality_id);
    return m2_score_domain_shifts(style, is_minor, seed, keep_bar1 ? bridge_head : prev_tail,
                                  keep_bar1 ? bridge_second : bridge_head, bridge_tail, next_head, pivot,
                                  false, keep_bar1);
}

static inline void m2_sort_local_cands(M2LocalCandC *cands, size_t cnt) {
    for (size_t i = 1; i < cnt; ++i) {
        M2LocalCandC cur = cands[i];
        size_t j = i;
        while (j > 0 && (cands[j - 1].score < cur.score ||
                         (cands[j - 1].score == cur.score &&
                          (cands[j - 1].idx > cur.idx ||
                           (cands[j - 1].idx == cur.idx && cands[j - 1].kind > cur.kind))))) {
            cands[j] = cands[j - 1];
            --j;
        }
        cands[j] = cur;
    }
}

static inline M2LocalCandC m2_draw_local_gesture(
    const M2LocalCandC *cands, size_t first, size_t cnt, const uint8_t *modes, uint32_t seed) {
    static const uint8_t ESP_RODATA weights[] = { ${BORROW_WEIGHT_BY_GAP.join(', ')} };
    const M2LocalCandC best = cands[first];
    M2LocalCandC winner = best;
    uint32_t total = weights[0];
    for (size_t i = first + 1u; i < cnt; ++i) {
        const M2LocalCandC c = cands[i];
        size_t gap = (size_t)((best.score >> 4) - (c.score >> 4));
        if (gap >= sizeof(weights) / sizeof(weights[0])) break;
        if (c.idx != best.idx || modes[c.kind] != modes[best.kind] ||
            m2_is_pair(c.kind) != m2_is_pair(best.kind) ||
            (c.kind == BK_IV_TO_IV_FULL) != (best.kind == BK_IV_TO_IV_FULL)) continue;
        total += weights[gap];
        if (m2_mix_hash32(seed, c.kind, 0x4d324452u) % total < weights[gap]) winner = c;
    }
    return winner;
}

static inline void m2_push_local_cand(
    M2LocalCandC *cands, size_t *cand_n, size_t max_cands,
    int style, bool is_minor, uint32_t seed, int key_root_pc,
    size_t idx, uint8_t kind, int merit, M2BorrowSpanC span,
    const ChordSpec *prev_slot, const ChordSpec *next_slot) {

    if (merit <= 0 || *cand_n >= max_cands) return;
    int score = merit;
    if (prev_slot) {
        int prev_b = cz_eff_bass(prev_slot, key_root_pc);
        int gap_in = m2_pc_dist(prev_b, span.head_bass);
        if (gap_in == 6 && style != 1) return;
        score += m2_common_count(prev_slot->rel_root, prev_slot->quality_id,
                                 span.head_root, (ChordQualityId)span.head_quality, 3) * 3;
        if (gap_in <= 2) score += 3;
        else if (gap_in == 6) score -= 4;
    }
    int next_b = cz_eff_bass(next_slot, key_root_pc);
    int gap_out = m2_pc_dist(span.tail_root, next_b);
    score += m2_common_count(span.tail_root, (ChordQualityId)span.tail_quality,
                             next_slot->rel_root, next_slot->quality_id, 3) * 2;
    if (gap_out <= 2) score += 2;
    if (m2_is_pair(kind)) score += 2;

    uint32_t h = m2_local_draw(seed, idx, kind, style, is_minor);
    int jitter = (int)(h >> 28);
    bool use_alt = m2_use_alt_variant(h);
    cands[(*cand_n)++] = (M2LocalCandC){ (uint8_t)idx, kind, (int16_t)(score * 16 + jitter), use_alt };
}

static inline size_t m2_plan_local_borrows_c(
    const ChordArray *base, size_t n, const CleanZoneAnalysisC *cz,
    const uint16_t *beat_ends_h, const uint8_t *protect_target,
    int style, bool is_minor, uint32_t seed, int key_root_pc,
    size_t borrow_budget, int seam_mode, uint16_t seam_last_bar_h,
    bool has_seam_target, int seam_root,
    M2LocalCandC *out_picks, size_t max_picks) {

    if (n == 0u || borrow_budget == 0u) return 0u;
    static const uint8_t ESP_RODATA local_mode[2][18] = {
        ${LOCAL_BORROW_MODE.map(row => '{' + row.join(',') + '}').join(',')}
    };

    M2LocalCandC cands[L2_MAX_SLOTS * 4u];
    size_t cand_n = 0u;
    const size_t max_cands = L2_MAX_SLOTS * 4u;

    for (size_t i = 0; i < n; ++i) {
        const ChordSpec *cur = &base->items[i];
        if (cz->zones[i] != CLEAN_ZONE_CLEAN || cur->category != CAT_DIATONIC || protect_target[i]) continue;
        if (seam_mode >= 0 && beat_ends_h[i] > seam_last_bar_h && n > 3u) continue;
        if (seam_mode == SEAM_BUILDUP && beat_ends_h[i] >= seam_last_bar_h) continue;

        const ChordSpec *next_slot = (i + 1u < n) ? &base->items[i + 1u] : &base->items[0];
        int next_r = (i + 1u == n && has_seam_target) ? seam_root : next_slot->rel_root;
        const ChordSpec *prev_slot = i > 0u ? &base->items[i - 1u] : NULL;
        const ChordSpec *prev_prev = i > 1u ? &base->items[i - 2u] : NULL;
        uint16_t dur_h = l2_duration_h(beat_ends_h, i);
        bool is_ps = i > 0u && (beat_ends_h[i - 1u] % 32u == 0u);
        bool is_cl = l2_is_cadence_landing(base, i, is_minor);
        bool keep_db = is_ps || is_cl;

        if (!is_minor) {
            bool prev_clean_pair =
                prev_slot != NULL &&
                l2_duration_h(beat_ends_h, i - 1u) >= 8u &&
                prev_slot->category == CAT_DIATONIC &&
                cz->zones[i - 1u] == CLEAN_ZONE_CLEAN &&
                !protect_target[i - 1u] &&
                !l2_is_cadence_landing(base, i - 1u, is_minor);

            if (!keep_db && cur->rel_root == 7 && next_r == 0 && dur_h >= 8u &&
                prev_clean_pair && prev_slot->rel_root == 2 && (style == 0 || style == 1 || style == 2)) {
                int merit = style == 2 ? 34 : style == 0 ? 32 : 30;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_BACKDOOR_2BAR, merit, m2_borrow_pair(BK_BACKDOOR_2BAR, style), prev_prev, next_slot);
            }
            if (!keep_db && cur->rel_root == 7 && next_r == 0 && dur_h >= 8u &&
                prev_clean_pair && prev_slot->rel_root == 2 && (style == 1 || style == 4)) {
                int merit = style == 4 ? 37 : 30;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_MINOR_II_V_2BAR, merit, m2_borrow_pair(BK_MINOR_II_V_2BAR, style), prev_prev, next_slot);
            }
            if (!keep_db && cur->rel_root == 7 && next_r == 0 && dur_h >= 8u &&
                prev_clean_pair && (prev_slot->rel_root == 2 || prev_slot->rel_root == 5) &&
                (style == 3 || style == 4)) {
                int merit = style == 3 ? 32 : 30;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_EPIC_2BAR, merit, m2_borrow_pair(BK_EPIC_2BAR, style), prev_prev, next_slot);
            }
            if (style != 1 && !keep_db && prev_slot != NULL && prev_slot->rel_root == 5 &&
                cur->rel_root == 7 && next_r == 0 && dur_h >= 8u) {
                int merit = style >= 3 ? 31 : style == 0 ? 30 : 28;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_IV_TO_IV_FULL, merit, m2_after_iv(style, seed, i), prev_slot, next_slot);
            }
            if (i > 0u && cur->rel_root == 5 && next_r == 0 && dur_h >= 8u) {
                int merit = style == 4 ? 31 : style == 3 ? 29 : 27;
                M2BorrowSpanC split = {
                    (uint8_t)cur->rel_root, (uint8_t)cz_eff_bass(cur, key_root_pc), (uint8_t)cur->quality_id,
                    5u, (style == 4 || style == 1) ? QUAL_MIN69 : QUAL_MIN9
                };
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_IV_IV_SPLIT, merit, split, prev_slot, next_slot);
            }
            if (!keep_db && i > 0u && cur->rel_root == 7 && next_r == 0 && dur_h >= 8u && style != 1) {
                int merit = style == 3 ? 30 : style == 0 ? 28 : style == 4 ? 26 : 24;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_MIXOLYDIAN_BVII, merit, m2_single_chord(10, QUAL_ADD9), prev_slot, next_slot);
            }
            if (!keep_db && i > 0u && cur->rel_root == 2 && next_r == 7 &&
                style != 3 && !l2_has_iv(next_slot->quality_id, 2)) {
                int merit = (style == 1 || style == 4) ? 28 : style == 2 ? 26 : 24;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_SINGLE_II_HDIM, merit, m2_single_chord(2, QUAL_M7B5), prev_slot, next_slot);
            }
            if (!keep_db && i > 0u && cur->rel_root == 9 && prev_slot->rel_root != 2 &&
                (next_r == 7 || next_r == 10 || next_r == 0 || next_r == 5) && dur_h >= 8u &&
                m2_common_count(prev_slot->rel_root, prev_slot->quality_id, 8, QUAL_MAJ9, 3) >= 1) {
                int merit = style == 4 ? 28 : (style == 3 || style == 2) ? 26 : style == 1 ? 25 : 22;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_CLEAN_BVI, merit, m2_single_chord(8, QUAL_MAJ9), prev_slot, next_slot);
            }
            if (!keep_db && i > 0u && (cur->rel_root == 4 || cur->rel_root == 9) && next_r == 5 &&
                prev_slot->rel_root == 0 && dur_h >= 8u && style != 1) {
                int merit = style == 4 ? 27 : (style == 3 || style == 2) ? 25 : 22;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_CHROMATIC_BIII, merit, m2_single_chord(3, QUAL_MAJ9), prev_slot, next_slot);
            }
        } else {
            if (i > 0u && cur->rel_root == 5 && next_r != 8 && next_r != 2 && dur_h >= 6u) {
                if (style >= 3) {
                    m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                        i, BK_PARALLEL_IV_MAJ, 30, m2_single_chord(5, QUAL_MAJ9), prev_slot, next_slot);
                } else {
                    ChordQualityId q = (style == 1 || style == 2) ? QUAL_FULL_DOM13 : QUAL_DOM9;
                    m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                        i, BK_DORIAN_IV, style == 0 ? 31 : 30, m2_single_chord(5, q), prev_slot, next_slot);
                }
            }
            if (!keep_db && i > 0u && (cur->rel_root == 2 || cur->rel_root == 5) &&
                next_r == 7 && dur_h >= 8u) {
                int merit = (style == 4 || style == 1) ? 32 : style == 2 ? 28 : 25;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_NEAPOLITAN_BII, merit, m2_single_chord(1, QUAL_MAJ7_SH11), prev_slot, next_slot);
            }
            if (i > 0u && cur->rel_root == 0 && dur_h >= 6u && next_r != 8 && next_r != 2) {
                int merit = (style == 1 || style == 0) ? 28 : style == 2 ? 26 : style == 4 ? 25 : 22;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_DORIAN_TONIC_I69, merit, m2_single_chord(0, QUAL_MIN69), prev_slot, next_slot);
            }
            if (i > 0u && cur->rel_root == 0 && dur_h >= 8u && (style == 3 || style == 4) &&
                next_r != 3 && (prev_slot->rel_root == 7 || prev_slot->rel_root == 5 || (i + 1u == n && seam_mode < 0))) {
                int merit = style == 4 ? 27 : 23;
                m2_push_local_cand(cands, &cand_n, max_cands, style, is_minor, seed, key_root_pc,
                    i, BK_PICARDY_I_MAJ, merit, m2_single_chord(0, QUAL_MAJ9), prev_slot, next_slot);
            }
        }
    }

    m2_sort_local_cands(cands, cand_n);

    size_t pick_n = 0u;
    uint8_t chosen[16];
    size_t chosen_n = 0u;
    uint8_t used_slot[L2_MAX_SLOTS];
    memset(used_slot, 0, n);
    uint8_t source_mode = 0u;
    const int min_dist = n <= 3u ? 1 : 2;

    for (size_t k = 0; k < cand_n && pick_n < borrow_budget && pick_n < max_picks; ++k) {
        M2LocalCandC c = cands[k];
        uint8_t mode = local_mode[is_minor ? 1 : 0][c.kind];
        if (!mode || (source_mode && source_mode != mode)) continue;
        bool is_pair = m2_is_pair(c.kind);
        if (used_slot[c.idx] || protect_target[c.idx]) continue;
        if ((is_pair || c.kind == BK_IV_TO_IV_FULL) &&
            (c.idx == 0u || used_slot[c.idx - 1u] || protect_target[c.idx - 1u])) continue;

        bool close = false;
        for (size_t j = 0; j < chosen_n; ++j) {
            int d0 = (int)chosen[j] - (int)c.idx;
            if (d0 < 0) d0 = -d0;
            int d1 = is_pair ? ((int)chosen[j] - (int)(c.idx - 1u)) : min_dist;
            if (d1 < 0) d1 = -d1;
            if (d0 < min_dist || (is_pair && d1 < min_dist)) { close = true; break; }
        }
        if (close) continue;

        source_mode = mode;
        used_slot[c.idx] = 1u;
        if (is_pair) {
            used_slot[c.idx - 1u] = 1u;
            if (chosen_n < 16u) chosen[chosen_n++] = (uint8_t)(c.idx - 1u);
        }
        if (chosen_n < 16u) chosen[chosen_n++] = c.idx;
        out_picks[pick_n++] = m2_draw_local_gesture(cands, k, cand_n, local_mode[is_minor ? 1 : 0],
            m2_local_draw(seed, c.idx, BK_NONE, style, is_minor));
    }

    return pick_n;
}
`;
