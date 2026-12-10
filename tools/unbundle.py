"""Распаковать сохранённую страницу артефакта «Жизнь — книга правил и карты» (выгрузка HTML, которую присылает Август).

Выгрузка — бандл: страницы лежат сжатыми внутри, у каждой страницы свой вложенный бандл с исходником листа (<x-dc>…)
и картинками. Инструмент пишет исходники листов так, как их отдаёт сам артефакт:

    python3 -I tools/unbundle.py "<…> - Книга правил.html" <папка> Book     → <папка>/Book00.dc.html, Book01.dc.html…
    python3 -I tools/unbundle.py "<…> - Вестник Академии · спецвыпуск.html" <папка> Vest

Затем по папке работают tools/book-letter.py и tools/vestnik-snapshot.py. Картинки листов ложатся рядом под своими
именами из бандла (<uuid>.png/.jpg/.webp): в исходнике листа <img src> указывает на них.
Теги выгрузки <sc-raw-table>, <sc-raw-tr>, <sc-raw-td> приводятся к обычным <table>, <tr>, <td>.
"""
import base64, gzip, json, os, re, sys

EXT = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg'}


def bundle(text):
    """Манифест (uuid → байты, mime), порядок страниц и шаблон бандла."""
    get = lambda n: re.search(r'<script type="__bundler/%s">(.*?)</script>' % n, text, re.S)
    man = json.loads(get('manifest').group(1))
    order = json.loads(get('page_order').group(1)) if get('page_order') else []
    tpl = json.loads(get('template').group(1)) if get('template') else ''

    def body(k):
        v = man[k]
        d = base64.b64decode(v['data'])
        return (gzip.decompress(d) if v.get('compressed') else d), v.get('mime', '')
    return man, order, tpl, body


def main(src, out, prefix):
    os.makedirs(out, exist_ok=True)
    man, order, _, body = bundle(open(src, encoding='utf-8').read())
    for i, k in enumerate(order):
        page = body(k)[0].decode('utf-8')
        inner_man, _, tpl, inner = bundle(page)
        tpl = re.sub(r'<(/?)sc-raw-', r'<\1', tpl)
        open(os.path.join(out, '%s%02d.dc.html' % (prefix, i)), 'w', encoding='utf-8').write(tpl)
        for u in inner_man:
            data, mime = inner(u)
            if mime in EXT: open(os.path.join(out, '%s.%s' % (u, EXT[mime])), 'wb').write(data)
        title = re.search(r'<title>(.*?)</title>', tpl, re.S)
        print('%s%02d  %s' % (prefix, i, title.group(1).strip() if title else ''), file=sys.stderr)


if __name__ == '__main__':
    if len(sys.argv) != 4: sys.exit(__doc__)
    main(*sys.argv[1:])
