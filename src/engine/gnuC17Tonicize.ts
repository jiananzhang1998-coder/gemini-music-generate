// 1:1 GNU C17 mirror of tonicizePlanner.ts (zero malloc, zero bare double, < 2 KiB stack).
export const tonicizePlannerSource = `
enum {
    TON_ACT_KEEP = 0,
    TON_ACT_MINOR_CAD_WHOLE = 1,
    TON_ACT_MINOR_CAD_DELAYED = 2,
    TON_ACT_WHOLE_V = 3,
    TON_ACT_BACK_HALF_V = 4,
    TON_ACT_II_V = 5,
    TON_ACT_SUB_V_WHOLE = 6,
    TON_ACT_SUB_V_BACK_HALF = 7
};

typedef struct {
    uint8_t idx;
    uint8_t target_idx;
    uint8_t action;
    uint8_t dom_root;
    uint8_t dom_bass;
    uint8_t dom_quality;
    uint16_t dom_scale;
    bool use_1st_inv;
    bool is_home_target;
    bool sync_anticipate;
    int16_t score;
} M1PickC;

static inline void m1_sort_picks(M1PickC *arr, size_t cnt) {
    for (size_t i = 1; i < cnt; ++i) {
        M1PickC cur = arr[i];
        size_t j = i;
        while (j > 0 && (arr[j - 1].score < cur.score ||
                         (arr[j - 1].score == cur.score && arr[j - 1].idx > cur.idx))) {
            arr[j] = arr[j - 1];
            --j;
        }
        arr[j] = cur;
    }
}

static inline void m1_consider_action(
    M1PickC *best, bool *has_best,
    uint32_t seed, int style, int t_degree, int target_merit, bool natural_fifth, int min_accept,
    uint8_t idx, uint8_t target_idx, uint8_t act,
    uint8_t d_root, uint8_t d_bass, ChordQualityId d_qual, uint16_t d_scale,
    bool used_1st, bool is_home_target, int base_bonus, int vl_score, bool sync) {

    int act_merit = target_merit + base_bonus + vl_score + (natural_fifth ? 6 : 0);
    if (act_merit < min_accept) return;
    uint32_t h = m2_mix_hash32(seed, (uint32_t)(idx * 29u + act), (uint32_t)(style * 19 + t_degree));
    int jitter = (int)(((h >> 24) * 12u) >> 8);
    int16_t total_score = (int16_t)(act_merit * 2 + jitter);
    if (!*has_best || total_score > best->score) {
        *best = (M1PickC){
            idx, target_idx, act, d_root, d_bass, (uint8_t)d_qual, d_scale,
            used_1st, is_home_target, sync, total_score
        };
        *has_best = true;
    }
}

static inline size_t m1_plan_tonicizations_c(
    const ChordArray *base, size_t n, const CleanZoneAnalysisC *cz,
    const uint8_t *touched, const uint8_t *split_borrow,
    const uint16_t *beat_ends_h, const uint8_t *protect_target,
    int style, bool is_minor, uint32_t seed, int key_root_pc,
    size_t ton_budget, int total_bars,
    int seam_mode, uint16_t seam_last_bar_h, bool rhythmic_displacement,
    M1PickC *out_picks, size_t max_picks) {

    if (n == 0u || ton_budget == 0u) return 0u;

    M1PickC cands[L2_MAX_SLOTS];
    size_t cand_n = 0u;

    for (size_t i = 0; i < n; ++i) {
        const ChordSpec *cur = &base->items[i];
        bool cur_has_borrow = touched[i] != 0u;
        bool cur_can_split = split_borrow[i] != 0u;
        if (protect_target[i] || (cur_has_borrow ? !cur_can_split : cur->category != CAT_DIATONIC)) continue;

        size_t t_idx = (i + 1u) % n;
        const ChordSpec *tgt = &base->items[t_idx];
        int cur_degree = l2_degree(cur);
        int t_root = tgt->rel_root;
        ChordQualityId t_qual = tgt->quality_id;
        bool t_minor = l2_is_minor_quality(t_qual);
        bool is_minor_cad = is_minor && cur_degree == 7 && t_root == (int)cur->modal_shift && t_minor && !cur_has_borrow;

        if (i > 0u && touched[i - 1u] && !(split_borrow[i - 1u] && is_minor_cad)) continue;
        int source_root = cur->rel_root;
        int source_bass = cz_eff_bass(cur, key_root_pc);
        ChordQualityId source_qual = cur->quality_id;
        if (source_bass != source_root) continue;

        uint16_t dur_h = l2_duration_h(beat_ends_h, i);
        uint8_t z = cz->zones[i];
        bool zone_ok = z == CLEAN_ZONE_CLEAN || (cz->tier == PURITY_PURE_CLEAN && z == CLEAN_ZONE_ANCHOR && dur_h >= 8u);
        if (!zone_ok) continue;
        if (i == 0u && dur_h < 6u) continue;
        if ((seam_mode >= 0 ? (beat_ends_h[i] > seam_last_bar_h) : (i + 1u == n)) && (seam_mode >= 0 || n > 3u)) continue;
        if (seam_mode == SEAM_BUILDUP && beat_ends_h[i] >= seam_last_bar_h) continue;

        bool crossing = cur->modal_shift != tgt->modal_shift;
        if (t_root == source_root && !crossing) continue;
        if (cz->zones[t_idx] == CLEAN_ZONE_FROZEN && !touched[t_idx]) continue;
        if (quality_is_dim(t_qual)) continue;
        if (cz_eff_bass(tgt, key_root_pc) != t_root) continue;

        int t_degree = pc12(t_root - (int)tgt->modal_shift);
        bool t_is_sus = !l2_has_iv(t_qual, 3) && !l2_has_iv(t_qual, 4);
        bool t_is_dom = quality_has_dom7(t_qual);
        bool is_home_target = t_degree == 0 && t_minor == is_minor;
        bool natural_fifth = source_root == (t_root + 7) % 12;

        if (is_minor_cad) {
            if (i == 0u || dur_h < 8u) continue;
            bool cur_is_min = l2_is_minor_quality(cur->quality_id);
            bool cur_is_sus = quality_has_dom7_sus(cur->quality_id);
            if (!cur_is_min && !cur_is_sus) continue;
            if (cur_is_sus) {
                if (style == 0) continue;
                if (l2_duration_h(beat_ends_h, t_idx) < 8u ||
                    l2_duration_h(beat_ends_h, i - 1u) < 8u) continue;
            }
            ChordQualityId dq; uint16_t dsc; bool inv;
            l2_style_dom(style, true, false, true, &dq, &dsc, &inv);
            uint32_t h = m2_mix_hash32(seed, (uint32_t)(i * 29u + (cur_is_sus ? 2u : 1u)), (uint32_t)(style * 19 + 7));
            int jitter = (int)(((h >> 24) * 12u) >> 8);
            int base_sc = cur_is_min ? 46 : 36;
            cands[cand_n++] = (M1PickC){
                (uint8_t)i, (uint8_t)t_idx,
                (uint8_t)(cur_is_sus ? TON_ACT_MINOR_CAD_DELAYED : TON_ACT_MINOR_CAD_WHOLE),
                (uint8_t)source_root, (uint8_t)source_bass, (uint8_t)dq, dsc,
                false, true, false, (int16_t)(base_sc * 2 + jitter)
            };
            continue;
        }

        if (!cur_has_borrow && quality_has_dom7(cur->quality_id) && (cur->rel_root + 5) % 12 == t_root) continue;

        int target_merit = 14;
        if (!is_minor) {
            if (t_degree == 9) target_merit = 22;
            else if (t_degree == 5) target_merit = 22;
            else if (t_degree == 2) target_merit = 21;
            else if (t_degree == 7) target_merit = 20;
            else if (t_degree == 0 && cur_degree != 7) target_merit = 17;
            else if (t_degree == 4) target_merit = 15;
        } else {
            if (t_degree == 5) target_merit = 23;
            else if (t_degree == 3) target_merit = 21;
            else if (t_degree == 7) target_merit = 19;
            else if (t_degree == 8) target_merit = 19;
            else if (t_degree == 0 && cur_degree != 7) target_merit = 18;
            else if (t_degree == 10) target_merit = 15;
        }
        if (crossing) target_merit += 14;
        else if (touched[t_idx] ||
                 (t_idx + 1u < n && protect_target[t_idx] && touched[t_idx + 1u])) target_merit += 8;
        else if (cur_can_split) target_merit += 5;
        if (tgt->modal_shift != 0u && t_degree == 0) target_merit += 6;
        if (t_is_sus) target_merit -= 6;
        if (beat_ends_h[i] % 32u == 0u && i + 1u < n) {
            if (style == 1) target_merit += 5;
            else if (style == 2) target_merit += 3;
            else if (style == 0) target_merit -= 5;
        }

        bool is_ps = i > 0u && (beat_ends_h[i - 1u] % 32u == 0u);
        bool is_cl = l2_is_cadence_landing(base, i, is_minor);
        bool is_b4_anchor = total_bars >= 8 && beat_ends_h[i] == 32u && (cur_degree == 9 || cur_degree == 0);
        bool prot_full =
            cur_can_split || crossing || i == 0u || cz->tier == PURITY_SEMI_CLEAN ||
            is_ps || is_cl || is_b4_anchor || (cur->modal_shift != 0u && cur_degree == 0);

        bool adj_split =
            (i > 0u && l2_duration_h(beat_ends_h, i - 1u) < 8u) ||
            (i + 1u < n && l2_duration_h(beat_ends_h, i + 1u) < 8u);

        ChordQualityId dv_q, ds_q;
        uint16_t dv_sc, ds_sc;
        bool dv_inv, ds_inv;
        l2_style_dom(style, t_minor, false, is_minor, &dv_q, &dv_sc, &dv_inv);
        l2_style_dom(style, t_minor, true, is_minor, &ds_q, &ds_sc, &ds_inv);

        int v_root = (t_root + 7) % 12;
        int sub_root = (t_root + 1) % 12;
        bool already_v = source_root == v_root && quality_has_dom7(cur->quality_id);
        bool already_sub = source_root == sub_root && quality_has_dom7(cur->quality_id);
        bool allow_1st_base = dv_inv && !t_is_sus;

        int prev_r = i > 0u ? base->items[i - 1u].rel_root : -1;
        int prev_b = i > 0u ? cz_eff_bass(&base->items[i - 1u], key_root_pc) : -1;
        ChordQualityId prev_q = i > 0u ? base->items[i - 1u].quality_id : QUAL_MAJ;

        M1PickC best_act = {0};
        bool has_best = false;
        int min_accept = crossing ? 20 : 28;

        /* Action 3: WHOLE_V */
        if (!prot_full && !cur_can_split && !already_v && (natural_fifth || dur_h < 6u)) {
            bool u1 = l2_allows_1st_inv_bass(allow_1st_base, v_root, true, prev_b, source_bass);
            int d_bass = u1 ? (v_root + 4) % 12 : v_root;
            bool ok = true;
            int vl = 4;
            if (i > 0u) {
                int gap = m2_pc_dist(prev_b, d_bass);
                if (v_root == prev_r || (gap == 6 && style != 1)) ok = false;
                int shared = m2_common_count(prev_r, prev_q, v_root, dv_q, 3);
                vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
            }
            if (ok) {
                int bonus = style == 0 ? 7 : style >= 3 ? 5 : style == 2 ? 3 : 2;
                m1_consider_action(&best_act, &has_best, seed, style, t_degree, target_merit, natural_fifth, min_accept,
                    (uint8_t)i, (uint8_t)t_idx, TON_ACT_WHOLE_V, (uint8_t)v_root, (uint8_t)d_bass,
                    dv_q, dv_sc, u1, is_home_target, bonus, vl, false);
            }
        }

        /* Action 4: BACK_HALF_V */
        if (dur_h >= 6u && !already_v && (!adj_split || style == 1)) {
            bool u1 = l2_allows_1st_inv_bass(allow_1st_base, v_root, true, source_bass, -1);
            int d_bass = u1 ? (v_root + 4) % 12 : v_root;
            int gap = m2_pc_dist(source_bass, d_bass);
            int shared = m2_common_count(source_root, source_qual, v_root, dv_q, 3);
            bool sus_ok = !t_is_sus || style == 1 || natural_fifth || shared >= 2;
            bool lofi_smooth_ok = style != 0 || crossing || shared >= 2 || gap <= 2;
            if (source_bass != d_bass && gap != 6 && (crossing || shared > 0) && sus_ok && lofi_smooth_ok) {
                int vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
                int bonus = style == 0 ? (is_minor ? -5 : -2) : style >= 3 ? (is_minor ? -1 : 1) : 2;
                uint32_t sh = m2_mix_hash32(seed, (uint32_t)(i * 41u + 4u), (uint32_t)(style * 13 + 1));
                bool sync = !cur_can_split && rhythmic_displacement && (style == 1 || style == 2) &&
                            dur_h == 8u && ((sh >> 20) & 3u) == 0u;
                m1_consider_action(&best_act, &has_best, seed, style, t_degree, target_merit, natural_fifth, min_accept,
                    (uint8_t)i, (uint8_t)t_idx, TON_ACT_BACK_HALF_V, (uint8_t)v_root, (uint8_t)d_bass,
                    dv_q, dv_sc, u1, is_home_target, bonus, vl, sync);
            }
        }

        /* Action 5: II_V */
        if (!prot_full && !cur_can_split && !already_v && !is_home_target && !t_is_sus &&
            style != 0 && dur_h >= 8u && i > 0u && (!adj_split || style == 1)) {
            int ii_root = (t_root + 2) % 12;
            int d_down = pc12(prev_b - ii_root);
            bool bass_ok = style == 1
                ? d_down != 6
                : d_down == 1 || d_down == 2 ||
                  (style == 2 && (d_down == 10 || d_down == 11 || (ii_root == source_root && d_down != 6)));
            if (ii_root != prev_r && bass_ok) {
                ChordQualityId ii_q = t_minor ? QUAL_M7B5 : QUAL_MIN7;
                int shared = m2_common_count(prev_r, prev_q, ii_root, ii_q, 3);
                bool u1 = l2_allows_1st_inv_bass(allow_1st_base, v_root, true, ii_root, -1);
                int d_bass = u1 ? (v_root + 4) % 12 : v_root;
                int vl = shared * 3 + (d_down <= 2 ? 4 : 2);
                int bonus = style == 2 ? 6 : style == 1 ? 5 : style == 4 ? 2 : 1;
                m1_consider_action(&best_act, &has_best, seed, style, t_degree, target_merit, natural_fifth, min_accept,
                    (uint8_t)i, (uint8_t)t_idx, TON_ACT_II_V, (uint8_t)v_root, (uint8_t)d_bass,
                    dv_q, dv_sc, u1, is_home_target, bonus, vl, false);
            }
        }

        /* Action 6 & 7: SUB_V */
        if ((style == 1 || style == 2) && !cur_can_split && !already_sub && !t_is_dom && !t_is_sus) {
            if (!prot_full && (natural_fifth || dur_h < 6u)) {
                bool ok = true;
                int vl = 4;
                if (i > 0u) {
                    int gap = m2_pc_dist(prev_b, sub_root);
                    if (sub_root == prev_r || (gap == 6 && style != 1)) ok = false;
                    int shared = m2_common_count(prev_r, prev_q, sub_root, ds_q, 3);
                    vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
                }
                if (ok) {
                    int bonus = style == 1 ? 4 : 2;
                    m1_consider_action(&best_act, &has_best, seed, style, t_degree, target_merit, natural_fifth, min_accept,
                        (uint8_t)i, (uint8_t)t_idx, TON_ACT_SUB_V_WHOLE, (uint8_t)sub_root, (uint8_t)sub_root,
                        ds_q, ds_sc, false, is_home_target, bonus, vl, false);
                }
            } else if (dur_h >= 6u && (!adj_split || style == 1)) {
                int gap = m2_pc_dist(source_bass, sub_root);
                int shared = m2_common_count(source_root, source_qual, sub_root, ds_q, 3);
                if (source_bass != sub_root && gap != 6 && (crossing || shared > 0)) {
                    int vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
                    int bonus = style == 1 ? 4 : 2;
                    uint32_t sh = m2_mix_hash32(seed, (uint32_t)(i * 41u + 7u), (uint32_t)(style * 13 + 2));
                    bool sync = rhythmic_displacement && dur_h == 8u && ((sh >> 20) & 1u) == 0u;
                    m1_consider_action(&best_act, &has_best, seed, style, t_degree, target_merit, natural_fifth, min_accept,
                        (uint8_t)i, (uint8_t)t_idx, TON_ACT_SUB_V_BACK_HALF, (uint8_t)sub_root, (uint8_t)sub_root,
                        ds_q, ds_sc, false, is_home_target, bonus, vl, sync);
                }
            }
        }

        if (has_best) cands[cand_n++] = best_act;
    }

    m1_sort_picks(cands, cand_n);

    size_t pick_n = 0u;
    uint8_t chosen[16];
    size_t chosen_n = 0u;
    const int min_dist = n <= 3u ? 1 : 2;

    for (size_t k = 0; k < cand_n && pick_n < ton_budget && pick_n < max_picks; ++k) {
        M1PickC c = cands[k];
        bool close = false;
        for (size_t j = 0; j < chosen_n; ++j) {
            int d = (int)chosen[j] - (int)c.idx;
            if (d < 0) d = -d;
            if (d < min_dist) { close = true; break; }
        }
        if (close) continue;

        bool is_split =
            c.action == TON_ACT_MINOR_CAD_DELAYED ||
            c.action == TON_ACT_BACK_HALF_V ||
            c.action == TON_ACT_II_V ||
            c.action == TON_ACT_SUB_V_BACK_HALF;
        if (is_split && style != 1) {
            bool conflict = false;
            for (size_t j = 0; j < pick_n; ++j) {
                M1PickC p = out_picks[j];
                bool p_split =
                    p.action == TON_ACT_MINOR_CAD_DELAYED ||
                    p.action == TON_ACT_BACK_HALF_V ||
                    p.action == TON_ACT_II_V ||
                    p.action == TON_ACT_SUB_V_BACK_HALF;
                int d = (int)p.idx - (int)c.idx;
                if (d < 0) d = -d;
                if (p_split && d <= 1) { conflict = true; break; }
            }
            if (conflict) continue;
        }

        if (chosen_n < 16u) chosen[chosen_n++] = c.idx;
        out_picks[pick_n++] = c;
    }

    return pick_n;
}
`;
