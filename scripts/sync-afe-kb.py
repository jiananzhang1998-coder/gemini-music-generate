#!/usr/bin/env python3
"""Copy and verify the AFE knowledge base snapshot inside gemini-music-generate.

This keeps gemini-music-generate self-contained for local debugging while using
02_aurafow_tap_esp32s3/components/auraflow_engine/core as the upstream KB source.

Usage:
  python3 scripts/sync-afe-kb.py --sync /path/to/components/auraflow_engine/core
  python3 scripts/sync-afe-kb.py --check
  python3 scripts/sync-afe-kb.py --check /path/to/components/auraflow_engine/core
"""
from __future__ import annotations

import hashlib
import json
import re
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST_DIR = ROOT / "src" / "engine" / "kb" / "afe_source"
PROVENANCE_PATH = DEST_DIR / "kb_provenance.json"

VERBATIM_FILES: list[tuple[str, str, str]] = [
    # (local filename, relative path under auraflow_engine/core, license tier)
    ("chord_types.json", "data/src/iv/chord_types.json", "GPL-2.0-or-later (AFAS IV; do not embed into proprietary C)"),
    ("chord_vocab.json", "data/src/iv/chord_vocab.json", "GPL-2.0-or-later (AFAS IV; do not embed into proprietary C)"),
    ("progressions.json", "data/src/progressions/progressions.json", "Proprietary (AFE H44 compiled KB)"),
    ("scales.json", "data/src/scales/scales.json", "Proprietary (AFE P3-1 input scales)"),
    ("afe_groove_kb.json", "data/src/groove/afe_groove_kb.json", "Proprietary (AFE Groove Contracts KB)"),
]

C_SOURCE_FILES: list[tuple[str, str]] = [
    ("src/harmony/afe_h44_kb_scales.c", "Proprietary (AFE H44 37 scales)"),
    ("src/harmony/afe_h44_kb_tension.c", "Proprietary (AFE H44 tension rules)"),
    ("src/harmony/afe_h44_kb_chord_scales.c", "Proprietary (AFE H44 chord-scale resolver)"),
    ("src/harmony/afe_h44_kb_modes.c", "Proprietary (AFE H44 modal vamp table)"),
    ("src/harmony/afe_h44_kb_tonicization.c", "Proprietary (AFE H44 tonicization policies)"),
    ("src/harmony/afe_h44_kb_tsd.c", "Proprietary (AFE H44 dynamic TSD dictionary)"),
    ("src/harmony/afe_h44_harmony.c", "Proprietary (AFE H44 melody policy)"),
    ("src/render/afe_render_bass_anchor.c", "Proprietary (AFE H44 bass anchor resolver)"),
]

FNV_OFF = 0xCBF29CE484222325
FNV_PRIME = 0x100000001B3
MASK64 = (1 << 64) - 1


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def git_rev(path: Path) -> str | None:
    try:
        out = subprocess.check_output(
            ["git", "-C", str(path), "rev-parse", "HEAD"],
            stderr=subprocess.DEVNULL,
            text=True,
        )
        return out.strip()
    except Exception:
        return None


def chty_canonical_digest(doc: dict) -> int:
    """Exact match to core/data/codegen/gen_chty.py digest()."""
    h = FNV_OFF

    def feed(b: bytes) -> None:
        nonlocal h
        for x in b:
            h = ((h ^ x) * FNV_PRIME) & MASK64

    def push_str(s: str) -> None:
        feed(s.encode("utf-8") + b"\x00")

    feed(struct.pack("<H", doc["count"]))
    for e in doc["entries"]:
        push_str(e["name"])
        ivs = e["intervals"]
        feed(bytes([len(ivs)]))
        feed(struct.pack(f"{len(ivs)}b", *ivs))
        aliases = e["aliases"]
        feed(bytes([len(aliases)]))
        for a in aliases:
            push_str(a)
    return h


def parse_h44_scales_c(src: str) -> dict:
    m_maj = re.search(r"AFE_H44_MAJOR_SCALE\[7\]\s*=\s*\{([^}]+)\}", src)
    m_min = re.search(r"AFE_H44_NATURAL_MINOR\[7\]\s*=\s*\{([^}]+)\}", src)
    m_arr = re.search(r"static\s+const\s+scale_def_t\s+SCALES\[\]\s*=\s*\{(.*?)\};", src, re.S)
    if not (m_maj and m_min and m_arr):
        raise ValueError("Failed to parse afe_h44_kb_scales.c")

    major_scale = [int(x.strip()) for x in m_maj.group(1).split(",") if x.strip()]
    natural_minor = [int(x.strip()) for x in m_min.group(1).split(",") if x.strip()]
    entries = []
    for m in re.finditer(r'\{\s*"([^"]+)"\s*,\s*(\d+)\s*,\s*\{([^}]+)\}\s*\}', m_arr.group(1)):
        name = m.group(1)
        count = int(m.group(2))
        ivs = [int(x.strip()) for x in m.group(3).split(",") if x.strip()]
        if len(ivs) != count:
            raise ValueError(f"Scale {name}: count {count} != len {len(ivs)}")
        mask = 0
        for iv in ivs:
            mask |= 1 << (iv % 12)
        entries.append({"name": name, "intervals": ivs, "mask": mask})
    if len(entries) < 36:
        raise ValueError(f"Expected >= 36 H44 scales, got {len(entries)}")
    return {
        "schemaVersion": "h44_scales_v1",
        "source": "src/harmony/afe_h44_kb_scales.c",
        "majorScale": major_scale,
        "naturalMinorScale": natural_minor,
        "count": len(entries),
        "scales": entries,
    }


def _parse_int_list(raw: str) -> list[int]:
    return [int(x.strip()) for x in raw.split(",") if x.strip()]


def _parse_float_list(raw: str) -> list[float]:
    out = []
    for tok in raw.split(","):
        tok = tok.strip()
        if not tok:
            continue
        out.append(float(tok.rstrip("fF")))
    return out


def parse_h44_theory_rules(core: Path) -> dict:
    # 1. Tension rules from afe_h44_kb_tension.c
    tension_src = (core / "src/harmony/afe_h44_kb_tension.c").read_text(encoding="utf-8")
    cq_names = ["maj", "min", "maj7", "m7", "7", "m7b5", "dim7"]

    def parse_cq_table(var_name: str) -> dict[str, list[int]]:
        m = re.search(rf"{var_name}\[AFE_H44_CQ_COUNT\]\s*=\s*\{{(.*?)\n\}};", tension_src, re.S)
        if not m:
            raise ValueError(f"Missing {var_name} in afe_h44_kb_tension.c")
        rows = re.findall(r"\{\s*(\d+)\s*,\s*\{([^}]+)\}\s*\}", m.group(1))
        if len(rows) != len(cq_names):
            raise ValueError(f"{var_name}: expected {len(cq_names)} rows, got {len(rows)}")
        result: dict[str, list[int]] = {}
        for name, (n_str, iv_str) in zip(cq_names, rows):
            n = int(n_str)
            ivs = _parse_int_list(iv_str)[:n]
            result[name] = ivs
        return result

    acceptable = parse_cq_table("ACCEPTABLE")
    avoid = parse_cq_table("AVOID")

    # 2. Modes from afe_h44_kb_modes.c
    modes_src = (core / "src/harmony/afe_h44_kb_modes.c").read_text(encoding="utf-8")
    mode_names = ["ionian", "dorian", "phrygian", "lydian", "mixolydian", "aeolian", "locrian"]
    m_mode_iv = re.search(r"MODE_IV\[7\]\[7\]\s*=\s*\{(.*?)\n\};", modes_src, re.S)
    m_tonic_q = re.search(r"TONIC_Q\[7\]\s*=\s*\{([^}]+)\};", modes_src, re.S)
    m_char = re.search(r"CHARACTERISTIC\[7\]\s*=\s*\{(.*?)\n\};", modes_src, re.S)
    if not (m_mode_iv and m_tonic_q and m_char):
        raise ValueError("Failed to parse afe_h44_kb_modes.c")
    cq_enum_map = {
        "AFE_H44_CQ_MAJ": "maj",
        "AFE_H44_CQ_MIN": "min",
        "AFE_H44_CQ_MAJ7": "maj7",
        "AFE_H44_CQ_M7": "m7",
        "AFE_H44_CQ_DOM7": "7",
        "AFE_H44_CQ_M7B5": "m7b5",
        "AFE_H44_CQ_DIM7": "dim7",
    }
    mode_iv_rows = [_parse_int_list(r) for r in re.findall(r"\{([^}]+)\}", m_mode_iv.group(1))]
    tonic_qs = [cq_enum_map[tok.strip()] for tok in m_tonic_q.group(1).split(",") if tok.strip()]
    char_rows = re.findall(
        r'\{\s*(\d+)\s*,\s*(AFE_H44_CQ_\w+)\s*,\s*"([^"]+)"\s*,\s*(\d+)\s*,\s*(true|false)\s*\}',
        m_char.group(1),
    )
    if not (len(mode_iv_rows) == 7 and len(tonic_qs) == 7 and len(char_rows) == 7):
        raise ValueError("Expected 7 church modes in afe_h44_kb_modes.c")
    church_modes = {}
    for idx, mname in enumerate(mode_names):
        c_idx, c_q, c_lbl, c_deg, c_flat = char_rows[idx]
        church_modes[mname] = {
            "intervals": mode_iv_rows[idx],
            "tonicQuality": tonic_qs[idx],
            "characteristic": {
                "scaleIndex": int(c_idx),
                "quality": cq_enum_map[c_q],
                "label": c_lbl,
                "degree": int(c_deg),
                "flat": c_flat == "true",
            },
        }

    # 3. Tonicization policies from afe_h44_kb_tonicization.c
    ton_src = (core / "src/harmony/afe_h44_kb_tonicization.c").read_text(encoding="utf-8")
    styles = ["POP", "JAZZ", "RNB", "BLUES", "LOFI", "ACG"]
    probs = _parse_float_list(re.search(r"TONICIZE_PROB\[AFE_H44_HS_COUNT\]\s*=\s*\{([^}]+)\}", ton_src).group(1))
    maxs = _parse_int_list(re.search(r"TONICIZE_MAX\[AFE_H44_HS_COUNT\]\s*=\s*\{([^}]+)\}", ton_src).group(1))
    pw_block = re.search(r"PLACEMENT_W\[AFE_H44_HS_COUNT\]\[5\]\s*=\s*\{(.*?)\n\};", ton_src, re.S).group(1)
    pws = [_parse_float_list(r) for r in re.findall(r"\{([^}]+)\}", pw_block)]
    bs_block = re.search(r"BORROW_SOURCE\[AFE_H44_HS_COUNT\]\s*=\s*\{(.*?)\n\};", ton_src, re.S).group(1)
    bs_enum_map = {
        "AFE_H44_BSN_AEOLIAN": "aeolian",
        "AFE_H44_BSN_DORIAN": "dorian",
        "AFE_H44_BSN_MIXOLYDIAN": "mixolydian",
        "AFE_H44_BSN_PHRYGIAN": "phrygian",
    }
    bs_vals = [bs_enum_map[m] for m in re.findall(r"AFE_H44_BSN_\w+", bs_block)]

    def parse_str_pair_table(var_name: str) -> dict[str, dict[str, str]]:
        blk = re.search(rf"{var_name}\[4\]\[2\]\s*=\s*\{{(.*?)\n\}};", ton_src, re.S).group(1)
        pairs = re.findall(r'\{\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\}', blk)
        names = ["aeolian", "dorian", "mixolydian", "phrygian"]
        return {names[i]: {"majorTarget": pairs[i][0], "minorTarget": pairs[i][1]} for i in range(4)}

    tonicization = {
        "byStyle": {
            styles[i]: {
                "prob": probs[i],
                "maxPerSong": maxs[i],
                "placementWeights": {
                    "light": pws[i][1],
                    "approach": pws[i][2],
                    "iiv_split": pws[i][3],
                    "full_2bar": pws[i][4],
                },
                "borrowSource": bs_vals[i],
            }
            for i in range(len(styles))
        },
        "vTypeFor": parse_str_pair_table("V_TYPE"),
        "iiTypeFor": parse_str_pair_table("II_TYPE"),
    }

    # 4. Dynamic TSD dictionary from afe_h44_kb_tsd.c
    tsd_src = (core / "src/harmony/afe_h44_kb_tsd.c").read_text(encoding="utf-8")
    rt_map = {
        "AFE_H44_RT_MAJOR_TARGET": "major_target",
        "AFE_H44_RT_MINOR_TARGET": "minor_target",
        "AFE_H44_RT_DECEPTIVE": "deceptive",
        "AFE_H44_RT_DEFAULT": "default",
    }
    dynamic_tsd: dict[str, dict[str, list[dict]]] = {}
    for style in ["POP", "LOFI", "RNB", "JAZZ", "BLUES"]:
        dynamic_tsd[style] = {}
        for func in ["T", "S", "D"]:
            m = re.search(rf"static\s+const\s+afe_h44_tsd_rule_t\s+{style}_{func}\[\]\s*=\s*\{{(.*?)\n\}};", tsd_src, re.S)
            if not m:
                raise ValueError(f"Missing {style}_{func} in afe_h44_kb_tsd.c")
            rules = []
            for rm in re.finditer(
                r"\{\s*(AFE_H44_RT_\w+)\s*,\s*\{\s*\{([^}]+)\}\s*,\s*\{([^}]+)\}\s*,\s*\{([^}]+)\}\s*\}\s*,\s*\{([^}]+)\}\s*,\s*([^}\s]+)\s*\}",
                m.group(1),
            ):
                target = rt_map[rm.group(1)]
                counts = _parse_int_list(rm.group(5))
                levels = []
                for idx, raw_lvl in enumerate([rm.group(2), rm.group(3), rm.group(4)]):
                    items = re.findall(r'"([^"]+)"', raw_lvl)[: counts[idx]]
                    levels.append(items)
                tp_raw = rm.group(6)
                tritone_prob = None if tp_raw == "NOPROB" else float(tp_raw.rstrip("fF"))
                rules.append({"target": target, "levels": levels, "tritoneProb": tritone_prob})
            dynamic_tsd[style][func] = rules

    # 5. Melody policy by style from afe_h44_harmony.c
    harm_src = (core / "src/harmony/afe_h44_harmony.c").read_text(encoding="utf-8")
    m_mp = re.search(r"afe_h44_melody_policy_for_style\([^)]*\)\s*\{(.*?)\n\}", harm_src, re.S)
    if not m_mp:
        raise ValueError("Missing afe_h44_melody_policy_for_style in afe_h44_harmony.c")
    mp_body = m_mp.group(1)
    mp_fields = [
        "avoidPassingMax",
        "avoidRepeatMax",
        "approachOffbeatMax",
        "approachStrongMax",
        "clashStrongMax",
        "clashWeakMax",
        "suspensionResolveMax",
        "unlicensedCarryMax",
    ]
    def _mp_obj(nums: list[int]) -> dict[str, int]:
        return dict(zip(mp_fields, nums))

    mp_pop = _parse_int_list(re.search(r"pop\s*=\s*\{([^}]+)\}", mp_body).group(1))
    mp_lofi_rnb = _parse_int_list(re.search(r"AFE_H44_STYLE_RNB:.*?\{([^}]+)\}", mp_body, re.S).group(1))
    mp_jazz = _parse_int_list(re.search(r"AFE_H44_STYLE_JAZZ:.*?\{([^}]+)\}", mp_body, re.S).group(1))
    mp_acg = _parse_int_list(re.search(r"AFE_H44_STYLE_ACG:.*?\{([^}]+)\}", mp_body, re.S).group(1))
    melody_policy = {
        "POP": _mp_obj(mp_pop),
        "LOFI": _mp_obj(mp_lofi_rnb),
        "RNB": _mp_obj(mp_lofi_rnb),
        "JAZZ": _mp_obj(mp_jazz),
        "ACG": _mp_obj(mp_acg),
    }

    return {
        "schemaVersion": "h44_theory_rules_v1",
        "sources": [
            "src/harmony/afe_h44_kb_tension.c",
            "src/harmony/afe_h44_kb_modes.c",
            "src/harmony/afe_h44_kb_tonicization.c",
            "src/harmony/afe_h44_kb_tsd.c",
            "src/harmony/afe_h44_harmony.c",
        ],
        "narrowQualities": cq_names,
        "tension": {
            "acceptable": acceptable,
            "avoid": avoid,
            "sus4AvoidsMajorThird": True,
        },
        "churchModes": church_modes,
        "tonicization": tonicization,
        "dynamicTsd": dynamic_tsd,
        "melodyPolicyFortieths": melody_policy,
    }


def write_json_canonical(path: Path, obj: dict) -> bytes:
    raw = (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    path.write_bytes(raw)
    return raw


def sync_from(core: Path) -> None:
    if not (core / "data/src/iv/chord_types.json").is_file():
        raise SystemExit(f"Invalid auraflow_engine/core path: {core}")

    DEST_DIR.mkdir(parents=True, exist_ok=True)
    files_meta: dict[str, dict] = {}

    for local_name, rel_src, tier in VERBATIM_FILES:
        src_path = core / rel_src
        raw = src_path.read_bytes()
        (DEST_DIR / local_name).write_bytes(raw)
        files_meta[local_name] = {
            "sourcePath": rel_src,
            "kind": "verbatim",
            "licenseTier": tier,
            "bytes": len(raw),
            "sha256": sha256_bytes(raw),
        }

    scales_doc = parse_h44_scales_c((core / "src/harmony/afe_h44_kb_scales.c").read_text(encoding="utf-8"))
    scales_raw = write_json_canonical(DEST_DIR / "h44_scales.json", scales_doc)
    files_meta["h44_scales.json"] = {
        "sourcePath": "src/harmony/afe_h44_kb_scales.c",
        "kind": "extracted",
        "licenseTier": "Proprietary (AFE H44 37 scales)",
        "bytes": len(scales_raw),
        "sha256": sha256_bytes(scales_raw),
        "sourceSha256": sha256_bytes((core / "src/harmony/afe_h44_kb_scales.c").read_bytes()),
    }

    theory_doc = parse_h44_theory_rules(core)
    theory_raw = write_json_canonical(DEST_DIR / "h44_theory_rules.json", theory_doc)
    files_meta["h44_theory_rules.json"] = {
        "sourcePath": "src/harmony/afe_h44_kb_{tension,modes,tonicization,tsd}.c + afe_h44_harmony.c",
        "kind": "extracted",
        "licenseTier": "Proprietary (AFE H44 theory rules)",
        "bytes": len(theory_raw),
        "sha256": sha256_bytes(theory_raw),
    }

    c_sources_meta = {}
    for rel_src, tier in C_SOURCE_FILES:
        raw = (core / rel_src).read_bytes()
        c_sources_meta[rel_src] = {"licenseTier": tier, "bytes": len(raw), "sha256": sha256_bytes(raw)}

    chty_doc = json.loads((DEST_DIR / "chord_types.json").read_text(encoding="utf-8"))
    progs_doc = json.loads((DEST_DIR / "progressions.json").read_text(encoding="utf-8"))
    vocab_doc = json.loads((DEST_DIR / "chord_vocab.json").read_text(encoding="utf-8"))

    engine_root = core.parent
    fw_root = engine_root.parent.parent if engine_root.parent.name == "components" else None

    provenance = {
        "schemaVersion": 1,
        "upstream": {
            "engineRepo": "02_aurafow_tap_esp32s3/components/auraflow_engine",
            "engineCommit": git_rev(engine_root),
            "firmwareCommit": git_rev(fw_root) if fw_root and (fw_root / ".git").exists() else None,
        },
        "digests": {
            "chtyCanonicalFnv1a64": f"0x{chty_canonical_digest(chty_doc):016x}",
        },
        "counts": {
            "chtyChordTypes": chty_doc["count"],
            "chtyAliases": chty_doc["aliasTotal"],
            "chordVocabDefs": vocab_doc["defCount"],
            "h44Progressions": len(progs_doc["prototypes"]),
            "h44Scales": scales_doc["count"],
            "sandboxScales": len(json.loads((DEST_DIR / "scales.json").read_text(encoding="utf-8"))["scales"]),
        },
        "files": files_meta,
        "upstreamCSources": c_sources_meta,
    }
    write_json_canonical(PROVENANCE_PATH, provenance)
    print(
        f"Synced AFE KB -> {DEST_DIR.relative_to(ROOT)} | "
        f"CHTY={chty_doc['count']} ({provenance['digests']['chtyCanonicalFnv1a64']}), "
        f"H44={len(progs_doc['prototypes'])}, Scales={scales_doc['count']}, Vocab={vocab_doc['defCount']}"
    )


def check_local(core: Path | None = None) -> None:
    if not PROVENANCE_PATH.is_file():
        raise SystemExit(f"Missing {PROVENANCE_PATH}; run --sync first")
    prov = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))

    # 1. Verify every local file hash matches provenance
    for local_name, meta in prov["files"].items():
        p = DEST_DIR / local_name
        if not p.is_file():
            raise SystemExit(f"FAIL: missing local KB file {p}")
        actual = sha256_bytes(p.read_bytes())
        if actual != meta["sha256"]:
            raise SystemExit(f"FAIL: {local_name} sha256 mismatch ({actual} != {meta['sha256']})")

    # 2. Verify CHTY canonical digest and structural integrity
    chty_doc = json.loads((DEST_DIR / "chord_types.json").read_text(encoding="utf-8"))
    dg = f"0x{chty_canonical_digest(chty_doc):016x}"
    if dg != prov["digests"]["chtyCanonicalFnv1a64"]:
        raise SystemExit(f"FAIL: CHTY digest mismatch ({dg} != {prov['digests']['chtyCanonicalFnv1a64']})")
    chty_names = {e["name"] for e in chty_doc["entries"]}

    # 3. Verify all 67 progressions reference valid CHTY types & valid 37 scales & sum to lengthBars*4
    scales_doc = json.loads((DEST_DIR / "h44_scales.json").read_text(encoding="utf-8"))
    scale_names = {s["name"] for s in scales_doc["scales"]}
    progs_doc = json.loads((DEST_DIR / "progressions.json").read_text(encoding="utf-8"))
    for proto in progs_doc["prototypes"]:
        total_beats = 0.0
        for idx, slot in enumerate(proto["slots"]):
            if slot["type"] not in chty_names:
                raise SystemExit(f"FAIL: {proto['id']} slot {idx} unknown CHTY type {slot['type']}")
            fs = slot.get("forcedScale")
            if fs and fs not in scale_names:
                raise SystemExit(f"FAIL: {proto['id']} slot {idx} unknown H44 scale {fs}")
            total_beats += float(slot.get("beats", 4))
        if abs(total_beats - proto["lengthBars"] * 4) > 1e-6:
            raise SystemExit(f"FAIL: {proto['id']} beats {total_beats} != {proto['lengthBars'] * 4}")

    # 4. Optional upstream byte-for-byte comparison
    if core is not None:
        for local_name, rel_src, _ in VERBATIM_FILES:
            up_sha = sha256_bytes((core / rel_src).read_bytes())
            if up_sha != prov["files"][local_name]["sha256"]:
                raise SystemExit(f"DRIFT: {local_name} differs from upstream {core / rel_src}")
        re_scales = parse_h44_scales_c((core / "src/harmony/afe_h44_kb_scales.c").read_text(encoding="utf-8"))
        if re_scales != scales_doc:
            raise SystemExit("DRIFT: h44_scales.json differs from upstream afe_h44_kb_scales.c")
        re_theory = parse_h44_theory_rules(core)
        local_theory = json.loads((DEST_DIR / "h44_theory_rules.json").read_text(encoding="utf-8"))
        if re_theory != local_theory:
            raise SystemExit("DRIFT: h44_theory_rules.json differs from upstream afe_h44_kb_*.c")

    suffix = " + upstream parity" if core is not None else " (offline self-contained)"
    print(
        f"AFE KB CHECK PASS{suffix}: "
        f"CHTY={len(chty_names)} ({dg}), H44={len(progs_doc['prototypes'])}, "
        f"Scales={len(scale_names)}, files={len(prov['files'])}"
    )


def main(argv: list[str]) -> int:
    if not argv or argv[0] not in ("--sync", "--check"):
        print("Usage: sync-afe-kb.py --sync <core_dir> | --check [<core_dir>]", file=sys.stderr)
        return 2
    if argv[0] == "--sync":
        if len(argv) < 2:
            raise SystemExit("--sync requires path to components/auraflow_engine/core")
        sync_from(Path(argv[1]).resolve())
        check_local(Path(argv[1]).resolve())
        return 0
    core = Path(argv[1]).resolve() if len(argv) >= 2 else None
    check_local(core)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
