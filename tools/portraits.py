"""Портреты в деле по расе, полу, возрасту и классу (Август, 13.12) — из архивов «Гравюры расы1…4».

    python3 -I tools/portraits.py <папка с распакованными архивами> public/art/portraits

В архивах — папки «R01 Лирены» … «R07 Аэлы» по 18 гравюр (на каждый пол: ребёнок, юный, взрослый — шесть классов,
пожилой) и «R0 Бюро» (16 служебных портретов: восемь должностей Бюро, женщина и мужчина — задел, в игре пока нет).
Имена файлов писались вручную («взросилый», «Кэсс»/«Кесс», «Ванея»/«Ванэи», «старый»/«пожилой»), поэтому разбор — по
смыслу: пол — по прилагательному («взрослая», «юная», «пожилая», «старая») или по имени («Лиренка», «Тальва»…),
возраст — «ребенок» / «юн» / «взрос» / «пожил» или «стар», класс — в скобках.

Выход: <выход>/R01/m-child.webp, f-youth.webp, m-adult-narod.webp … f-old.webp (400 × 400, WebP 80);
<выход>/bureau/01-f.webp … 08-m.webp. Каждой расе нужны все 18 — иначе инструмент остановится и скажет, чего нет.
"""
import os, re, sys
from PIL import Image

SIZE, QUALITY = 400, 80
CLASSES = {'народ': 'narod', 'армия': 'armiya', 'полиция': 'policiya', 'интеллигенция': 'intelligenciya', 'мафия': 'mafiya', 'олигархи': 'oligarhi'}
FEMALE_NAMES = {'лиренка', 'тальва', 'сейна', 'сэйна', 'ванэи', 'ванея', 'ванэя', 'кесса', 'кэсса', 'орида', 'аэла'}
FEMALE_ADJ = ('взрослая', 'пожилая', 'юная', 'старая')


def parse(name):
    """«Сейна взрослая (Олигархи).png» → ('f', 'adult-oligarhi')."""
    base = os.path.splitext(name)[0].lower().replace('ё', 'е')
    words = re.sub(r'^r0\d\s+', '', base).split()
    female = any(a in base for a in FEMALE_ADJ) or (words and words[0] in FEMALE_NAMES)
    if 'ребенок' in base: age = 'child'
    elif 'юн' in base: age = 'youth'
    elif 'пожил' in base or 'стар' in base: age = 'old'
    elif 'взрос' in base:
        m = re.search(r'\(([^)]+)\)', base)
        if not m or m.group(1).strip() not in CLASSES: sys.exit('класс не разобран: %s' % name)
        age = 'adult-' + CLASSES[m.group(1).strip()]
    else: sys.exit('возраст не разобран: %s' % name)
    return ('f' if female else 'm'), age


def save(src, dst):
    im = Image.open(src).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, 'WEBP', quality=QUALITY, method=6)


def main(src, out):
    want = {('%s' % s, a) for s in 'mf' for a in ['child', 'youth', 'old'] + ['adult-' + c for c in CLASSES.values()]}
    races, staff = {}, 0
    for root, _, files in os.walk(src):
        folder = os.path.basename(root)
        m = re.match(r'^(R0\d?) ', folder)
        if not m: continue
        for f in sorted(x for x in files if x.lower().endswith('.png')):
            path = os.path.join(root, f)
            if folder.startswith('R0 '):
                n = re.match(r'^(\d\d) (.+?) — (женщина|мужчина)', f)
                if not n: sys.exit('служебный портрет не разобран: %s' % f)
                save(path, os.path.join(out, 'bureau', '%s-%s.webp' % (n.group(1), 'f' if n.group(3) == 'женщина' else 'm')))
                staff += 1
                continue
            key = parse(f)
            got = races.setdefault(m.group(1), {})
            if key in got: sys.exit('два файла на %s %s: %s и %s' % (m.group(1), key, got[key], f))
            got[key] = f
            save(path, os.path.join(out, m.group(1), '%s-%s.webp' % key))
    for r in sorted(races):
        miss = want - set(races[r])
        if miss: sys.exit('%s: нет %s' % (r, sorted(miss)))
    print('рас %d, портретов %d; служебных %d' % (len(races), sum(len(v) for v in races.values()), staff))


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(*sys.argv[1:])
