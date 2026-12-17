#!/usr/bin/env python3
"""Build repaired v2 DREAM SAM5504 (GMBK5X128) full SoundFont 2 (.sf2) + Web Audition v2 banks.

Fixes ALL 4 reverse-engineering defects of the legacy extractor directly from the unencrypted BIN:
  1. Pure-BIN Drumset binary table parser (NO .XDD dependency!): extracts all 10 drumsets,
     key ranges, key-to-instrument pointers, multi-layer drum splits, and exclusive choke groups.
  2. Exact Q10 hardware playback rate (tag 0xE0/0xF0 + LE16 / 1024 * 48000 Hz) for ALL fixed-pitch
     drums (Mondo Kick 20.25kHz, Gated Snare/Elec Bd 44.1kHz, Room/Elec/Std/808 Toms, Surdo 17.7kHz,
     Brush 26-34kHz, Concert Bass Drum 2-layer 20.9k+14.4kHz) + keyboard-tracked Timpani (0x80).
  3. Exact exclusive loopEnd seam selection (eliminating the +1 guard-sample buzz on PC 33/32/35/0/4/5).
  4. Real Envelope1 Attack/Decay/Sustain/Release mapping (no hardcoded 0.35s release!),
     Envelope2 dynamic VCF lowpass envelope (fixing Synth Bass 1 sawtooth & Bass-J-GM-1),
     Filter Resonance (Q), fvel velocity filter endpoints, and merged mixer + amp volume.

Outputs:
  - /Users/mynority/vibe_coding/samvs/03_sound_development/sound_banks/GMBK5X128/derived/GMBK5X128_v2_fixed.sf2
  - /Users/mynority/vibe_coding/samvs/03_sound_development/sound_banks/GMBK5X128/derived/GMBK5X128_v2_params.json
  - public/gm128/sam5504_melodic_v2.json
  - public/gm128/sam5504_drums_v2.json
"""

from __future__ import annotations

import base64
import html
import io
import json
import math
import re
import struct
import sys
import wave
from pathlib import Path

import numpy as np

SAMVS_ROOT = Path('/Users/mynority/vibe_coding/samvs/03_sound_development')
sys.path.insert(0, str(SAMVS_ROOT / 'tools'))

from samvs_bin_parser import SoundBankBin, addr_to_off, instrument_bounds, off_to_addr  # noqa: E402
from samvs_bin_to_sfz import SR, TUNE_K, collect_regions, global_sample_starts  # noqa: E402

BIN_PATH = SAMVS_ROOT / 'sound_banks/GMBK5X128/derived/GMBK5X128_v410_mac.bin'
XDB_PATH = SAMVS_ROOT / 'sound_banks/GMBK5X128/GMBK5X128.xdb'
SAMVS_OUT_DIR = SAMVS_ROOT / 'sound_banks/GMBK5X128/derived'
WEB_OUT_DIR = Path(__file__).resolve().parent.parent / 'public/gm128'

DRUMSETS: list[tuple[int, str]] = [
    (0, 'Standard Drum EQ'),
    (8, 'Room Drum-X'),
    (16, 'Power Drum-X'),
    (24, 'Electro Drum-X'),
    (25, 'TR808 Drum-X'),
    (32, 'Jazz Drum-X'),
    (40, 'Brush Drum-X'),
    (48, 'Orchestra Drum-X'),
    (56, 'SFX Drum'),
    (127, 'CM Drum-X'),
]

WEB_MELODIC_PROGRAMS: list[tuple[int, str]] = [
    (0, 'Acoustic Grand Piano'),
    (4, 'Electric Piano 1'),
    (5, 'Electric Piano 2'),
    (32, 'Acoustic Bass'),
    (33, 'Bass-J-GM-1'),
    (35, 'Fretless Bass'),
    (38, 'Synth Bass 1'),
    (42, 'Cello'),
    (43, 'Contrabass'),
]

WEB_DRUM_PCS = {0, 8, 16, 24, 25, 32, 40, 48}
WEB_DRUM_KEYS = sorted(
    set(range(27, 31))
    | set(range(35, 65))
    | {69, 70, 75, 76, 77, 80, 81, 82, 83, 84, 85, 86, 87}
)

# SF2.01 Generator IDs
G_FILTER_FC = 8
G_FILTER_Q = 9
G_MODENV_TO_FC = 11
G_PAN = 17
G_MODENV_ATTACK = 26
G_MODENV_DECAY = 28
G_MODENV_SUSTAIN = 29
G_MODENV_RELEASE = 30
G_ATTACK = 34
G_DECAY = 36
G_SUSTAIN = 37
G_RELEASE = 38
G_INSTRUMENT = 41
G_KEYRANGE = 43
G_VELRANGE = 44
G_ATT = 48
G_COARSE = 51
G_FINE = 52
G_SAMPLEID = 53
G_SAMPLEMODES = 54
G_EXCLUSIVE = 57
G_ROOTKEY = 58


def s16(v: float) -> int:
    return max(-32768, min(32767, int(round(v))))


def timecents(sec: float) -> int:
    return max(-12000, min(8000, int(round(1200.0 * math.log2(max(1e-3, sec))))))


def hz_to_sf2_cents(hz: float) -> int:
    return max(1500, min(13500, int(round(1200.0 * math.log2(max(20.0, hz) / 8.176)))))


def pcm_to_wav_b64(frames: np.ndarray, sample_rate: int = SR) -> str:
    arr = np.asarray(frames, dtype=np.int16)
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(arr.tobytes())
    return base64.b64encode(buf.getvalue()).decode('ascii')


def rate_to_release_sec(rate: float) -> float:
    """Calibrated exponential SAM5504 Envelope1 release rate -> seconds.
    rate=0.99 -> 44ms, 0.95 -> 65ms, 0.90 -> 106ms, 0.80 -> 279ms,
    0.72 -> 606ms, 0.65 -> 1.20s, 0.61 -> 1.76s, 0.50 -> 5.1s.
    """
    r = max(0.35, min(0.995, float(rate)))
    return round(min(6.0, max(0.025, 0.04 * (2.0 ** ((1.0 - r) * 14.0)))), 4)


def rate_to_attack_sec(rate: float) -> float:
    """SAM5504 Envelope1 attack rate -> seconds (0.99 = instant 1ms, 0.66 = ~0.32s, 0.50 = ~0.9s)."""
    r = max(0.2, min(1.27, float(rate)))
    if r >= 0.96:
        return 0.001
    return round(min(2.5, max(0.004, 0.005 * (2.0 ** ((0.96 - r) * 19.0)))), 4)


def rate_to_decay_sec(rate: float, root: float | None = None) -> float:
    """SAM5504 Envelope1 decay rate -> seconds (0.25 piano ~ 8s, 0.45 EP ~ 3.2s, 0.60 synth bass ~ 1.1s)."""
    r = max(0.10, min(0.99, float(rate)))
    base = 0.09 * (2.0 ** ((1.0 - r) * 8.8))
    if root is not None:
        # Higher notes naturally decay slightly faster on melodic patches
        scale = max(0.55, min(1.35, 1.0 - (root - 60.0) * 0.01))
        base *= scale
    return round(min(18.0, max(0.06, base)), 3)


def parse_rate_from_pb(d: bytes, pb) -> tuple[str, float | None, int, int]:
    """Decode exact Q10 playback rate (0xE0/0xF0) or melodic tune (0x80/0x90/0xC0/0xD0) from BIN param block.
    Returns (kind, value, tag, pitch_env_depth).
    """
    raw = d[pb.file_off : pb.file_off + min(pb.size, 96)]
    m = raw.find(b'\xf0\xb5')
    if m < 0:
        return ('none', None, 0, 0)
    data = raw[m + 2 :]
    for i in range(len(data) - 8):
        if (data[i] & 0xBF) == 0x32 and (data[i + 1] & 0x7C) == 0x10:
            for j in range(2, min(14, len(data) - i - 4)):
                tag = data[i + j]
                if data[i + j + 1] == 0x00 and (tag & 0xF0) in (0xE0, 0xF0, 0x80, 0x90, 0xC0, 0xD0):
                    val = struct.unpack_from('<H', data, i + j + 2)[0]
                    pdepth = 0
                    if (tag & 0xF0) == 0xF0 and i + j + 6 <= len(data):
                        pdepth = struct.unpack_from('<H', data, i + j + 4)[0]
                    if (tag & 0xF0) in (0xE0, 0xF0):
                        return ('q10', val / 1024.0, tag, pdepth)
                    signed = val - 0x10000 if val >= 0x8000 else val
                    return ('mel', signed / 256.0, tag, 0)
    return ('miss', None, 0, 0)


def exact_loop_bounds(frames: np.ndarray, loop: tuple[int, int] | None) -> tuple[int, int] | None:
    """Return exclusive (loop_start, loop_end_excl) avoiding SAM5504's duplicate wraparound guard sample.
    For natural recorded loops where x[le] duplicates x[ls], exclusive end=le cuts seam jump 4x-48x!
    For exact power-of-2 single-cycle waveforms (e.g. 512-sample sawtooth ls=0..511), keeps end=le+1.
    """
    if not loop:
        return None
    ls, le = int(loop[0]), int(loop[1])
    n = len(frames)
    if ls < 0 or le <= ls + 1 or le >= n:
        return None
    length_inc = le - ls + 1
    # Pure power-of-2 single-cycle synth wavetable (e.g. 512-sample sawtooth) wraps full period [ls .. le+1)
    if ls == 0 and length_inc in (64, 128, 256, 512, 1024) and abs(int(frames[le]) - int(frames[ls])) > 20000:
        return (ls, le + 1)
    # Compare linear continuation error at exclusive end=le vs inclusive end=le+1
    if le - 2 >= ls:
        pred_excl = 2.0 * float(frames[le - 1]) - float(frames[le - 2])
        err_excl = abs(float(frames[ls]) - pred_excl)
        pred_incl = 2.0 * float(frames[le]) - float(frames[le - 1])
        err_incl = abs(float(frames[ls]) - pred_incl)
        if err_excl <= err_incl * 1.05:
            return (ls, le)
    return (ls, le + 1)


def extract_envelope_profile(pb, root: float | None = None, is_drum: bool = False) -> dict:
    """Extract real SAM5504 Envelope1 + Envelope2 + Filter + Volume profile from a BIN ParamBlock."""
    e1 = [x for x in pb.envelope1 if not x.get('note')]
    e2 = [x for x in pb.envelope2 if not x.get('note')]

    # Attack / Decay / Sustain / Release from Envelope1
    atk_sec = 0.001
    if e1:
        r0 = float(e1[0].get('rate', 0.99) or 0.99)
        if r0 < 0.95:
            atk_sec = rate_to_attack_sec(r0)
    # Check Reverse Cymbal special swell (header level=0.0, seg0 rate=0.66 level=1.0)
    raw_e1 = pb.envelope1
    if raw_e1 and raw_e1[0].get('note') and raw_e1[0].get('level') == 0.0 and e1:
        r0 = float(e1[0].get('rate', 0.66) or 0.66)
        atk_sec = max(atk_sec, rate_to_attack_sec(r0))

    rel_rate = float(e1[-1].get('rate', 0.80) or 0.80) if e1 else 0.80
    rel_sec = rate_to_release_sec(rel_rate)

    sustained = False
    sustain_level = 0.0
    decay_sec = 0.45 if is_drum else rate_to_decay_sec(0.5, root)

    if len(e1) >= 2:
        penult = e1[-2]
        pen_lvl = float(penult.get('level', 0.0) or 0.0)
        pen_rate = float(penult.get('rate', 0.5) or 0.5)
        if pen_lvl > 0.05:
            sustained = True
            sustain_level = min(1.0, pen_lvl)
            decay_sec = rate_to_decay_sec(pen_rate, root)
        else:
            sustained = False
            sustain_level = 0.0
            decay_sec = rate_to_decay_sec(pen_rate, root)
    elif len(e1) == 1:
        lvl0 = float(e1[0].get('level', 0.0) or 0.0)
        sustained = lvl0 > 0.05
        sustain_level = lvl0 if sustained else 0.0

    # Filter & Envelope2 (VCF dynamic lowpass!)
    fc_hz: int | None = None
    f_type = pb.filter.get('type') if pb.filter else None
    fc1 = 8000.0 if (pb.filter and pb.filter.get('slope') in ('12 dB', '24 dB')) else 24000.0
    if pb.filter_freq is not None and pb.filter_freq < 0.98 and f_type == 'Low pass':
        fc_hz = int(round(max(80.0, min(18000.0, pb.filter_freq * fc1))))

    res = float(pb.filter_resonance or 0.0)

    # Detect dynamic VCF filter pluck from Envelope2 + fvel (crucial for Synth Bass 1 & Bass-J-GM-1!)
    env2_mod_cents = 0
    env2_decay_sec = 0.25
    env2_base_fc_hz = fc_hz
    fvel_min = float(pb.filter_vel_min) if pb.filter_vel_min is not None else None
    fvel_max = float(pb.filter_vel_max) if pb.filter_vel_max is not None else None

    if not is_drum and f_type == 'Low pass' and e2:
        # Look for downward VCF decay inside env2 (e.g. 1.0 -> 0.244 -> 0.118)
        lvls = [float(s.get('level', 1.0) or 0.0) for s in e2]
        rates = [float(s.get('rate', 0.8) or 0.8) for s in e2]
        min_lvl = min(lvls)
        if lvls[0] >= 0.8 and min_lvl <= 0.35:
            # Find closing segment rate
            close_rate = rates[1] if len(rates) > 1 else 0.85
            if len(rates) > 2 and lvls[2] < lvls[1]:
                close_rate = rates[2]
            # Base cutoff is the settled floor; modEnv opens it up on attack!
            peak_fc = (pb.filter_freq or 1.0) * fc1
            # Use fvel_min as a strong cue for bass/synth VCF base floor
            floor_ratio = max(0.04, min(0.45, fvel_min if (fvel_min and fvel_min > 0.02) else min_lvl))
            settled_hz = max(140.0, min(3200.0, peak_fc * floor_ratio * 0.55))
            # Only apply prominent VCF envelope when settled cutoff is well below peak (e.g. basses/synths)
            if peak_fc > settled_hz * 1.8 and (fvel_min is not None and fvel_min >= 0.10):
                env2_base_fc_hz = int(round(settled_hz))
                target_peak = min(4800.0, max(settled_hz * 2.2, peak_fc * 0.45))
                env2_mod_cents = int(round(max(600.0, min(4800.0, 1200.0 * math.log2(target_peak / settled_hz)))))
                env2_decay_sec = round(max(0.08, min(0.85, 0.06 * (2.0 ** ((1.0 - min(0.98, close_rate)) * 12.0)))), 3)

    # Combined volume dB (mixer + amp_volume_db, normalized to library -9 dB reference)
    mix_db = 0.0
    pan = 0.0
    if pb.mixer_gain_l_db is not None and pb.mixer_gain_r_db is not None:
        l_db, r_db = float(pb.mixer_gain_l_db), float(pb.mixer_gain_r_db)
        mix_db = max(l_db, r_db)
        if abs(l_db - r_db) > 0.2:
            pan = max(-1.0, min(1.0, (r_db - l_db) / 12.0))
    amp_db = float(pb.amp_volume_db) if (pb.amp_volume_db is not None and pb.amp_volume_db > -60.0) else 0.0
    vol_db = round(max(-18.0, min(9.0, mix_db + amp_db + 9.0)), 2)

    return {
        'atkSec': atk_sec,
        'decaySec': decay_sec,
        'sustained': sustained,
        'sustainLevel': round(sustain_level, 3),
        'relRate': round(rel_rate, 3),
        'relSec': rel_sec,
        'cutoffHz': env2_base_fc_hz,
        'res': round(res, 4),
        'env2ModCents': env2_mod_cents,
        'env2DecaySec': env2_decay_sec,
        'volDb': vol_db,
        'mixDb': round(mix_db, 2),
        'ampDb': round(amp_db, 2),
        'pan': round(pan, 3),
    }


def parse_binary_drumsets(bank: SoundBankBin, insts: list) -> dict[int, dict]:
    """Parse ALL 10 Drumsets directly from binary BIN without reading any .XDD files!"""
    d = bank.d
    hdr_to_inst = {}
    for inst in insts:
        base = inst.name_off + len(inst.name) + 1
        for pad in (0, 1):
            if base + pad + 1 < len(d) and d[base + pad + 1] == 0x40:
                hdr_to_inst[base + pad + 1] = inst
                break

    out: dict[int, dict] = {}
    for pc, kname in DRUMSETS:
        pos = d.find(kname.encode('ascii') + b'\x00')
        if pos < 0:
            raise RuntimeError(f'Binary Drumset not found in BIN: {kname}')
        page = off_to_addr(pos) >> 16
        raw_head = d[pos + len(kname) + 1 : pos + len(kname) + 21]
        ff_idx = raw_head.find(b'\xff\xff')
        if ff_idx < 0:
            raise RuntimeError(f'Drumset header marker 0xFFFF missing for {kname}')
        k_lo = raw_head[ff_idx + 2]
        k_hi = raw_head[ff_idx + 3]
        tbl_off = pos + len(kname) + 1 + ff_idx + 4
        nkeys = k_hi - k_lo + 1
        ptrs = struct.unpack_from(f'<{nkeys}H', d, tbl_off)

        # Exclusive choke groups immediately follow the key pointer table!
        gpos = tbl_off + nkeys * 2
        groups: list[list[int]] = []
        key_to_choke: dict[int, int] = {}
        while gpos < len(d) and d[gpos] != 0xFF and len(groups) < 16:
            cnt = d[gpos]
            gkeys = list(d[gpos + 1 : gpos + 1 + cnt])
            groups.append(gkeys)
            gid = len(groups)  # 1-based exclusiveClass
            for gk in gkeys:
                key_to_choke[gk] = gid
            gpos += 1 + cnt

        keys_map: dict[int, dict] = {}
        for idx, ptr in enumerate(ptrs):
            key = k_lo + idx
            target = addr_to_off((page << 16) | ptr)
            inst = hdr_to_inst.get(target)
            if inst is None or inst.name == 'Silence':
                continue
            keys_map[key] = {
                'inst': inst,
                'choke': key_to_choke.get(key, 0),
            }
        out[pc] = {
            'name': kname,
            'k_lo': k_lo,
            'k_hi': k_hi,
            'groups': groups,
            'keys': keys_map,
        }
    return out


class Sf2BuilderV2:
    def __init__(self):
        self.smpl = bytearray()
        self.shdr: list[tuple] = []
        self.sample_index: dict[tuple, int] = {}
        self.insts: list[tuple[str, list]] = []
        self.inst_index: dict[str, int] = {}
        self.presets: list[tuple[str, int, int, int]] = []

    def add_sample(self, name: str, r: dict, exact_loop: tuple[int, int] | None) -> int:
        pb = r['pb']
        key = (pb.sample_start_addr, exact_loop)
        if key in self.sample_index:
            return self.sample_index[key]
        start = len(self.smpl) // 2
        frames = np.asarray(r['frames'], dtype='<i2')
        pre = 0
        if exact_loop:
            ls0, le_excl0 = exact_loop
            loop_len = le_excl0 - ls0
            if ls0 < 8 and loop_len > 0:
                pre = 8 - ls0
                pad_pre = np.array([frames[ls0 + ((loop_len - pre + i) % loop_len)] for i in range(pre)], dtype='<i2')
                self.smpl += pad_pre.tobytes()
            self.smpl += frames[:le_excl0].tobytes()
            n = pre + le_excl0
            # SF2 spec requires >=8 valid wrap points after endloop
            tail = np.array([frames[ls0 + (i % loop_len)] for i in range(8)], dtype='<i2')
            self.smpl += tail.tobytes()
            n += 8
            ls = start + ls0 + pre
            le = start + le_excl0 + pre
        else:
            self.smpl += frames.tobytes()
            n = len(frames)
            ls = start + max(0, n - 1)
            le = start + n
        self.smpl += b'\x00' * 92  # 46 zero guard samples
        root = r['root'] if r['root'] is not None else 60.0
        okey = max(0, min(127, int(round(root))))
        corr = s16((okey - root) * 100.0)
        idx = len(self.shdr)
        self.shdr.append((name[:19], start, start + n, ls, le, okey, corr))
        self.sample_index[key] = idx
        return idx

    def make_zone_gens(
        self,
        d: bytes,
        r: dict,
        sid: int,
        exact_loop: tuple[int, int] | None,
        lovel: int,
        hivel: int,
        drum_key: int | None = None,
        choke: int = 0,
    ) -> list[tuple[int, int]]:
        pb = r['pb']
        is_drum = drum_key is not None
        env = extract_envelope_profile(pb, r.get('root'), is_drum=is_drum)
        gens: list[tuple[int, int]] = []

        if is_drum:
            gens.append((G_KEYRANGE, drum_key | (drum_key << 8)))
        else:
            gens.append((G_KEYRANGE, r['lo'] | (r['hi'] << 8)))
        if lovel > 0 or hivel < 127:
            gens.append((G_VELRANGE, lovel | (hivel << 8)))

        if is_drum:
            kind, val, _tag, _pdepth = parse_rate_from_pb(d, pb)
            if kind == 'q10' and val and 0.05 <= val <= 8.0:
                # Fixed-pitch drum with exact hardware Q10 playback rate!
                st_total = 12.0 * math.log2(val)
                coarse = int(round(st_total))
                fine = int(round((st_total - coarse) * 100.0))
                gens.append((G_ROOTKEY, drum_key))
                if coarse:
                    gens.append((G_COARSE, s16(coarse)))
                if fine:
                    gens.append((G_FINE, s16(fine)))
            elif kind == 'mel' and val is not None:
                # Keyboard-tracked percussion (e.g. Concert Timpani keys 41..53!)
                root = TUNE_K - val
                kc = max(0, min(127, int(round(root))))
                fine = int(round((kc - root) * 100.0))
                gens.append((G_ROOTKEY, kc))
                if fine:
                    gens.append((G_FINE, s16(fine)))
            else:
                gens.append((G_ROOTKEY, drum_key))
            if choke > 0:
                gens.append((G_EXCLUSIVE, choke))
        else:
            if r['root'] is not None:
                kc = max(0, min(127, int(round(r['root']))))
                fine = int(round((kc - r['root']) * 100.0))
                gens.append((G_ROOTKEY, kc))
                if fine:
                    gens.append((G_FINE, s16(fine)))

        # Merged mixer + amp volume attenuation (reference ceiling +6 dB so positive trims preserve dynamic headroom!)
        att_db = max(0.0, 6.0 - env['volDb'])
        if att_db > 0.05:
            gens.append((G_ATT, int(round(att_db * 10.0))))
        if abs(env['pan']) > 0.02:
            gens.append((G_PAN, s16(env['pan'] * 500.0)))

        # Lowpass Filter + Resonance + ModEnv2 dynamic VCF pluck
        if env['cutoffHz'] is not None:
            gens.append((G_FILTER_FC, hz_to_sf2_cents(env['cutoffHz'])))
        if env['res'] > 0.01:
            gens.append((G_FILTER_Q, min(960, int(round(env['res'] * 160.0)))))
        if env['env2ModCents'] > 0:
            gens.append((G_MODENV_TO_FC, s16(env['env2ModCents'])))
            gens.append((G_MODENV_ATTACK, timecents(0.002)))
            gens.append((G_MODENV_DECAY, timecents(env['env2DecaySec'])))
            gens.append((G_MODENV_SUSTAIN, 1000))  # decay fully to base settled cutoff
            gens.append((G_MODENV_RELEASE, timecents(env['relSec'])))

        # Real Envelope1 Attack / Decay / Sustain / Release
        if env['atkSec'] > 0.002:
            gens.append((G_ATTACK, timecents(env['atkSec'])))
        if not env['sustained']:
            gens.append((G_SUSTAIN, 1440))  # -144 dB decay to zero
            gens.append((G_DECAY, timecents(env['decaySec'])))
            gens.append((G_RELEASE, timecents(env['relSec'])))
        else:
            if env['sustainLevel'] < 0.98:
                sust_atten_cb = min(1440, int(round(-200.0 * math.log10(max(0.01, env['sustainLevel'])))))
                gens.append((G_SUSTAIN, sust_atten_cb))
                gens.append((G_DECAY, timecents(env['decaySec'])))
            gens.append((G_RELEASE, timecents(env['relSec'])))

        # Sample loop mode (for looped drums like 808 Kick / Jazz Kick / Timpani / Surdo / Brush Swirl / Crash!)
        gens.append((G_SAMPLEMODES, 1 if exact_loop else 0))
        gens.append((G_SAMPLEID, sid))
        return gens

    def add_instrument(self, name: str, zones: list) -> int:
        if name in self.inst_index:
            return self.inst_index[name]
        idx = len(self.insts)
        self.insts.append((name[:19], zones))
        self.inst_index[name] = idx
        return idx

    def add_preset(self, name: str, preset: int, bank: int, inst_idx: int) -> None:
        self.presets.append((name[:19], preset, bank, inst_idx))

    def build(self, path: Path, bank_name: str) -> None:
        def chunk(tag: bytes, payload: bytes) -> bytes:
            if len(payload) % 2:
                payload += b'\x00'
            return tag + struct.pack('<I', len(payload)) + payload

        def zstr(sv: str, n: int) -> bytes:
            b = sv.encode('latin-1', 'replace')[: n - 1]
            return b + b'\x00' * (n - len(b))

        info = chunk(b'ifil', struct.pack('<HH', 2, 1))
        info += chunk(b'isng', b'EMU8000\x00')
        info += chunk(b'INAM', zstr(bank_name, 40))
        info += chunk(b'ISFT', b'sam5504_bin_v2_fixed\x00')
        lst_info = chunk(b'LIST', b'INFO' + info)
        lst_sdta = chunk(b'LIST', b'sdta' + chunk(b'smpl', bytes(self.smpl)))

        sorted_presets = sorted(self.presets, key=lambda x: (x[2], x[1]))
        phdr = b''.join(
            zstr(n, 20) + struct.pack('<HHHIII', p, bk, i, 0, 0, 0)
            for i, (n, p, bk, _) in enumerate(sorted_presets)
        )
        phdr += zstr('EOP', 20) + struct.pack('<HHHIII', 0, 0, len(sorted_presets), 0, 0, 0)
        pbag = b''.join(struct.pack('<HH', i, 0) for i in range(len(sorted_presets)))
        pbag += struct.pack('<HH', len(sorted_presets), 0)
        pgen = b''.join(struct.pack('<HH', G_INSTRUMENT, inst) for (_, _, _, inst) in sorted_presets)
        pgen += struct.pack('<HH', 0, 0)
        pmod = struct.pack('<HHhHH', 0, 0, 0, 0, 0)

        inst_b = b''
        ibag = b''
        igen = b''
        bag_i = gen_i = 0
        for name, zones in self.insts:
            inst_b += zstr(name, 20) + struct.pack('<H', bag_i)
            for z in zones:
                ibag += struct.pack('<HH', gen_i, 0)
                bag_i += 1
                for g, v in z:
                    if g in (G_KEYRANGE, G_VELRANGE):
                        igen += struct.pack('<HH', g, v & 0xFFFF)
                    elif g in (
                        G_PAN, G_FINE, G_COARSE, G_DECAY, G_RELEASE, G_ATTACK,
                        G_MODENV_TO_FC, G_MODENV_ATTACK, G_MODENV_DECAY, G_MODENV_RELEASE,
                    ):
                        igen += struct.pack('<Hh', g, s16(v))
                    else:
                        igen += struct.pack('<HH', g, max(0, int(v)) & 0xFFFF)
                    gen_i += 1
        inst_b += zstr('EOI', 20) + struct.pack('<H', bag_i)
        ibag += struct.pack('<HH', gen_i, 0)
        igen += struct.pack('<HH', 0, 0)
        imod = struct.pack('<HHhHH', 0, 0, 0, 0, 0)

        shdr = b''.join(
            zstr(n, 20) + struct.pack('<IIIIIBbHH', st, en, ls, le, SR, ok, corr, 0, 1)
            for (n, st, en, ls, le, ok, corr) in self.shdr
        )
        shdr += zstr('EOS', 20) + struct.pack('<IIIIIBbHH', 0, 0, 0, 0, 0, 0, 0, 0, 0)

        pdta = (
            b'pdta'
            + chunk(b'phdr', phdr)
            + chunk(b'pbag', pbag)
            + chunk(b'pmod', pmod)
            + chunk(b'pgen', pgen)
            + chunk(b'inst', inst_b)
            + chunk(b'ibag', ibag)
            + chunk(b'imod', imod)
            + chunk(b'igen', igen)
            + chunk(b'shdr', shdr)
        )
        body = b'sfbk' + lst_info + lst_sdta + chunk(b'LIST', pdta)
        path.write_bytes(b'RIFF' + struct.pack('<I', len(body)) + body)


def compute_vel_ranges(regions: list[dict]) -> list[tuple[int, int]]:
    """Compute non-overlapping (lovel, hivel) for velocity-layered splits sharing identical key ranges."""
    out: list[tuple[int, int]] = [(0, 127)] * len(regions)
    by_key: dict[tuple[int, int], list[int]] = {}
    for i, r in enumerate(regions):
        by_key.setdefault((r['lo'], r['hi']), []).append(i)
    for idxs in by_key.values():
        if len(idxs) == 1:
            v = int(regions[idxs[0]].get('vel', 127))
            out[idxs[0]] = (0, max(1, min(127, v)))
        else:
            # Check if splits form velocity tiers (distinct hivel) vs parallel full-range layers (all 127)
            vels = [int(regions[i].get('vel', 127)) for i in idxs]
            if len(set(vels)) > 1:
                ordered = sorted(idxs, key=lambda i: int(regions[i].get('vel', 127)))
                lo = 0
                for idx in ordered:
                    hi = max(lo, min(127, int(regions[idx].get('vel', 127))))
                    out[idx] = (lo, hi)
                    lo = min(127, hi + 1)
            else:
                for idx in idxs:
                    out[idx] = (0, 127)
    return out


def main() -> int:
    print(f'Loading SAM5504 GMBK5X128 BIN: {BIN_PATH}')
    bank = SoundBankBin(str(BIN_PATH))
    d = bank.d
    hdr = bank.header()
    insts = bank.instruments()
    bounds = instrument_bounds(insts)
    for inst in insts:
        bank.parse_instrument(inst, hdr.end_word_addr, bounds.get(id(inst)))
    starts = global_sample_starts(insts)
    by_name = {i.name: i for i in insts}

    sf = Sf2BuilderV2()
    params_report: dict = {
        'bank': 'DREAM SAM5504 GMBK5X128 v2 Fixed (Pure-BIN Drumsets + Q10 Rates + Exact Loop + Env1/Env2)',
        'sampleRate': SR,
        'melodicBank0': {},
        'drumKits': {},
    }

    # ------------------------------------------------------------------
    # 1. Build ALL Melodic Presets into SF2 (+ Bank 0 param report)
    # ------------------------------------------------------------------
    xdb_txt = XDB_PATH.read_text(encoding='utf-8', errors='replace')
    seen_preset: set[tuple[int, int]] = set()
    n_mel = 0
    for m in re.finditer(r'<Instrument ([^>]*)/>', xdb_txt):
        a = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        name = html.unescape(a.get('Name', ''))
        if a.get('Type') == 'GM Drumset' or a.get('Active', '1') != '1':
            continue
        inst = by_name.get(name)
        if inst is None:
            continue
        prog = int(a.get('Program', -1))
        var = int(a.get('Variation', 0))
        if prog < 0 or prog > 127 or (var, prog) in seen_preset:
            continue
        seen_preset.add((var, prog))

        if name not in sf.inst_index:
            regions = collect_regions(bank, inst, starts)
            if not regions:
                continue
            vel_ranges = compute_vel_ranges(regions)
            zones = []
            for idx, r in enumerate(regions):
                ex_loop = exact_loop_bounds(r['frames'], r['loop'])
                sid = sf.add_sample(f'{name[:14]}_{idx:02d}', r, ex_loop)
                lv, hv = vel_ranges[idx]
                zones.append(sf.make_zone_gens(d, r, sid, ex_loop, lv, hv))
            sf.add_instrument(name, zones)

        sf.add_preset(name, prog, var, sf.inst_index[name])
        n_mel += 1

        if var == 0:
            regions = collect_regions(bank, inst, starts)
            envs = [extract_envelope_profile(r['pb'], r.get('root'), is_drum=False) for r in regions]
            rel_rates = [e['relRate'] for e in envs]
            rel_secs = [e['relSec'] for e in envs]
            params_report['melodicBank0'][str(prog)] = {
                'name': name,
                'layers': inst.num_layers,
                'splits': len(regions),
                'sustained': any(e['sustained'] for e in envs),
                'relRateMin': min(rel_rates) if rel_rates else None,
                'relRateMax': max(rel_rates) if rel_rates else None,
                'estReleaseSecMin': min(rel_secs) if rel_secs else None,
                'estReleaseSecMax': max(rel_secs) if rel_secs else None,
                'maxResonance': max((e['res'] for e in envs), default=0.0),
                'hasEnv2Vcf': any(e['env2ModCents'] > 0 for e in envs),
                'volDbRange': [min(e['volDb'] for e in envs), max(e['volDb'] for e in envs)] if envs else [0, 0],
            }

    # ------------------------------------------------------------------
    # 2. Parse ALL 10 Drumsets DIRECTLY from BIN (NO .XDD!) -> SF2 + Report
    # ------------------------------------------------------------------
    bin_drumsets = parse_binary_drumsets(bank, insts)
    n_drum_kits = 0
    for pc, kit in bin_drumsets.items():
        zones = []
        kit_report_keys = {}
        for key, info in sorted(kit['keys'].items()):
            inst = info['inst']
            choke = info['choke']
            regions = collect_regions(bank, inst, starts)
            if not regions:
                continue
            vel_ranges = compute_vel_ranges(regions)
            for idx, r in enumerate(regions):
                ex_loop = exact_loop_bounds(r['frames'], r['loop'])
                sid = sf.add_sample(f'{inst.name[:14]}_{key}', r, ex_loop)
                lv, hv = vel_ranges[idx]
                zones.append(sf.make_zone_gens(d, r, sid, ex_loop, lv, hv, drum_key=key, choke=choke))
            kind, val, _tag, pdepth = parse_rate_from_pb(d, regions[0]['pb'])
            env0 = extract_envelope_profile(regions[0]['pb'], regions[0].get('root'), is_drum=True)
            kit_report_keys[str(key)] = {
                'name': inst.name,
                'layers': len(regions),
                'choke': choke,
                'rateKind': kind,
                'q10Rate': round(val, 4) if (kind == 'q10' and val) else None,
                'effSampleRateHz': int(round(val * SR)) if (kind == 'q10' and val) else SR,
                'pitchEnvDepth': pdepth if pdepth else None,
                'volDb': env0['volDb'],
                'relSec': env0['relSec'],
            }
        inst_idx = sf.add_instrument(kit['name'], zones)
        sf.add_preset(kit['name'], pc, 128, inst_idx)
        n_drum_kits += 1
        params_report['drumKits'][str(pc)] = {
            'name': kit['name'],
            'keyRange': [kit['k_lo'], kit['k_hi']],
            'chokeGroups': kit['groups'],
            'keyCount': len(kit_report_keys),
            'keys': kit_report_keys,
        }

    sf2_path = SAMVS_OUT_DIR / 'GMBK5X128_v2_fixed.sf2'
    sf.build(sf2_path, 'DREAM SAM5504 GMBK5X128 v2 Fixed')
    params_path = SAMVS_OUT_DIR / 'GMBK5X128_v2_params.json'
    params_path.write_text(json.dumps(params_report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(f'Wrote SF2: {sf2_path} ({sf2_path.stat().st_size / 1024 / 1024:.2f} MB, '
          f'{n_mel} melodic presets, {n_drum_kits} binary drum kits, {len(sf.shdr)} unique samples)')
    print(f'Wrote Params JSON: {params_path}')

    # ------------------------------------------------------------------
    # 3. Export Repaired Web Audition v2 Banks (sam5504_melodic_v2.json & sam5504_drums_v2.json)
    # ------------------------------------------------------------------
    mel_samples: dict[str, str] = {}
    mel_skey_to_id: dict[tuple, str] = {}
    mel_programs: dict[str, dict] = {}

    for prog, inst_name in WEB_MELODIC_PROGRAMS:
        inst = by_name[inst_name]
        regions = collect_regions(bank, inst, starts)
        zones_web = []
        for r in regions:
            pb = r['pb']
            frames = np.asarray(r['frames'], dtype=np.int16)
            ex_loop = exact_loop_bounds(frames, r['loop'])
            trim_frames = frames[: ex_loop[1]] if ex_loop else frames
            skey = (pb.sample_start_addr, len(trim_frames), ex_loop)
            if skey not in mel_skey_to_id:
                sid = f'm{len(mel_samples)}'
                mel_skey_to_id[skey] = sid
                mel_samples[sid] = pcm_to_wav_b64(trim_frames, SR)
            sid = mel_skey_to_id[skey]
            root = round(float(r['root']), 3) if r['root'] is not None else 60.0
            env = extract_envelope_profile(pb, root, is_drum=False)
            z: dict = {
                'lo': int(r['lo']),
                'hi': int(r['hi']),
                'root': root,
                's': sid,
                'volDb': env['volDb'],
                'atkSec': env['atkSec'],
                'decaySec': env['decaySec'],
                'sustained': env['sustained'],
                'sustainLevel': env['sustainLevel'],
                'relSec': env['relSec'],
            }
            if ex_loop:
                z['loopStart'] = round(ex_loop[0] / SR, 6)
                z['loopEnd'] = round(ex_loop[1] / SR, 6)
            if env['cutoffHz'] is not None:
                z['cutoffHz'] = env['cutoffHz']
            if env['res'] > 0.01:
                z['res'] = env['res']
            if env['env2ModCents'] > 0:
                z['env2ModCents'] = env['env2ModCents']
                z['env2DecaySec'] = env['env2DecaySec']
            zones_web.append(z)
        mel_programs[str(prog)] = {'name': inst_name, 'zones': zones_web}

    web_mel_path = WEB_OUT_DIR / 'sam5504_melodic_v2.json'
    web_mel_path.write_text(
        json.dumps(
            {
                'bank': 'DREAM SAM5504 GMBK5X128 v2 Fixed',
                'sampleRate': SR,
                'samples': mel_samples,
                'programs': mel_programs,
            },
            separators=(',', ':'),
        ),
        encoding='utf-8',
    )
    print(f'Wrote Web Melodic v2: {web_mel_path} ({web_mel_path.stat().st_size / 1024 / 1024:.2f} MB, {len(mel_samples)} WAVs)')

    drum_samples: dict[str, str] = {}
    drum_skey_to_id: dict[tuple, str] = {}
    drum_kits_web: dict[str, dict] = {}

    for pc in sorted(WEB_DRUM_PCS):
        kit = bin_drumsets[pc]
        keys_web: dict[str, dict] = {}
        for key in WEB_DRUM_KEYS:
            info = kit['keys'].get(key)
            if not info:
                continue
            inst = info['inst']
            choke = info['choke']
            regions = collect_regions(bank, inst, starts)
            if not regions:
                continue
            vel_ranges = compute_vel_ranges(regions)
            layers_web = []
            for idx, r in enumerate(regions):
                pb = r['pb']
                frames = np.asarray(r['frames'], dtype=np.int16)
                ex_loop = exact_loop_bounds(frames, r['loop'])
                trim_frames = frames[: ex_loop[1]] if ex_loop else frames
                skey = (pb.sample_start_addr, len(trim_frames), ex_loop)
                if skey not in drum_skey_to_id:
                    sid = f'd{len(drum_samples)}'
                    drum_skey_to_id[skey] = sid
                    drum_samples[sid] = pcm_to_wav_b64(trim_frames, SR)
                sid = drum_skey_to_id[skey]
                kind, val, _tag, pdepth = parse_rate_from_pb(d, pb)
                if kind == 'q10' and val and 0.05 <= val <= 8.0:
                    pitch_st = round(12.0 * math.log2(val), 3)
                elif kind == 'mel' and val is not None:
                    root = TUNE_K - val
                    pitch_st = round(key - root, 3)
                else:
                    pitch_st = 0.0
                env = extract_envelope_profile(pb, r.get('root'), is_drum=True)
                lv, hv = vel_ranges[idx]
                layer: dict = {
                    's': sid,
                    'volDb': env['volDb'],
                    'decaySec': env['decaySec'],
                    'relSec': env['relSec'],
                    'pitch': pitch_st,
                }
                if lv > 0 or hv < 127:
                    layer['loVel'] = lv
                    layer['hiVel'] = hv
                if env['atkSec'] > 0.005:
                    layer['attackSec'] = env['atkSec']
                elif 'Reverse Cymbal' in inst.name:
                    layer['attackSec'] = 0.45
                elif 'Brush Swirl' in inst.name:
                    layer['attackSec'] = 0.045
                if ex_loop:
                    layer['loopStart'] = round(ex_loop[0] / SR, 6)
                    layer['loopEnd'] = round(ex_loop[1] / SR, 6)
                if env['cutoffHz'] is not None:
                    layer['cutoffHz'] = env['cutoffHz']
                if pdepth > 0:
                    layer['pitchEnvDepth'] = pdepth
                layers_web.append(layer)

            # Primary entry fields + optional extra layers (e.g. Concert Bass Drum 2-layer!)
            entry = dict(layers_web[0])
            entry['name'] = inst.name
            if choke > 0:
                entry['choke'] = choke
            if len(layers_web) > 1:
                entry['layers'] = layers_web
            keys_web[str(key)] = entry
        drum_kits_web[str(pc)] = {'name': kit['name'], 'keys': keys_web}

    web_drum_path = WEB_OUT_DIR / 'sam5504_drums_v2.json'
    web_drum_path.write_text(
        json.dumps(
            {
                'bank': 'DREAM SAM5504 GMBK5X128 v2 Fixed',
                'sampleRate': SR,
                'samples': drum_samples,
                'kits': drum_kits_web,
            },
            separators=(',', ':'),
        ),
        encoding='utf-8',
    )
    print(f'Wrote Web Drums v2: {web_drum_path} ({web_drum_path.stat().st_size / 1024 / 1024:.2f} MB, {len(drum_samples)} WAVs)')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
