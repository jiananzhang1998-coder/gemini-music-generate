#!/usr/bin/env python3
"""Build real DREAM SAM5504 (GMBK5X128) web audition banks directly from samvs BIN + XDB + XDD.

Outputs lossless 16-bit PCM WAV sample banks with exact hardware loop points,
measured root tuning, per-zone volume/cutoff/decay, and all 8 musical SAM5504 drum kits
(PC 0, 8, 16, 24, 25, 32, 40, 48):
  - public/gm128/sam5504_melodic.json
  - public/gm128/sam5504_drums.json
"""

from __future__ import annotations

import base64
import html
import io
import json
import math
import os
import re
import sys
import wave
from pathlib import Path

import numpy as np

SAMVS_ROOT = Path('/Users/mynority/vibe_coding/samvs/03_sound_development')
sys.path.insert(0, str(SAMVS_ROOT / 'tools'))

from samvs_bin_parser import SoundBankBin, instrument_bounds  # noqa: E402
from samvs_bin_to_sfz import SR, collect_regions, global_sample_starts  # noqa: E402

BIN_PATH = SAMVS_ROOT / 'sound_banks/GMBK5X128/derived/GMBK5X128_v410_mac.bin'
XDB_PATH = SAMVS_ROOT / 'sound_banks/GMBK5X128/GMBK5X128.xdb'
XDD_DIR = SAMVS_ROOT / 'sound_banks/GMBK5X128'

OUT_DIR = Path(__file__).resolve().parent.parent / 'public/gm128'

MELODIC_PROGRAMS: list[tuple[int, str]] = [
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

DRUM_KITS: list[tuple[int, str, str]] = [
    (0, 'Standard Drum EQ', 'Standard Drum EQ.XDD'),
    (8, 'Room Drum-X', 'Room Drum-X.XDD'),
    (16, 'Power Drum-X', 'Power Drum-X.XDD'),
    (24, 'Electro Drum-X', 'Electro Drum-X.XDD'),
    (25, 'TR808 Drum-X', 'TR808 Drum-X.XDD'),
    (32, 'Jazz Drum-X', 'Jazz Drum-X.XDD'),
    (40, 'Brush Drum-X', 'Brush Drum-X.XDD'),
    (48, 'Orchestra Drum-X', 'Orchestra Drum-X.XDD'),
]

# Musical percussion keys across all 8 SAM5504 kits (including Orchestra 27..30, 57/59, Latin 60..87)
DRUM_KEYS = sorted(
    set(range(27, 31))
    | set(range(35, 65))
    | {69, 70, 75, 76, 77, 80, 81, 82, 83, 84, 85, 86, 87}
)


def pcm_to_wav_b64(frames: np.ndarray, sample_rate: int = SR) -> str:
    arr = np.asarray(frames, dtype=np.int16)
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(arr.tobytes())
    return base64.b64encode(buf.getvalue()).decode('ascii')


def region_cutoff_hz(pb) -> int | None:
    if pb.filter_freq is not None and pb.filter_freq < 0.98 and pb.filter and pb.filter.get('type') == 'Low pass':
        fc1 = 8000 if pb.filter.get('slope') in ('12 dB', '24 dB') else 24000
        return int(round(max(120.0, min(18000.0, pb.filter_freq * fc1))))
    return None


def region_vol_db(pb) -> float:
    if pb.mixer_gain_l_db is not None and pb.mixer_gain_r_db is not None:
        return round(max(-12.0, min(6.0, max(pb.mixer_gain_l_db, pb.mixer_gain_r_db) + 9.0)), 2)
    return 0.0


def region_decay_sec(pb, root: float | None, is_drum: bool) -> float:
    segs = [x for x in pb.envelope1 if not x.get('note')]
    if is_drum:
        # Derive realistic musical decay tau from SAM5504 final envelope rate (higher rate = faster decay)
        if segs:
            final_rate = float(segs[-1].get('rate', 0.72) or 0.72)
            # Map SAM5504 rate 0.55..0.97 -> ~1.6s .. 0.10s
            return round(max(0.08, min(2.4, 0.08 + math.pow(max(0.0, 1.0 - final_rate), 1.65) * 6.0)), 3)
        return 0.45
    kc = round(root) if root is not None else 60
    return round(max(1.5, 14.0 - 0.12 * kc), 2)


def main() -> int:
    print(f'Loading SAM5504 GMBK5X128 BIN: {BIN_PATH}')
    bank = SoundBankBin(str(BIN_PATH))
    hdr = bank.header()
    insts = bank.instruments()
    bounds = instrument_bounds(insts)
    for inst in insts:
        bank.parse_instrument(inst, hdr.end_word_addr, bounds.get(id(inst)))
    starts = global_sample_starts(insts)
    by_name = {i.name: i for i in insts}

    # ------------------------------------------------------------------
    # 1. Melodic SAM5504 Bank (Grand Piano, Rhodes EP, DX EP, Basses, Strings)
    # ------------------------------------------------------------------
    mel_samples: dict[str, str] = {}
    mel_sample_key_to_id: dict[tuple, str] = {}
    mel_programs: dict[str, dict] = {}

    for prog, inst_name in MELODIC_PROGRAMS:
        inst = by_name.get(inst_name)
        if inst is None:
            raise RuntimeError(f'Missing SAM5504 instrument: {inst_name}')
        regions = collect_regions(bank, inst, starts)
        zones = []
        for r in regions:
            pb = r['pb']
            frames = np.asarray(r['frames'], dtype=np.int16)
            loop = r['loop']
            skey = (pb.sample_start_addr, len(frames), loop)
            if skey not in mel_sample_key_to_id:
                sid = f'm{len(mel_samples)}'
                mel_sample_key_to_id[skey] = sid
                mel_samples[sid] = pcm_to_wav_b64(frames, SR)
            sid = mel_sample_key_to_id[skey]
            root = round(float(r['root']), 3) if r['root'] is not None else 60.0
            zone: dict = {
                'lo': int(r['lo']),
                'hi': int(r['hi']),
                'root': root,
                's': sid,
                'volDb': region_vol_db(pb),
                'decaySec': region_decay_sec(pb, root, is_drum=False),
            }
            if loop:
                zone['loopStart'] = round(loop[0] / SR, 6)
                zone['loopEnd'] = round((loop[1] + 1) / SR, 6)
            fc = region_cutoff_hz(pb)
            if fc is not None:
                zone['cutoffHz'] = fc
            zones.append(zone)
        mel_programs[str(prog)] = {'name': inst_name, 'zones': zones}
        print(f'  Melodic PC {prog:2d} ({inst_name:22s}): {len(zones):2d} zones')

    mel_out = {
        'bank': 'DREAM SAM5504 GMBK5X128 v4.10',
        'sampleRate': SR,
        'samples': mel_samples,
        'programs': mel_programs,
    }
    mel_path = OUT_DIR / 'sam5504_melodic.json'
    mel_path.write_text(json.dumps(mel_out, separators=(',', ':')), encoding='utf-8')
    print(f'Wrote {mel_path} ({mel_path.stat().st_size / 1024 / 1024:.2f} MB, {len(mel_samples)} unique WAVs)')

    # ------------------------------------------------------------------
    # 2. Drum SAM5504 Bank (All 8 musical drum kits, Active="1" only, deduplicated WAVs)
    # ------------------------------------------------------------------
    drum_samples: dict[str, str] = {}
    drum_sample_key_to_id: dict[tuple, str] = {}
    drum_kits: dict[str, dict] = {}

    for pc, kit_name, xdd_file in DRUM_KITS:
        txt = (XDD_DIR / xdd_file).read_text(encoding='utf-8', errors='replace')
        keys_map: dict[str, dict] = {}
        for m in re.finditer(r'<Instrument ([^>]*)/>', txt):
            a = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
            if a.get('Active', '1') != '1':
                continue
            key = int(a.get('Key', -1))
            if key not in DRUM_KEYS:
                continue
            nm = html.unescape(a.get('Name', ''))
            dinst = by_name.get(nm)
            if dinst is None:
                continue
            regs = collect_regions(bank, dinst, starts)
            if not regs:
                continue
            # Pick the primary full-velocity region (highest mixer gain among vel==127 splits)
            vel127 = [r for r in regs if r['vel'] >= 120] or regs
            r = max(
                vel127,
                key=lambda x: max(x['pb'].mixer_gain_l_db or -60.0, x['pb'].mixer_gain_r_db or -60.0),
            )
            pb = r['pb']
            frames = np.asarray(r['frames'], dtype=np.int16)
            loop = r['loop']
            # Cap extremely long unlooped tails cleanly at 2.1s (loops stay exact!)
            if not loop and len(frames) > int(SR * 2.1):
                frames = frames[: int(SR * 2.1)].copy()
                fade = min(4800, len(frames) // 4)
                frames[-fade:] = (frames[-fade:] * np.linspace(1.0, 0.0, fade)).astype(np.int16)

            skey = (pb.sample_start_addr, len(frames), loop)
            if skey not in drum_sample_key_to_id:
                sid = f'd{len(drum_samples)}'
                drum_sample_key_to_id[skey] = sid
                drum_samples[sid] = pcm_to_wav_b64(frames, SR)
            sid = drum_sample_key_to_id[skey]

            # Pitch offset for shared pitched-percussion waveforms in SAM5504:
            # - Concert Timpani (PC 48 keys 41..53): chromatic F2..F3 around root ~39.13
            # - TR-808 Bass/Toms/Congas (shared 30ms sine wave, root ~33.07): pitched per GM key
            pitch_semi = float(int(a.get('CoarseTune', 0) or 0)) + float(a.get('FineTune', 0) or 0) / 100.0
            if nm == 'Concert Timpani' and r['root'] is not None:
                pitch_semi += key - float(r['root'])
            elif nm.startswith('808 ') and ('Tom' in nm or 'Conga' in nm):
                # 808 Bass Drum sits at key 36; Toms (41..50) & Congas (62..64) pitch up cleanly above it
                tom_offsets = {
                    41: 4.0, 43: 6.5, 45: 9.0, 47: 11.5, 48: 14.0, 50: 16.5,
                    62: 24.0, 63: 20.5, 64: 17.5,
                }
                pitch_semi += tom_offsets.get(key, 0.0)

            # Choke groups (Hi-Hat=1, Triangle=5, Surdo=6)
            choke = 0
            gm_grp = re.match(r'Group(\d+)', a.get('Group', '') or '')
            if gm_grp:
                choke = int(gm_grp.group(1)) + 1
            elif (pc != 48 and key in (42, 44, 46)) or (pc == 48 and key in (27, 28, 29)):
                choke = 1
            elif key in (80, 81):
                choke = 5
            elif key in (86, 87):
                choke = 6

            xdd_vol = float(a.get('Volume', 0) or 0)
            vol_db = round(max(-12.0, min(6.0, region_vol_db(pb) + xdd_vol)), 2)

            # Attack swell for Reverse Cymbal and soft Brush Swirl
            attack_sec = 0.0
            if 'Reverse Cymbal' in nm:
                attack_sec = 0.48
            elif nm == 'Brush Swirl':
                attack_sec = 0.032

            decay_sec = region_decay_sec(pb, r['root'], is_drum=True)
            if nm == 'Mute Surdo-X':
                decay_sec = 0.14
            elif nm == 'Open Surdo-X':
                decay_sec = 0.44
            elif nm == '808 Bass Drum':
                decay_sec = 0.52
            elif nm == 'Jazz Kick 1':
                decay_sec = 0.26
            elif nm == 'Kick Drum 1.1':
                decay_sec = 0.30
            elif nm.startswith('808 ') and ('Tom' in nm or 'Conga' in nm):
                decay_sec = 0.24
            elif nm == 'Brush Swirl':
                decay_sec = 0.42
            elif 'Reverse Cymbal' in nm:
                decay_sec = 0.12

            entry: dict = {
                's': sid,
                'name': nm,
                'volDb': vol_db,
                'decaySec': decay_sec,
            }
            if abs(pitch_semi) > 0.01:
                entry['pitch'] = round(pitch_semi, 2)
            if choke:
                entry['choke'] = choke
            if attack_sec > 0:
                entry['attackSec'] = attack_sec
            if loop:
                entry['loopStart'] = round(loop[0] / SR, 6)
                entry['loopEnd'] = round((loop[1] + 1) / SR, 6)
            fc = region_cutoff_hz(pb)
            if fc is not None:
                entry['cutoffHz'] = fc
            keys_map[str(key)] = entry

        drum_kits[str(pc)] = {'name': kit_name, 'keys': keys_map}
        print(f'  Drum PC {pc:2d} ({kit_name:18s}): {len(keys_map):2d} keys')

    drum_out = {
        'bank': 'DREAM SAM5504 GMBK5X128 v4.10',
        'sampleRate': SR,
        'samples': drum_samples,
        'kits': drum_kits,
    }
    drum_path = OUT_DIR / 'sam5504_drums.json'
    drum_path.write_text(json.dumps(drum_out, separators=(',', ':')), encoding='utf-8')
    print(f'Wrote {drum_path} ({drum_path.stat().st_size / 1024 / 1024:.2f} MB, {len(drum_samples)} unique WAVs)')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
