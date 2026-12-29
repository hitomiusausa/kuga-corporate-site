"""日本語の見出し・短い文を語のまとまりで折り返し、段落の最後に1〜2文字だけ落ちないようにする。

使い方（budoux の入った Python で）: python tools/wrap-phrases.py
HTML を書き換えたら毎回走らせる（前に入れた印は消してから入れ直すので、何度走らせてもよい）。
見出しなど = 語の区切りに <wbr>（CSS は keep-all＋balance）／段落 = 最後のまとまりだけ <span class="nobr">。
kiri.html と dekirusa/ は独自の改行ずみなので対象外。
"""
from pathlib import Path
import re
import sys
import phrase_wrap as pw

ROOT = Path(__file__).resolve().parents[1]
SKIP = {'kiri.html'}
TAIL_MIN, TAIL_MAX, TEXT_MIN = 4, 12, 10  # 最後のまとまりの長さ・対象にする文の長さ（文字数）
pw.TARGET_TAGS = {'h1', 'h2', 'h3', 'h4', 'summary', 'blockquote'}
pw.TARGET_CLASSES = {'lede', 'copy', 'sub', 'w-client', 'lead', 'proof', 'pk-name', 'pk-dl'}
pw.TARGET_IN = {('li', 'worries'), ('b', 'safe')}  # flex の箱は中の文字を1つの span にまとめる必要がある
# BudouX が1つのまとまりにする長い名詞句。狭い画面であふれるので、ここでも折れるようにする
EXTRA_CUTS = ('向け|多言語', '多言語|LP', 'LP|生成', 'LP生成|サービス', 'ページ|制作', '制作|サービス', '産|アルガン',
              'うさみみ|Web', 'Web|デザイン', '全国|ダンス', '共有|カレンダー', '輸入|販売', '＋|外国語')
# BudouX が途中で切ってしまう言葉。この中では折らない
NO_CUTS = ('まるごと', '当て字', '」様', 'ネットでLINK', 'くうが株式会社', 'という', 'うちカレ', 'ようこそページ')
_base = pw._boundaries


def _boundaries(text):
    cuts = _base(text)
    for e in EXTRA_CUTS:
        a, b = e.split('|')
        cuts |= {m.start() + len(a) for m in re.finditer(re.escape(a + b), text)}
    for w in NO_CUTS:
        for m in re.finditer(re.escape(w), text):
            cuts -= set(range(m.start() + 1, m.end()))
    return cuts


pw._boundaries = _boundaries
_MARK = re.compile(r'<span class="(?:pw|nobr)">((?:(?!</?span)[\s\S])*?)</span>')
_TAIL = re.compile(r'([^<>]+)(</(?:p|dd|li|span></li)>)')

_SHORT = re.compile(r'(?<=</strong>)([^<>\s]{2,8}。)(</p>)')


def clean(s):
    s = s.replace('<wbr>', '')
    while True:
        t = _MARK.sub(r'\1', s)
        if t == s:
            return s
        s = t


def tail(m):
    text = m.group(1)
    if len(text) < TEXT_MIN or '&' in text[-TAIL_MAX:] or not pw._JA.search(text):
        return m.group(0)
    cuts = [c for c in pw._boundaries(text) if TAIL_MIN <= len(text.rstrip()) - c <= TAIL_MAX]
    if not cuts:
        return m.group(0)
    c = max(cuts)
    return f'{text[:c]}<span class="nobr">{text[c:]}</span>{m.group(2)}'


def convert(s):
    head, sep, body = clean(s).partition('<body')
    return head + sep + _SHORT.sub(r'<span class="nobr">\1</span>\2', _TAIL.sub(tail, pw.add_wbr(body)))


changed = []
for f in sorted([*ROOT.glob('*.html'), *ROOT.glob('press/*.html')]):
    if f.name in SKIP and f.parent == ROOT:
        continue
    old = f.read_text(encoding='utf-8')
    new = convert(old)
    if new != old:
        changed.append(str(f.relative_to(ROOT)))
        if '--check' not in sys.argv:
            f.write_text(new, encoding='utf-8')
print(('要更新: ' if '--check' in sys.argv else '更新: ') + (', '.join(changed) or 'なし'))
sys.exit(1 if changed and '--check' in sys.argv else 0)
