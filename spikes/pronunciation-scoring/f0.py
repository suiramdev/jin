"""F0 extraction and contour normalisation shared by the experiments."""
import numpy as np, librosa, soundfile as sf

SR, HOP = 16000, 160  # 10 ms frames

def load(path):
    y, sr = sf.read(path, dtype="float32")
    assert sr == SR
    return y

def f0(y):
    """YIN F0 in Hz per 10 ms frame, NaN where unvoiced."""
    # plain YIN (what a small TS/WASM tracker would run); voicing from energy, then octave repair
    f = librosa.yin(y, fmin=50, fmax=500, sr=SR, frame_length=1024, hop_length=HOP)
    rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=HOP)[0][:len(f)]
    on = rms > 0.15 * rms.max()
    f = f.copy()
    # repair octave jumps: keep each frame within ~7 semitones of the previous voiced frame
    prev = None
    for i in np.where(on)[0]:
        if prev is not None:
            while f[i] > prev * 1.5: f[i] /= 2
            while f[i] < prev / 1.5: f[i] *= 2
        prev = f[i]
    f = np.where(on, f, np.nan)
    # 5-frame median smoothing over voiced frames
    g = f.copy()
    for i in np.where(on)[0]:
        w = f[max(0, i - 2):i + 3]; g[i] = np.nanmedian(w)
    return g

def semitones(f, ref_hz):
    return 12 * np.log2(f / ref_hz)

def nucleus(f):
    """Longest voiced run: the tone-bearing part of a monosyllable."""
    v = ~np.isnan(f)
    best, cur, start, best_span = 0, 0, 0, (0, 0)
    for i, x in enumerate(np.append(v, False)):
        if x:
            if cur == 0: start = i
            cur += 1
        else:
            if cur > best: best, best_span = cur, (start, i)
            cur = 0
    return f[best_span[0]:best_span[1]]

def resample(c, n=12):
    return np.interp(np.linspace(0, len(c) - 1, n), np.arange(len(c)), c)

def utterance_contour(f):
    """Voiced span of an utterance with short unvoiced gaps (consonants) interpolated."""
    idx = np.where(~np.isnan(f))[0]
    if len(idx) < 3: return None
    g = f[idx[0]:idx[-1] + 1]
    x = np.arange(len(g)); ok = ~np.isnan(g)
    return np.interp(x, x[ok], g[ok])
