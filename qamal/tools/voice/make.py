"""Speaks what the voice in the game says (public/voice/kk.mp3) and notes where each saying stands in it (src/Config/voice.json).

The speaker is Piper with its Kazakh voice "ISSAI (high)", see LICENSE.txt beside this file. Neither belongs to the game: only the finished
recording does. Usage, in an environment of its own:

    pip install piper-tts imageio-ffmpeg numpy
    python tools/voice/make.py <folder with kk-issai-high.onnx and kk-issai-high.onnx.json>

Every saying is spoken several times, because a neural voice sometimes stumbles, and the recording that is most like all the others is
taken. Then it is made to sound as if it came over a radio set.
"""
import json
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parents[2]
SAID = {
    'go': ['Раунд басталды!', 'Кеттік!', 'Алға!'],
    'planted': ['Бомба қойылды!'],
    'defused': ['Бомба залалсыздандырылды!'],
    'att': ['Террористер жеңді!'],
    'def': ['Контр террористер жеңді!'],
    'lastMe': ['Жалғыз қалдыңыз!'],
    'lastMate': ['Бізден бір адам қалды!'],
    'lastFoe': ['Бір қарсылас қалды!'],
}
# a deep and calm one of the six speakers; how fast; how much each recording differs from the others
SPEAKER, PACE, LOOSE, LOOSE_LENGTH, TAKES = 1, 0.94, 0.5, 0.55, 11
GAP, BEFORE, AFTER = 0.3, 0.03, 0.09  # seconds of silence between two sayings, and what is kept of it at each of them


def features(x, rate):
    """Log energies in 24 bands, per 10 ms, without their mean: what is said, not how loud."""
    n, hop, bands = 512, rate // 100, 24
    mel = lambda f: 2595 * np.log10(1 + f / 700)
    edges = 700 * (10 ** (np.linspace(mel(120), mel(7000), bands + 2) / 2595) - 1) * n / rate
    bank = np.maximum(0, np.minimum((np.arange(n // 2 + 1) - edges[:-2, None]) / (edges[1:-1] - edges[:-2])[:, None], (edges[2:, None] - np.arange(n // 2 + 1)) / (edges[2:] - edges[1:-1])[:, None]))
    frames = np.stack([x[i:i + n] * np.hanning(n) for i in range(0, max(1, len(x) - n), hop)])
    f = np.log(np.abs(np.fft.rfft(frames, axis=1)) ** 2 @ bank.T + 1e-5)
    return f - f.mean(axis=0)


def distance(a, b):
    """How differently two recordings go, whatever their pace: dynamic time warping."""
    d = np.sqrt(((a[:, None] - b[None]) ** 2).sum(axis=2)); s = np.full((len(a) + 1, len(b) + 1), np.inf); s[0, 0] = 0
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            s[i, j] = d[i - 1, j - 1] + min(s[i - 1, j], s[i, j - 1], s[i - 1, j - 1])
    return s[-1, -1] / (len(a) + len(b))


def trimmed(x, rate):
    """Without the silence before and after."""
    n = rate // 100; e = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, len(x) - n, n)]); on = np.nonzero(e > 0.012 * max(1e-6, e.max()) + 0.003)[0]
    return x[max(0, (on[0] - 1) * n):min(len(x), (on[-1] + 3) * n)]


def filtered(x, rate, lo, hi):
    """Only what lies between two frequencies, with soft edges."""
    f = np.fft.rfft(x, 2 * len(x)); w = np.fft.rfftfreq(2 * len(x), 1 / rate); return np.fft.irfft(f / np.sqrt(1 + (lo / np.maximum(w, 1)) ** 6) / np.sqrt(1 + (w / hi) ** 8))[:len(x)]


def radio(x, rate, rng):
    """Narrow, pressed together and a little rough, with the breath of the set before and after."""
    x = filtered(x, rate, 260, 4600); w = np.hanning(rate // 25); level = np.sqrt(np.convolve(x ** 2, w / w.sum(), 'same')) + 0.02 * np.abs(x).max(); x = x / level ** 0.45; x /= np.abs(x).max(); x = np.tanh(1.9 * x)
    lead, tail = int(0.07 * rate), int(0.11 * rate); y = np.concatenate([np.zeros(lead), x, np.zeros(tail)]); hiss = filtered(rng.standard_normal(len(y)), rate, 900, 4200); hiss /= hiss.std()
    near = np.full(len(y), 0.0035); near[:lead] = np.linspace(0, 0.03, lead) ** 1; near[-tail:] = 0.04 * np.linspace(1, 0, tail) ** 2; y = y + hiss * near
    y *= 0.17 / np.sqrt((x ** 2).mean()); return np.clip(y, -0.97, 0.97)


def main():
    folder = Path(sys.argv[1]); voice = PiperVoice.load(folder / 'kk-issai-high.onnx'); rate = voice.config.sample_rate; rng = np.random.default_rng(7); parts, cuts, at = [], {}, 0.0
    config = SynthesisConfig(speaker_id=SPEAKER, length_scale=PACE, noise_scale=LOOSE, noise_w_scale=LOOSE_LENGTH)
    for word, texts in SAID.items():
        cuts[word] = []
        for text in texts:
            takes = [trimmed(np.concatenate([c.audio_float_array for c in voice.synthesize(text, config)]), rate) for _ in range(TAKES)]; f = [features(t, rate) for t in takes]
            apart = np.array([[distance(a, b) for b in f] for a in f]); best = int(apart.sum(axis=1).argmin()); x = radio(takes[best], rate, rng); sec = len(x) / rate
            print(f'{word:9} {text:28} {sec:.2f} s, take {best}, {apart[best].sum() / (TAKES - 1):.2f} from the others, the furthest one {apart.sum(axis=1).max() / (TAKES - 1):.2f}')
            parts += [np.zeros(int(GAP * rate)), x]; at += int(GAP * rate) / rate; cuts[word].append([round(at - BEFORE, 3), round(sec + BEFORE + AFTER, 3)]); at += sec
    parts.append(np.zeros(int(GAP * rate))); all_ = np.concatenate(parts); out = ROOT / 'public/voice/kk.mp3'; out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        with wave.open(f'{d}/all.wav', 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes((all_ * 32767).astype('<i2').tobytes())
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-i', f'{d}/all.wav', '-codec:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', '-id3v2_version', '0', str(out)], check=True)
    (ROOT / 'src/Config/voice.json').write_text(json.dumps({'length': round(len(all_) / rate, 3), 'cuts': cuts}, indent=2) + '\n'); print(out, out.stat().st_size, 'bytes')


main()
