"""
"Bakultola" — an original, gentle piano + strings piece (~73 s) written for the
memory. Fully synthesised, so it is free to use anywhere.

    pip install numpy scipy
    python scripts/music/compose.py public/audio/bakultola.wav
    ffmpeg -i public/audio/bakultola.wav -b:a 128k public/audio/bakultola.mp3
"""
import sys
import numpy as np
from scipy.signal import fftconvolve

SR = 44100
BPM = 64
BEAT = 60 / BPM
BAR = 4 * BEAT

# chord per bar (MIDI notes, root first)
B, G, D, A, E = 47, 43, 50, 45, 52
CHORDS = [
    ("Bm", [47, 54, 59, 62]), ("G", [43, 50, 55, 59]), ("D", [50, 57, 62, 66]), ("A", [45, 52, 57, 61]),
    ("Bm", [47, 54, 59, 62]), ("G", [43, 50, 55, 59]), ("D", [50, 57, 62, 66]), ("A/C#", [49, 52, 57, 64]),
    ("Em", [40, 47, 52, 55]), ("G", [43, 50, 55, 59]), ("D", [50, 57, 62, 66]), ("A", [45, 52, 57, 61]),
    ("Bm", [47, 54, 59, 62]), ("G", [43, 50, 55, 59]), ("Em", [40, 47, 52, 55]), ("Asus", [45, 52, 57, 62]),
    ("D", [50, 57, 62, 66]), ("G", [43, 50, 55, 59]), ("Dsus", [50, 57, 62, 67]), ("D", [50, 57, 62, 66]),
]
# melody: (bar, beat, midi, beats)
MEL = [
    (2, 0, 74, 1.5), (2, 1.5, 73, 0.5), (2, 2, 71, 2),
    (3, 0, 69, 3), (3, 3, 71, 1),
    (4, 0, 74, 1.5), (4, 1.5, 76, 0.5), (4, 2, 78, 2),
    (5, 0, 76, 1), (5, 1, 74, 1), (5, 2, 71, 2),
    (6, 0, 74, 1.5), (6, 1.5, 73, 0.5), (6, 2, 69, 2),
    (7, 0, 73, 2), (7, 2, 76, 2),
    (8, 0, 79, 1.5), (8, 1.5, 78, 0.5), (8, 2, 76, 2),
    (9, 0, 74, 1.5), (9, 1.5, 76, 0.5), (9, 2, 79, 2),
    (10, 0, 78, 2), (10, 2, 81, 2),
    (11, 0, 81, 1), (11, 1, 79, 1), (11, 2, 76, 1), (11, 3, 73, 1),
    (12, 0, 74, 1.5), (12, 1.5, 76, 0.5), (12, 2, 78, 2),
    (13, 0, 79, 2), (13, 2, 74, 2),
    (14, 0, 76, 1.5), (14, 1.5, 74, 0.5), (14, 2, 71, 2),
    (15, 0, 73, 3), (15, 3, 76, 1),
    (16, 0, 78, 2), (16, 2, 74, 2),
    (17, 0, 71, 1.5), (17, 1.5, 74, 0.5), (17, 2, 79, 2),
    (18, 0, 78, 1), (18, 1, 76, 1), (18, 2, 74, 2),
    (19, 0, 74, 4),
]

N = int(SR * (len(CHORDS) * BAR + 6))
out = np.zeros((2, N), np.float32)


def f(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(N, i + len(sig))
    l = np.cos((pan + 1) * np.pi / 4)
    r = np.sin((pan + 1) * np.pi / 4)
    out[0, i:j] += sig[: j - i] * l * gain
    out[1, i:j] += sig[: j - i] * r * gain


def piano(m, dur, vel=0.6):
    length = dur + 2.5
    t = np.arange(int(length * SR)) / SR
    fr = f(m)
    s = np.zeros_like(t)
    for h in range(1, 9):
        inh = fr * h * np.sqrt(1 + 0.0004 * h * h)
        if inh > 9000:
            break
        decay = np.exp(-t * (0.9 + 0.55 * h) * (1 + (m - 60) / 60))
        s += np.sin(2 * np.pi * inh * t + h) * decay / (h ** 1.25)
    att = np.minimum(1, t / 0.004)
    rel = np.where(t > dur, np.exp(-(t - dur) * 3.5), 1.0)
    hammer = np.random.default_rng(m).standard_normal(len(t)) * np.exp(-t * 90) * 0.04
    return ((s * att * rel) + hammer) * vel * 0.32


def strings(ms, dur, vel=0.5):
    t = np.arange(int((dur + 2.0) * SR)) / SR
    s = np.zeros_like(t)
    for k, m in enumerate(ms):
        for d in (-0.07, 0.0, 0.08):
            fr = f(m) * 2 ** (d / 12)
            vib = 1 + 0.003 * np.sin(2 * np.pi * 5.2 * t + k)
            ph = 2 * np.pi * np.cumsum(fr * vib) / SR
            for h in range(1, 6):
                s += np.sin(h * ph + k) / (h ** 1.6)
    env = np.minimum(1, t / 1.6) * np.where(t > dur, np.exp(-(t - dur) * 1.6), 1.0)
    return s * env * vel * 0.02


rng = np.random.default_rng(7)
for bi, (_, ch) in enumerate(CHORDS):
    t0 = bi * BAR
    root, fifth, octv, third = ch[0], ch[1], ch[2], ch[3]
    # left-hand arpeggio in eighths: root fifth octave third octave fifth ...
    pattern = [root, fifth, octv, third, octv + 7 if octv + 7 < 76 else octv, third, octv, fifth]
    for k, m in enumerate(pattern):
        dyn = 0.42 + 0.12 * np.sin(np.pi * bi / len(CHORDS)) + rng.uniform(-0.03, 0.03)
        if bi >= len(CHORDS) - 1 and k > 3:
            break
        add(piano(m, BEAT * 0.9, dyn * (1.1 if k == 0 else 0.85)), t0 + k * BEAT / 2 + rng.uniform(0, 0.008), pan=-0.25 + 0.06 * (k % 3))
    # strings enter at bar 5, swell through the middle, fade at the end
    if bi >= 4:
        swell = 0.6 + 0.5 * np.sin(np.pi * min(1, (bi - 4) / 11))
        if bi >= 17:
            swell *= 0.65
        add(strings([n - 12 for n in ch[:3]] + [ch[3]], BAR, swell), t0, pan=0.15)

for bar, beat, m, beats in MEL:
    vel = 0.5 + 0.12 * np.sin(np.pi * bar / len(CHORDS))
    add(piano(m, beats * BEAT, vel), bar * BAR + beat * BEAT + rng.uniform(0, 0.01), pan=0.2)
    if 8 <= bar <= 15:
        add(piano(m - 12, beats * BEAT, vel * 0.35), bar * BAR + beat * BEAT, pan=0.1)

# final soft chord
add(piano(62, 4, 0.35), len(CHORDS) * BAR - BAR * 0.0)
add(piano(66, 4, 0.3), len(CHORDS) * BAR + 0.05)
add(piano(69, 4, 0.28), len(CHORDS) * BAR + 0.1)

# reverb: a soft hall
irl = int(SR * 3.2)
tt = np.arange(irl) / SR
ir = rng.standard_normal((2, irl)).astype(np.float32) * np.exp(-tt * 2.1) * 0.06
ir[:, : int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))
wet = np.stack([fftconvolve(out[c], ir[c])[:N] for c in range(2)])
mix = out * 0.8 + wet * 0.55
# gentle fade in/out and normalise
fade_in = np.minimum(1, np.arange(N) / (SR * 1.5))
fade_out = np.clip((N - np.arange(N)) / (SR * 4.0), 0, 1)
mix *= fade_in * fade_out
mix /= np.max(np.abs(mix)) + 1e-9
mix *= 0.85
pcm = (mix.T * 32767).astype(np.int16)

path = sys.argv[1] if len(sys.argv) > 1 else "bakultola.wav"
import wave

with wave.open(path, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("wrote", path, N / SR, "s")
