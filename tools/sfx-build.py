"""
Звуки стола (Август, 17.12) из свободных наборов → public/sfx/*.mp3 и public/sfx/LICENSES.md.

    python3 -I tools/sfx-build.py <free-sfx-library> <kenney-rpg-audio> <kenney-impact-sounds>

Наборы — все CC0 1.0: можно в коммерческой игре, упоминать автора не обязательно (но приятно — см. LICENSES.md).
- free-sfx-library — github.com/Robj1925/free-sfx-library, папка sounds/lavender-cc0-sounds:
  Ben Burnes «Books, Paper, Writing» и «Retail Therapy», NazdyNate «Electromagnetic Sounds» (у каждого _README.txt:
  «public domain (Creative Commons 0)»), Kenney «Casino Audio» и «Voiceover Pack» (License.txt: CC0, «personal and
  commercial projects»);
- Kenney «RPG Audio» — github.com/Boyquotes/kenney-rpg-audio-for-godot (LICENSE: CC0 1.0);
- Kenney «Impact Sounds» — github.com/Boyquotes/kenney-impact-sounds-for-godot (LICENSE: CC0 1.0).
Гомон рынка, затяжка, глоток и гул лампы собраны здесь из этих записей и шума; случайность с постоянным зерном —
повторный запуск даёт те же файлы.

Нужны numpy и ffmpeg (libmp3lame). MP3 — его понимают все браузеры, включая Safari.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 44100
OUT = Path('public/sfx')
rng = np.random.default_rng(1712)


# ── Ввод и вывод ─────────────────────────────────────────────────────────

def load(path: Path) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def save(x: np.ndarray, name: str, rate_kbps: int = 96) -> None:
    x = np.clip(x, -1, 1).astype(np.float32)
    ch = 1 if x.ndim == 1 else x.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(ch), '-ar', str(RATE), '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', f'{rate_kbps}k', str(OUT / f'{name}.mp3')],
                   input=x.tobytes(), check=True)


# ── Обработка ────────────────────────────────────────────────────────────

def sec(n: float) -> int:
    return int(round(n * RATE))


def fade(x: np.ndarray, a: float = 0.004, b: float = 0.04) -> np.ndarray:
    y = x.copy()
    na, nb = min(sec(a), len(y)), min(sec(b), len(y))
    if na:
        y[:na] *= np.linspace(0, 1, na)[:, None] if y.ndim > 1 else np.linspace(0, 1, na)
    if nb:
        y[-nb:] *= np.linspace(1, 0, nb)[:, None] if y.ndim > 1 else np.linspace(1, 0, nb)
    return y


def env_db(x: np.ndarray, win: float = 0.01) -> np.ndarray:
    m = x if x.ndim == 1 else x.mean(axis=1)
    k = max(1, sec(win))
    e = np.sqrt(np.convolve(m * m, np.ones(k) / k, mode='same'))
    return 20 * np.log10(e + 1e-9)


def trim(x: np.ndarray, below: float = 42, lead: float = 30, pre: float = 0.008) -> np.ndarray:
    """
    Срезать тишину по краям: в начале — всё тише пика на lead дБ (звук должен начаться сразу, как карта легла),
    в конце — тише на below дБ (затухание не обрубать).
    """
    db = env_db(x)
    top = 20 * np.log10(np.abs(x).max() + 1e-12)  # от пика сигнала, а не сглаженной громкости
    start = np.where(db > top - lead)[0]
    end = np.where(db > top - below)[0]
    if not len(start):
        return x
    return x[max(0, start[0] - sec(pre)):end[-1] + 1]


def loudest(x: np.ndarray, dur: float) -> np.ndarray:
    """Самый громкий кусок длиной dur (с запасом 15 мс до удара)."""
    n = sec(dur)
    if len(x) <= n:
        return x
    e = np.convolve(x * x, np.ones(n), mode='valid')
    i = int(np.argmax(e))
    return x[max(0, i - sec(0.015)): i + n]


def peak(x: np.ndarray, db: float) -> np.ndarray:
    return x * (10 ** (db / 20) / (np.abs(x).max() + 1e-12))


def band(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Полосовой фильтр в частотной области с плавными краями (октава на скат)."""
    if x.ndim > 1:
        return np.stack([band(x[:, c], lo, hi) for c in range(x.shape[1])], axis=1)
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / RATE)
    lf = np.log2(np.maximum(f, 1))
    mask = np.ones_like(f)
    if lo > 0:
        mask *= np.clip(lf - np.log2(lo) + 1, 0, 1)
    if hi < RATE / 2:
        mask *= np.clip(np.log2(hi) - lf + 1, 0, 1)
    mask = 0.5 - 0.5 * np.cos(np.pi * mask)
    return np.fft.irfft(np.fft.rfft(x) * mask, n)


def convolve(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    n = len(x) + len(ir) - 1
    size = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[:n]


def reverb(x: np.ndarray, t60: float, mix: float, seed: int = 7) -> np.ndarray:
    """Комната: свёртка с затухающим шумом (у каналов свой шум — стерео шире)."""
    r = np.random.default_rng(seed)
    t = np.arange(sec(t60)) / RATE
    decay = np.exp(-6.9 * t / t60)
    chans = [x] if x.ndim == 1 else [x[:, c] for c in range(x.shape[1])]
    wet = []
    for c in chans:
        ir = r.standard_normal(len(t)) * decay
        ir = band(ir, 200, 6000)
        ir /= np.sqrt((ir ** 2).sum())
        wet.append(convolve(c, ir)[:len(c)])
    w = wet[0] if x.ndim == 1 else np.stack(wet, axis=1)
    return (1 - mix) * x + mix * w


def speed(x: np.ndarray, k: float) -> np.ndarray:
    """Быстрее/медленнее вместе с высотой (как магнитофон)."""
    n = int(len(x) / k)
    return np.interp(np.arange(n) * k, np.arange(len(x)), x)


def pink(n: int) -> np.ndarray:
    w = rng.standard_normal(n)
    f = np.fft.rfftfreq(n, 1 / RATE)
    s = np.fft.rfft(w) / np.sqrt(np.maximum(f, 20))
    p = np.fft.irfft(s, n)
    return p / np.abs(p).max()


def put(out: np.ndarray, clip: np.ndarray, at: int, gain: float, pan: float = 0.0) -> None:
    """Положить моно-клип в стерео-дорожку (с краю обрезается)."""
    if at >= len(out):
        return
    if at < 0:
        clip, at = clip[-at:], 0
    clip = clip[:len(out) - at]
    left, right = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    out[at:at + len(clip), 0] += clip * gain * left
    out[at:at + len(clip), 1] += clip * gain * right


def loop(x: np.ndarray, cross: float) -> np.ndarray:
    """Бесшовная петля: хвост длиной cross вплетается в начало."""
    n = sec(cross)
    body = x[:-n].copy()
    t = np.linspace(0, 1, n)[:, None]
    body[:n] = body[:n] * np.sqrt(t) + x[-n:] * np.sqrt(1 - t)
    return body


# ── Звуки ────────────────────────────────────────────────────────────────

def short(x: np.ndarray, dur: float | None = None, level: float = -3) -> np.ndarray:
    y = trim(loudest(x, dur) if dur else x)
    return fade(peak(y, level))


def build(lib: Path, rpg: Path, impact: Path) -> list[str]:
    lav = lib / 'sounds' / 'lavender-cc0-sounds'
    paper = lav / 'bb - Books Paper Writing (Jan 2021)'
    retail = lav / 'BB_Retail Therapy Sample Pack'
    casino = lav / 'kenney_casinoaudio' / 'Audio'
    em = lav / 'Micro Pack - NazdyNate - Electromagnetic Sounds'
    voices = lav / 'kenney_voiceoverpack'
    rpg = rpg / 'addons' / 'kenney rpg audio'
    impact = impact / 'addons' / 'kenney impact sounds'
    made = []

    def out(x: np.ndarray, name: str, kbps: int = 96) -> None:
        save(x, name, kbps)
        made.append(name)

    # Карта легла на стол — лист перевернулся.
    out(short(load(rpg / 'book_flip_2.ogg'), level=-4), 'page-1')
    out(short(load(rpg / 'book_flip_3.ogg'), level=-4), 'page-2')
    out(short(load(paper / 'Page Turn 1.wav'), 0.6, -4), 'page-3')
    out(short(load(paper / 'Page Turn 3.wav'), 0.6, -4), 'page-4')
    # Карту убрали в архив — лист уходит.
    out(short(load(rpg / 'book_flip_1.ogg'), level=-6), 'page-out-1')
    out(short(load(retail / 'Flipping Pages 3.wav'), 0.45, -6), 'page-out-2')
    out(short(load(paper / 'Page Turn Fast.wav'), 0.45, -6), 'page-out-3')
    # Вкладки дела — шорох листов в папке.
    out(short(load(paper / 'Riffle Pages 2.wav'), 0.4, -8), 'tab-1')
    out(short(load(paper / 'Riffle Pages 3.wav'), 0.4, -8), 'tab-2')
    out(short(load(retail / 'Shoofing Papers 1.wav'), 0.4, -8), 'tab-3')
    # Печать: глухой удар резины о стол и шлепок по бумаге.
    for i, (thud, tap) in enumerate([('Beefy Thud 1.wav', 'Softcover Tap 2.wav'), ('Beefy Thud 2.wav', 'Hardcover Tap 2.wav'),
                                     ('Good Thunk 1.wav', 'Softcover Tap 1.wav')], 1):
        a = band(trim(load(retail / thud)), 40, 1400)
        b = band(trim(load(paper / tap)), 300, 9000)
        n = max(len(a), len(b) + sec(0.006))
        s = np.zeros(n)
        s[:len(a)] += peak(a, -6)
        s[sec(0.006):sec(0.006) + len(b)] += peak(b, -9)
        out(fade(peak(s[:sec(0.45)], -2), b=0.08), f'stamp-{i}')
    # Кость игрока упала на стол.
    for i, f in enumerate(['dieThrow1.ogg', 'dieThrow2.ogg', 'dieThrow3.ogg'], 1):
        out(short(load(casino / f), level=-4), f'die-{i}')

    out(market(voices, rpg, impact, retail), 'market', 96)
    out(lamp(em), 'lamp', 64)
    out(drag(), 'drag', 64)
    out(sip(retail), 'sip', 64)
    return made


def market(voices: Path, rpg: Path, impact: Path, retail: Path, seconds: float = 32, cross: float = 3) -> np.ndarray:
    """
    Гомон рынка: два десятка «покупателей» — реплики Voiceover Pack, перевёрнутые (речь без слов, как чужой язык),
    растянутые и сдвинутые по высоте, вдали за прилавками; сверху — монеты, шаги, посуда, шорох. Петля без шва.
    """
    clips = [trim(load(p), 40) for p in sorted((voices / 'Male').glob('*.ogg')) + sorted((voices / 'Female').glob('*.ogg'))]
    n = sec(seconds + cross)
    talk = np.zeros((n, 2))
    for _ in range(16):
        voice = rng.uniform(0.84, 1.14)  # у каждого свой тембр
        pan, gain = rng.uniform(-0.85, 0.85), rng.uniform(0.18, 0.55)
        t = rng.uniform(-1.5, 1.5)
        while t < seconds + cross:
            c = clips[rng.integers(len(clips))]
            c = c[::-1] if rng.random() < 0.8 else c
            c = fade(speed(c, voice * rng.uniform(0.96, 1.04)), 0.03, 0.08)
            put(talk, peak(c, -6), sec(t), gain * rng.uniform(0.6, 1.0), pan)
            t += len(c) / RATE + rng.uniform(0.12, 1.4)
    talk = reverb(band(talk, 170, 2600), 1.2, 0.38)
    bed = band(pink(n), 220, 1100)
    bed *= 0.5 + 0.5 * np.interp(np.arange(n), np.linspace(0, n, 12), rng.uniform(0.4, 1, 12))
    sprinkle = np.zeros((n, 2))
    coins = [trim(load(rpg / f)) for f in ('handle_coins.ogg', 'handle_coins_2.ogg')]
    steps = [trim(load(p)) for p in sorted(impact.glob('footstep_concrete_*.ogg')) + sorted(impact.glob('footstep_wood_*.ogg'))]
    things = [trim(load(retail / f)) for f in ('Ceramic Bowl 2.wav', 'Ceramic Bowl 5.wav', 'Silverware Ting 1.wav', 'Silverware Ting 3.wav')]
    cloth = [trim(load(rpg / f)) for f in ('cloth_1.ogg', 'cloth_3.ogg', 'cloth_4.ogg')]
    t = 0.6
    while t < seconds + cross:
        kind = rng.choice(['coins', 'steps', 'thing', 'cloth'], p=[0.3, 0.35, 0.2, 0.15])
        pan = rng.uniform(-0.9, 0.9)
        if kind == 'steps':
            pace, k = rng.uniform(0.45, 0.6), rng.integers(3, 7)
            for j in range(k):
                put(sprinkle, peak(steps[rng.integers(len(steps))], -6), sec(t + j * pace), 0.12, pan)
        else:
            pool = {'coins': coins, 'thing': things, 'cloth': cloth}[kind]
            put(sprinkle, peak(pool[rng.integers(len(pool))], -6), sec(t), {'coins': 0.22, 'thing': 0.14, 'cloth': 0.12}[kind], pan)
        t += rng.uniform(1.2, 3.4)
    sprinkle = reverb(band(sprinkle, 120, 7000), 0.9, 0.3, seed=11)
    mix = talk + 0.05 * np.stack([bed, np.roll(bed, sec(0.37))], axis=1) + sprinkle
    mix = loop(mix, cross)
    return fade(peak(mix, -5), 0, 0)


def lamp(em: Path) -> np.ndarray:
    """
    Лампа барахлит (2,2 с): сетевой гул и электрический треск; на провалах света — щелчок и тишина. Те же моменты
    провалов, что в анимации .g-flicker (ui/game/idle.css): 0,10–0,22 с, 0,75–0,85 с, 1,60–1,90 с.
    """
    dur = 2.2
    n = sec(dur)
    t = np.arange(n) / RATE
    hum = sum(np.sin(2 * np.pi * 50 * k * t + rng.uniform(0, 6)) / k ** 1.3 for k in range(1, 14))
    hum = band(hum, 90, 2500) * 0.5
    room = load(em / 'NazdyNate - EM Room Noise 1.wav')
    room = band(np.resize(room, n), 60, 4000)
    sig = peak(hum, -14) + peak(room, -20)
    gate = np.ones(n)
    for a, b in ((0.10, 0.22), (0.75, 0.85), (1.60, 1.90)):
        gate[sec(a):sec(b)] = 0.08
        for edge in (a, b):  # щелчок контакта
            k = sec(edge)
            click = rng.standard_normal(sec(0.012)) * np.exp(-np.arange(sec(0.012)) / sec(0.002))
            sig[k:k + len(click)] += 0.25 * band(click, 1500, 9000)
    gate = np.convolve(gate, np.ones(sec(0.006)) / sec(0.006), mode='same')
    return fade(peak(sig * gate, -8), 0.12, 0.25)


def drag() -> np.ndarray:
    """Затяжка (3,6 с): треск табака на вдохе, пауза, выдох — тихо, в стороне."""
    n = sec(3.6)
    out = np.zeros(n)
    inhale = band(rng.standard_normal(sec(1.3)), 700, 3600) * np.linspace(0.15, 1, sec(1.3)) ** 0.6
    out[:sec(1.3)] += 0.32 * inhale / np.abs(inhale).max()
    crackle = np.zeros(sec(1.4))
    for at in np.sort(rng.uniform(0.05, 1.3, 42)):
        k = sec(at)
        c = rng.standard_normal(sec(0.004)) * np.exp(-np.arange(sec(0.004)) / sec(0.0008))
        crackle[k:k + len(c)] += c * rng.uniform(0.2, 1)
    out[:len(crackle)] += 0.18 * band(crackle, 2000, 8000)
    exhale = band(rng.standard_normal(sec(1.9)), 160, 1500)
    e = np.minimum(np.arange(sec(1.9)) / sec(0.12), 1) * np.exp(-np.arange(sec(1.9)) / sec(0.75))
    out[sec(1.7):sec(1.7) + sec(1.9)] += 0.28 * exhale * e / np.abs(exhale).max()
    return fade(peak(reverb(out, 0.5, 0.2, seed=3), -12), 0.05, 0.3)


def sip(retail: Path) -> np.ndarray:
    """Глоток чая (2,0 с): втянул с ложки края, глотнул, чашка легла на блюдце."""
    n = sec(2.0)
    out = np.zeros(n)
    slurp_n = sec(0.3)
    s = rng.standard_normal(slurp_n)
    s = band(s, 900, 5200) * np.abs(np.convolve(rng.standard_normal(slurp_n), np.ones(sec(0.01)) / sec(0.01), mode='same'))
    s *= np.sin(np.linspace(0, np.pi, slurp_n)) ** 0.5
    out[:slurp_n] += 0.5 * s / np.abs(s).max()
    for at in rng.uniform(0.03, 0.27, 4):  # пузырьки
        k = sec(at)
        tt = np.arange(sec(0.025)) / RATE
        f = rng.uniform(450, 900)
        out[k:k + len(tt)] += 0.12 * np.sin(2 * np.pi * f * tt * (1 + 3 * tt)) * np.exp(-tt / 0.008)
    tt = np.arange(sec(0.09)) / RATE  # глоток
    gulp = np.sin(2 * np.pi * (120 - 400 * tt) * tt) * np.exp(-tt / 0.03)
    out[sec(0.62):sec(0.62) + len(tt)] += 0.35 * gulp
    cup = trim(load(retail / 'Ceramic Bowl 1.wav'))[:sec(0.7)]
    out[sec(1.15):sec(1.15) + len(cup)] += peak(cup, -10)
    return fade(peak(reverb(out, 0.4, 0.15, seed=5), -10), 0.01, 0.2)


LICENSES = """# Звуки стола: откуда и на каких условиях

Все исходные записи — **CC0 1.0** (общественное достояние): можно использовать в коммерческой игре, менять, продавать;
упоминать авторов не обязательно, но мы упоминаем. Сборка: `python3 -I tools/sfx-build.py` (описание — в начале файла).

| Файлы | Источник | Автор | Лицензия |
|---|---|---|---|
| page-1, page-2, page-out-1; в гомоне — монеты, ткань | Kenney «RPG Audio» | Kenney Vleugels (kenney.nl) | CC0 1.0 |
| die-1…3 | Kenney «Casino Audio» | Kenney Vleugels | CC0 1.0 |
| в гомоне — шаги | Kenney «Impact Sounds» | Kenney Vleugels | CC0 1.0 |
| в гомоне — голоса (перевёрнуты, растянуты, вдали) | Kenney «Voiceover Pack» | Kenney Vleugels; голоса — Jeffrey M. Smith, Giselle | CC0 1.0 |
| page-3, page-4, page-out-3, tab-1, tab-2; в печати — шлепок | «Books, Paper, Writing» (Jan 2021) | Ben Burnes (Abstraction) | CC0 1.0 |
| page-out-2, tab-3; в печати — удар; в глотке — чашка; в гомоне — посуда | «Retail Therapy Sample Pack» | Ben Burnes (Abstraction) | CC0 1.0 |
| в лампе — гул комнаты | «Electromagnetic Sounds» (Micro Pack) | NazdyNate | CC0 1.0 |
| market, lamp, drag, sip — сведение и синтез | собрано в проекте «Жизнь» | — | без ограничений |

Наборы взяты из github.com/Robj1925/free-sfx-library (лицензии — в licenses/lavender-cc0-sounds/…),
github.com/Boyquotes/kenney-rpg-audio-for-godot и github.com/Boyquotes/kenney-impact-sounds-for-godot (LICENSE: CC0 1.0).
"""


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)
    names = build(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
    (OUT / 'LICENSES.md').write_text(LICENSES, encoding='utf-8')
    print('готово:', ', '.join(names))
