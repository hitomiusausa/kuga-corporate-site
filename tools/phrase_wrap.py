"""見出しなどの日本語を、語のまとまりで折り返すための <wbr> を入れる（2026-11-20）。

word-break: auto-phrase は Chrome/Edge だけの機能で、iPhone の Safari では効かない。
そこで書き出すときに BudouX で文をまとまりに分け、区切りにだけ <wbr> を入れる。
CSS は対象に word-break: keep-all（まとまりの途中では折り返さない）を当てる。

- 対象は TARGET_* で決める（site.css で keep-all を当てている場所と同じ）。本文の段落は対象外
- 要素の中の文字をつなげてから分けるので、<span> をまたいでも助詞が行の頭に来ない
- title・meta・JSON-LD・alt などの属性・script・style には入れない
"""
import html
import re

import budoux

_PARSER = budoux.load_default_japanese_parser()

# どこでも対象にするタグ
TARGET_TAGS = {'h1', 'h2', 'h3', 'h4', 'summary'}
# このクラスがついた要素は対象
TARGET_CLASSES = {
    'column-card__title', 'section__lead', 'site-footer__tag', 'ks-hero__lead', 'ks-flow__key',
    'bubble', 'for-you__what', 'for-you__who', 'mini__box', 'ks-compare__label', 'ks-compare__price',
    'options__name', 'work__kind',
}
# (タグ, 祖先のクラス)：このクラスの要素の中にあるこのタグは対象
TARGET_IN = {
    ('p', 'hero'), ('p', 'contact-cta'), ('p', 'contact-alt'), ('p', 'plan'), ('p', 'ks-bridge'),
    ('li', 'plan__for'), ('li', 'check-list'), ('li', 'dot-list'),
    ('th', 'prose'), ('address', 'site-footer'), ('a', 'see-also'), ('a', 'eight'),
    ('a', 'toc'), ('small', 'author__name'),
}

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
SKIP = {'script', 'style', 'title', 'head', 'svg', 'textarea', 'pre', 'code'}
_JA = re.compile(r'[぀-ヿ㐀-鿿！-｠]')
_TOKEN = re.compile(r'''<!--.*?-->|<(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|<''', re.S)
_TAG = re.compile(r'''<\s*(/)?\s*([a-zA-Z0-9]+)((?:[^>"']|"[^"]*"|'[^']*')*)>''', re.S)
_CLASS = re.compile(r'''(?<![\w-])class\s*=\s*(?:"([^"]*)"|'([^']*)')''')


def _classes(attrs):
    m = _CLASS.search(attrs)
    return set((m.group(1) or m.group(2) or '').split()) if m else set()


def _is_target(tag, classes, stack):
    if tag in TARGET_TAGS or classes & TARGET_CLASSES:
        return True
    ancestors = set().union(*(c for _, c in stack)) if stack else set()
    return any((tag, a) in TARGET_IN for a in ancestors)


OPEN = set('「『（(〈《【［[〔｛{“‘')          # この文字のすぐ後ろでは切らない（行の終わりに残さない）
NO_START = set('、。，．,.・：:；;！!？?」』）)〉》】］]〕｝}”’ー〜～…‥ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ')  # 行の頭に来させない


def _boundaries(text):
    """BudouX のまとまりの区切り位置（文字の位置）の集合。かっこ・句読点のまわりは切らないように動かす"""
    pos, raw = 0, []
    for chunk in _PARSER.parse(text)[:-1]:
        pos += len(chunk)
        raw.append(pos)
    out = set()
    for p in raw:
        while 0 < p < len(text) and text[p - 1] in OPEN:  # 「の後ろ → 「の前へ
            p -= 1
        while 0 < p < len(text) and text[p] in NO_START:  # 、や」の前 → その後ろへ
            p += 1
        if 0 < p < len(text):
            out.add(p)
    return out


_OPENS = re.escape(''.join(sorted(OPEN - set('([{'))))
_CLOSES = re.escape('」』）〉》】］')
# まとまりの中で、ブラウザーが勝手に折り返してしまう2文字：「の直後／」の直後（あとに助詞などが続くとき）
_GLUE = re.compile(f'([{_OPENS}][^\\s<&]|[{_CLOSES}][^\\s<&])')


def _glue(s):
    """まとまりの中の「＋次の1文字、」＋次の1文字を <span class="nobr">（white-space: nowrap）でくっつける。
    Safari は Zen Kaku Gothic New ＋ text-wrap: balance のとき「の直後で、keep-all でも 」の直後で折り返す。
    見えない単語結合子（U+2060）では止まらなかった（2026-11-20 に WebKit で確認）。
    まとまりの区切り（<wbr>）をまたいではくっつけない"""
    return _GLUE.sub(lambda m: f'<span class="nobr">{m.group(1)}</span>', s)


def _wrap_range(tokens, start, end):
    """tokens[start:end]（対象の要素の中身）の文字に <wbr> を入れて返す"""
    texts, skip = [], 0
    for i in range(start, end):
        tok = tokens[i]
        m = _TAG.match(tok) if tok.startswith('<') and not tok.startswith('<!') else None
        if m and m.group(2).lower() in SKIP:
            skip += -1 if m.group(1) else 1  # 対象の中でも textarea・code・svg などの中は触らない
        elif not tok.startswith('<') and skip <= 0:
            texts.append((i, html.unescape(tok)))
    whole = ''.join(t for _, t in texts)
    if not _JA.search(whole):
        return tokens[start:end]
    cuts = _boundaries(whole)
    out = list(tokens[start:end])
    pos = 0
    for i, t in texts:
        pieces, last = [], 0
        for k in range(1, len(t)):
            if pos + k in cuts and not t[k - 1].isspace() and not t[k].isspace():
                pieces.append(t[last:k])
                last = k
        pieces.append(t[last:])
        new = '<wbr>'.join(_glue(html.escape(p, quote=False)) for p in pieces)
        if new != html.escape(t, quote=False):
            # 横並び（flex）の中の文字は、<wbr> や <span> で別々の箱に分かれてしまうので、1つの span にまとめる
            new = f'<span class="pw">{new}</span>' if t.strip() else new
        out[i - start] = new
        pos += len(t)
    return out


def add_wbr(page):
    """HTML 全体を受け取り、対象の要素に <wbr> を入れた HTML を返す"""
    tokens = _TOKEN.findall(page)
    stack = []  # (tag, classes)
    out = []
    i = 0
    skip_depth = 0
    while i < len(tokens):
        tok = tokens[i]
        m = _TAG.match(tok) if tok.startswith('<') and not tok.startswith('<!') else None
        if not m:
            out.append(tok)
            i += 1
            continue
        closing, tag, attrs = m.group(1), m.group(2).lower(), m.group(3)
        if closing:
            if any(t == tag for t, _ in stack):
                while stack and stack[-1][0] != tag:
                    stack.pop()
                stack.pop()
            if tag in SKIP and skip_depth:
                skip_depth -= 1
            out.append(tok)
            i += 1
            continue
        out.append(tok)
        i += 1
        if tag in VOID or attrs.rstrip().endswith('/'):
            continue
        if tag in SKIP:
            skip_depth += 1
            stack.append((tag, set()))
            continue
        classes = _classes(attrs)
        if not skip_depth and _is_target(tag, classes, stack):
            # 対応する閉じタグを探して、中身をまとめて処理する
            depth, j = 1, i
            ancestors = {t for t, _ in stack}
            while j < len(tokens) and depth:
                mm = _TAG.match(tokens[j]) if tokens[j].startswith('<') and not tokens[j].startswith('<!') else None
                if mm:
                    name = mm.group(2).lower()
                    if name == tag:
                        if mm.group(1):
                            depth -= 1
                        elif not mm.group(3).rstrip().endswith('/'):
                            depth += 1
                    elif (mm.group(1) and name in ancestors | {'body', 'html'}) or (not mm.group(1) and name == 'script'):
                        break  # 閉じタグが見つからない（閉じ忘れ）→ この要素は触らない
                j += 1
            if depth:
                stack.append((tag, classes))
                continue
            out.extend(_wrap_range(tokens, i, j - 1))
            out.append(tokens[j - 1])  # 閉じタグはここで出す（stack には積んでいないので、下の閉じタグの処理に回さない）
            i = j
            continue
        stack.append((tag, classes))
    return ''.join(out)
