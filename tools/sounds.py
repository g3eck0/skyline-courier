# Cuts the rain and thunder recordings into loops and one-shots. Sources and licences are in assets/CREDITS.md.
#   blender -b --factory-startup -P tools/sounds.py -- RAW_DIR ASSET_DIR
import aud, sys, os
import numpy as np

RAW, OUT = sys.argv[sys.argv.index('--') + 1:]
RATE, PAD = 44100, 4410  # the player loops inside a tenth of a second of padding, which hides the gap mp3 adds


def load(name, stereo=True):
    d = aud.Sound(f'{RAW}/{name}').resample(RATE, True).data()
    return d if d.shape[1] == 2 else np.repeat(d, 2, 1) if stereo else d


def cut(x, low, high):
    """Band limits with gentle edges."""
    f, X = np.fft.rfftfreq(len(x), 1 / RATE), np.fft.rfft(x, axis=0)
    return np.fft.irfft(X * (1 / np.sqrt(1 + (low / np.maximum(f, 1)) ** 6) / np.sqrt(1 + (f / high) ** 6))[:, None], len(x), axis=0)


def calmest(x, secs):
    """Start of the steadiest stretch: no thunder, no bumps."""
    b = RATE // 4; e = np.array([np.sqrt((x[i:i + b] ** 2).mean()) for i in range(0, len(x) - b, b)]); n = int(secs * 4)
    best = min(range(4, len(e) - n - 4), key=lambda i: e[i:i + n].std() / e[i:i + n].mean() + .3 * e[i:i + n].max() / e[i:i + n].mean())
    print('steady from', best / 4, 's, spread', (e[best:best + n].std() / e[best:best + n].mean()).round(3)); return best * b


def loop(x, secs, fade=2.5):
    a, n, k = calmest(x, secs + fade), int(secs * RATE), int(fade * RATE); y = x[a:a + n + k].copy()
    t = np.linspace(0, np.pi / 2, k)[:, None]; y[:k] = y[:k] * np.sin(t) + y[n:n + k] * np.cos(t); return y[:n]


def save(name, x, rate, wrap=False):
    if wrap: x = np.concatenate([x[-PAD:], x, x[:PAD]])
    f = f'{OUT}/{name}.mp3'; aud.Sound.buffer(x.astype(np.float32), RATE).write(f, RATE, x.shape[1], aud.FORMAT_S16, aud.CONTAINER_MP3, aud.CODEC_MP3, rate); print(name, round(len(x) / RATE, 2), 's', os.path.getsize(f) // 1000, 'kB')


level = lambda x, to: x * to / np.sqrt((x ** 2).mean())
save('rain_light', level(loop(cut(load('light.wav'), 90, 15000), 24), .07), 128000, True)
h = level(loop(cut(load('rain1.ogg', False), 70, 14000), 20), .08); side = np.roll(h, len(h) // 2, 0)  # one microphone, so the other ear hears another moment of the same shower
save('rain_heavy', np.concatenate([h * .92 + side * .38, side * .92 + h * .38], 1), 128000, True)
for i, (f, a, b) in enumerate((('rt.ogg', 2.2, 12.5), ('ver2.ogg', 3.2, 13), ('ver2.ogg', 9.2, 20))):
    x = cut(load(f, False), 28, 2600)[int(a * RATE):int(b * RATE)]; n = len(x); t = np.arange(n) / RATE
    x = x * np.minimum(1, t / .25)[:, None] * np.minimum(1, (t[-1] - t) / 4.5)[:, None] ** 1.6; save(f'thunder{i}', x * .85 / abs(x).max(), 96000)
