"""Build the local footstep banks using the three original source archives.
See tools/hearing-audio.md for credits, checksums, and instructions. This is an
optional asset preparation step. Browser playback needs none of these packages.
"""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'hearing'
RATE = 44100
SOURCES = {
    'pack.zip': 'bf97f2f73eecae9ab89d75afb0561ca8bf6f92400b40618e6a58932ba4bcc7e5',
    'rpg.zip': '2550a4ae16bdff6072dd340b7ad6986def33b3d2006bd5a0bd954feaf668754e',
    'diffuse.zip': 'a48e73137390626ef1e45d1de6a4d98530c6aa570e71b40f7c4442241ed5fa22'
}


def load(folder, file):
    source = (folder / file).read_bytes()
    if hashlib.sha256(source).hexdigest() != SOURCES[file]:
        raise ValueError('Unexpected source file ' + file)
    return ZipFile(io.BytesIO(source))


def read(archive, path):
    x, sr = sf.read(io.BytesIO(archive.read(path)), always_2d=True)
    mono = np.mean(x, axis=1)
    return mono if sr == RATE else resample_poly(mono, RATE, sr)


def filtered(x, cutoff, order=2):
    return sosfilt(butter(order, cutoff, 'highpass', fs=RATE, output='sos'), x)


def norm(x):
    return x / np.sqrt(np.dot(x, x))


def pcm(x):
    if not np.all(np.isfinite(x)) or np.max(abs(x)) > 1:
        raise ValueError('Invalid PCM')
    return base64.b64encode(np.round(x * 32767).astype('<i2').tobytes()).decode('ascii')


def place(dst, src, peak, amount):
    offset = round(peak * RATE) - int(np.argmax(abs(src)))
    start = max(offset, 0)
    values = src[max(0, -offset):][:len(dst) - start].copy()
    values[:24] *= np.linspace(0, 1, 24)
    values[-440:] *= np.linspace(1, 0, 440)
    dst[start:start + len(values)] += norm(values) * amount


def compose(primary, secondary, surface, index):
    """Layer the sole contact, toe scuff and a quiet rustle before spatialisation."""
    sole = 'concrete' if surface == 'metal' else surface
    source = read(primary, f'kenney-impact-sounds/Audio/footstep_{sole}_{index:03}.ogg')
    scuffs = {'concrete': [0, 1, 2, 7], 'wood': [3, 8, 2, 0],
              'grass': [7, 8, 0, 1], 'snow': [4, 2, 9, 8], 'metal': [3, 7, 8, 1]}
    scuff = read(secondary, f'kenney-rpg-audio/Audio/footstep{scuffs[surface][index]:02}.ogg')
    cloth = read(secondary, f'kenney-rpg-audio/Audio/cloth{index + 1}.ogg')
    x = np.zeros(round(RATE * .34))
    attack = .047 + .003 * index
    place(x, filtered(source, 85), attack, 1)
    place(x, filtered(scuff, 350), attack + .013, .48)
    place(x, filtered(scuff, 2300), attack + .013, .22)
    place(x, filtered(cloth, 2600), attack + .048, .15)
    if surface == 'grass':
        place(x, filtered(source, 1550), attack + .032, .33)
    if surface == 'wood':
        place(x, filtered(source, 145), attack + .079, .23)
    if surface == 'snow':
        place(x, filtered(source, 1450), attack + .023, .26)
    if surface == 'metal':
        # A boot striking a suspended metal walkway. Retain the shoe transient
        # and layer damped panel resonance and a small higher-frequency rattle.
        for kind, cutoff, gain, delay, decay in [
                ('Plate_medium', 115, .78, .006, .14),
                ('Metal_medium', 320, .30, .013, .072),
                ('Metal_light', 1250, .11, .044, .037)]:
            layer = read(primary, f'kenney-impact-sounds/Audio/impact{kind}_{index:03}.ogg')
            layer = filtered(layer, cutoff) * np.exp(-np.arange(len(layer)) / (decay * RATE))
            place(x, layer, attack + delay, gain)
    x = np.tanh(norm(x) * 10)
    x[:440] *= np.linspace(0, 1, 440)
    x[-900:] *= np.linspace(1, 0, 900)
    return pcm(x * .9 / np.max(np.abs(x)))


def build(folder):
    OUT.mkdir(parents=True, exist_ok=True)
    with load(folder, 'diffuse.zip') as filters:
        data = {}
        for angle in range(0, 181, 15):
            path = f'elev0/H0e{angle:03}a.wav'
            h, hz = sf.read(io.BytesIO(filters.read(path)), dtype='int16')
            if h.shape != (128, 2) or hz != RATE:
                raise ValueError(path)
            data[str(angle)] = base64.b64encode(h.astype('<i2').tobytes()).decode('ascii')
        obj = dict(rate=RATE, impulses=data, samples={})
        (OUT / 'filters.js').write_text(
            '/* MIT Media Laboratory, 1994. Bill Gardner and Keith Martin. See tools/hearing-audio.md. */\n'
            'globalThis.DELTA_AUDIO = ' + json.dumps(obj, indent=2) + ';\n', encoding='utf-8')
    with load(folder, 'pack.zip') as a, load(folder, 'rpg.zip') as b:
        for key in ('concrete', 'wood', 'grass', 'snow', 'metal'):
            clips = [compose(a, b, key, i) for i in range(4)]
            (OUT / (key + '.js')).write_text(
                '/* Footsteps and cloth by Kenney, CC0. See tools/hearing-audio.md. */\n'
                f'globalThis.DELTA_AUDIO.samples.{key} = ' + json.dumps(clips, indent=2) + ';\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('archives', type=Path)
    build(parser.parse_args().archives)
