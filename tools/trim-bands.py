"""Белые полосы на плакатах лавок (Август, 06.12, этап 5г-7): у части картинок рынка сверху или снизу «впечатано»
ровное кремовое поле с тонкой чертой рамки — на плитках карты «Город» оно видно светлой полосой. Здесь поле обрезается.

    python3 -I tools/trim-bands.py <папка исходников> public/art/market            # обрезать и пересохранить
    python3 -I tools/trim-bands.py <папка исходников> public/art/market --dry      # только показать, что обрежется

Исходники — PNG из папок соавтора (пути — в docs/ART.md, столбец «исходник»: М/M01.png, Z2/M23.png…). Поле — строки
у края, ровные (разброс яркости меньше 10) и светлые (ярче 200); черта рамки у самого края (тёмные строки) уходит вместе
с ним. Резка — до первой строки, где уже есть рисунок: ни одна строка с рисунком не теряется. Поле уже́ 24 строк не трогаем;
поле без черты рамки на границе с рисунком — это небо, не поле: не трогаем (07.12).
Ширина — не больше 1600 точек, как при первом переносе; webp, качество 82.
"""
import os, re, sys
from PIL import Image, ImageStat

ART_MD = os.path.join(os.path.dirname(__file__), '..', 'docs', 'ART.md')


def sources():
    """Код → исходник из таблицы файлов docs/ART.md: «| M01 | market | М/M01.png | 1536×1024 | 402 |»."""
    out = {}
    for line in open(ART_MD, encoding='utf-8'):
        m = re.match(r'\|\s*(M\d\d)\s*\|\s*market\s*\|\s*([^|]+?)\s*\|', line)
        if m: out[m.group(1)] = m.group(2)
    return out


def band(im, rows):
    """Сколько строк от края — рамка и ровное светлое поле (0 — поля нет)."""
    w = im.width
    def stat(y):
        st = ImageStat.Stat(im.crop((int(w * 0.03), y, int(w * 0.97), y + 1)))
        return st.mean[0], st.stddev[0]
    i = 0
    def flat(y):
        mean, sd = stat(y)
        return mean > 200 and sd < 10
    while i < 12 and not flat(rows[i]): i += 1   # черта рамки у самого края и переход от неё к полю
    start = i
    while i < len(rows) and flat(rows[i]): i += 1
    if i - start < 24: return 0
    # Поле кончается чертой рамки (тёмная ровная строка в пределах 4 строк). Нет черты — это нарисованное небо, не поле:
    # у Заповедника так срезало голову женщины (Август, 07.12).
    line = next((k for k in range(i, min(i + 4, len(rows))) if stat(rows[k])[0] < 120), None)
    return i if line is not None else 0


def main(src_dir, out_dir, dry):
    for code, rel in sorted(sources().items()):
        path = os.path.join(src_dir, rel)
        if not os.path.exists(path): print(code, 'нет исходника', rel, file=sys.stderr); continue
        rgb = Image.open(path).convert('RGB')
        grey = rgb.convert('L')
        h = grey.height
        top = band(grey, list(range(0, h // 2)))
        bottom = band(grey, list(range(h - 1, h // 2, -1)))
        if not top and not bottom: continue
        box = (0, top, rgb.width, h - bottom)
        print(f'{code}: {rgb.width}×{h} → сверху −{top}, снизу −{bottom} → {rgb.width}×{h - top - bottom}', file=sys.stderr)
        if dry: continue
        im = rgb.crop(box)
        if im.width > 1600: im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
        im.save(os.path.join(out_dir, code + '.webp'), 'WEBP', quality=82, method=6)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], '--dry' in sys.argv)
