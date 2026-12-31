#!/usr/bin/env python3
"""Build docs/figures/open-source.html from docs/figures/open-source.json.

The JSON is the record: every entry's date and licence carries its source
there, and every "used in Pointbreak" claim names the file that shows it.
The page prints the date note and links the sources, so nothing on it is
stated without a place to check it.

  python3 docs/figures/gen_open_source.py           # write the page
  python3 docs/figures/gen_open_source.py --check   # fail if the page is stale

Colours are the essay's (docs/figures/index.html). Contrast on the page
background #0f1216: body #e6e4d2 14.7:1, headings #eef2f3 16.7:1, links
#c9a86a 8.3:1, notes #cccbbb 11.5:1. The tag chips sit on #1d2b28, where
links would fall to 6.5:1, so chip text is #eef2f3 (13.0:1) and never a link.
"""
import html, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE / 'open-source.json'
OUT = HERE / 'open-source.html'
REPO = 'https://github.com/andyed/pointbreak/blob/main/'

TAGS = {
    'used': 'Used in Pointbreak',
    'evaluated': 'Tried, not used',
    'ours': 'This project',
}

CSS = """
  :root { --bg:#0f1216; --fg:#e6e4d2; --foam:#eef2f3; --teal:#4a8f85; --kelp:#1d2b28; --sand:#c9a86a; --dim:#cccbbb; }
  * { box-sizing: border-box; }
  html { background: var(--bg); }
  body { margin:0; background:var(--bg); color:var(--fg);
    font: 500 1rem/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased; }
  a { color: var(--sand); text-decoration-color: rgba(201,168,106,0.55); text-underline-offset: 3px; }
  a:hover, a:focus { text-decoration-color: var(--sand); }
  a:focus-visible { outline: 2px solid var(--sand); outline-offset: 3px; border-radius: 2px; }
  .page { max-width: 820px; margin: 0 auto; padding: 4rem 1.5rem 3rem; }
  .kicker { font-size:0.9rem; letter-spacing:0.12em; text-transform:uppercase; color:var(--foam); font-weight:600; margin:0 0 0.9rem; }
  .kicker a { color: var(--foam); }
  h1 { font-family: Georgia, "Times New Roman", Times, serif; font-weight:400; font-size:clamp(2rem,5vw,2.85rem);
    line-height:1.18; color:var(--foam); margin:0 0 1.1rem; text-wrap:balance; }
  .deck { font-size:1.15rem; font-style:italic; max-width:62ch; margin:0 0 1.6rem; border-left:3px solid var(--teal); padding-left:1.1rem; }
  nav.groups { display:flex; flex-wrap:wrap; gap:0.4rem 1.2rem; margin:0 0 1rem; font-size:1rem; }
  .key { display:flex; flex-wrap:wrap; gap:0.5rem 1.4rem; margin:0; padding:0; list-style:none; font-size:0.95rem; color:var(--dim); }
  h2 { font-family: Georgia, "Times New Roman", Times, serif; font-weight:400; font-size:clamp(1.5rem,3.6vw,1.9rem);
    color:var(--foam); margin:3.2rem 0 0.8rem; scroll-margin-top:1rem; }
  .intro { max-width:68ch; margin:0 0 0.6rem; }
  .lead-out { margin-bottom:1.4rem; }
  kbd { font: 0.9em ui-monospace, SFMono-Regular, Menlo, monospace; color:var(--foam); border:1px solid var(--teal); border-radius:4px; padding:0 0.35em; }
  .deck a { color: var(--foam); }
  .entry { display:grid; grid-template-columns: 6.5rem 1fr; gap:0 1.2rem; padding:1.15rem 0;
    border-top:1px solid rgba(230,228,210,0.16); scroll-margin-top:1rem; }
  .when { font-variant-numeric: tabular-nums; font-weight:700; color:var(--foam); font-size:1.05rem; padding-top:0.1rem; }
  .entry h3 { margin:0 0 0.25rem; font-size:1.1rem; font-weight:700; line-height:1.4; color:var(--foam); }
  .tag { display:inline-block; margin-left:0.35rem; padding:0.05rem 0.55rem; border-radius:999px; font-size:0.8rem;
    font-weight:700; letter-spacing:0.02em; vertical-align:0.1em; white-space:nowrap;
    background:var(--kelp); color:var(--foam); border:1px solid var(--teal); }
  .tag.evaluated { background:transparent; border-style:dashed; color:var(--dim); }
  .entry p { margin:0 0 0.45rem; max-width:66ch; }
  .entry p:last-child { margin-bottom:0; }
  .meta, .note { color:var(--dim); font-size:0.95rem; }
  .here { border-left:3px solid var(--teal); padding-left:0.8rem; }
  .here b { color:var(--foam); }
  code { font: 0.9em ui-monospace, SFMono-Regular, Menlo, monospace; color:var(--foam); overflow-wrap:anywhere; }
  .bydate { list-style:none; margin:0; padding:0; columns:2; column-gap:2.5rem; }
  .bydate li { display:grid; grid-template-columns:6.5rem 1fr; gap:0 0.8rem; padding:0.2rem 0; break-inside:avoid; }
  .bydate .y { font-variant-numeric:tabular-nums; color:var(--foam); font-weight:700; }
  .bydate .u::after { content:" \\25CF"; color:var(--foam); font-size:0.7em; vertical-align:0.15em; }
  footer { margin-top:3.5rem; padding-top:1.4rem; border-top:1px solid rgba(230,228,210,0.16); color:var(--dim); font-size:0.95rem; }
  footer p { max-width:68ch; margin:0 0 0.6rem; }
  @media (max-width: 640px) {
    .page { padding: 2.5rem 1.1rem 2.5rem; }
    .entry { grid-template-columns: 1fr; }
    .when { margin-bottom:0.15rem; }
    .bydate { columns:1; }
    .bydate li { grid-template-columns:5.6rem 1fr; }
  }
"""


def esc(s):
    return html.escape(s, quote=True)


def src_link(src, label):
    """A source as a link: a URL, or a path in this repository."""
    first = src.split(' and ')[0].split(',')[0].split(' (')[0].strip()
    if first.startswith('http'):
        return f'<a href="{esc(first)}">{label}</a>'
    if '/' in first or first.endswith('.md'):
        return f'<a href="{REPO}{esc(first)}">{label}</a>'
    return ''


def evidence_html(ev):
    parts = []
    for bit in ev.split(', '):
        path = bit.split(' ')[0]
        if '/' in path or path.endswith('.md'):
            rest = esc(bit[len(path):])
            parts.append(f'<a href="{REPO}{esc(path)}"><code>{esc(path)}</code></a>{rest}')
        else:
            parts.append(esc(bit))
    return ', '.join(parts)


def entry_html(e):
    tag = TAGS.get(e['status'])
    tag_html = f' <span class="tag {e["status"]}">{tag}</span>' if tag else ''
    date_src = src_link(e['date_source'], 'date source')
    lic_src = src_link(e['licence_source'], 'licence source')
    refs = [src_link(url, esc(label)) for label, url in e.get('references', {}).items()]
    links = ' · '.join(x for x in (date_src, lic_src, *refs) if x)
    out = [f'<article class="entry" id="{e["id"]}">',
           f'  <div class="when">{esc(e["when"])}</div>',
           '  <div>',
           f'    <h3><a href="{esc(e["url"])}">{esc(e["name"])}</a>{tag_html}</h3>',
           f'    <p class="meta">{esc(e["maker"])} · {esc(e["licence"])}</p>',
           f'    <p>{esc(e["gives"])}</p>']
    if e.get('use'):
        where = f' <span class="note">{evidence_html(e["evidence"])}</span>' if e.get('evidence') else ''
        out.append(f'    <p class="here"><b>Here:</b> {esc(e["use"])}{where}</p>')
    note = esc(e['date_kind'])
    if e.get('link_note'):
        note += ' ' + esc(e['link_note'])
    out.append(f'    <p class="note">{note}{" " + links if links else ""}</p>')
    out += ['  </div>', '</article>']
    return '\n'.join(out)


def build():
    d = json.loads(DATA.read_text(encoding='utf-8'))
    secs = d['sections']
    every = [e for s in secs for e in s['entries']]
    ids = [e['id'] for e in every]
    assert len(ids) == len(set(ids)), 'duplicate entry id'
    for e in every:
        assert e['status'] in ('used', 'evaluated', 'known', 'ours'), e['id']
        # A claim of use must name the file that shows it.
        assert e['status'] != 'used' or (e.get('use') and e.get('evidence')), e['id']
        for path in (e.get('evidence') or '').split(', '):
            p = path.split(' ')[0]
            if '/' in p or p.endswith('.md'):
                assert (HERE.parents[1] / p).exists(), f'{e["id"]}: no such file {p}'

    nav = '\n'.join(f'    <a href="#{s["id"]}">{esc(s["title"])}</a>' for s in secs)
    body = []
    for s in secs:
        body.append(f'<section>\n<h2 id="{s["id"]}">{esc(s["title"])}</h2>')
        if s['intro']:
            body.append(f'<p class="intro">{esc(s["intro"])}</p>')
        body += [entry_html(e) for e in sorted(s['entries'], key=lambda e: e['sort'])]
        body.append('</section>')
    dated = sorted((e for e in every if e['when'] != 'no date'), key=lambda e: e['sort'])
    rows = '\n'.join(
        f'  <li><span class="y">{esc(e["when"])}</span>'
        f'<span><a href="#{e["id"]}"{" class=\"u\"" if e["status"] in ("used", "ours") else ""}>{esc(e["name"])}</a></span></li>'
        for e in dated)
    n_used = sum(e['status'] == 'used' for e in every)
    desc = ('Pointbreak works out where a wave breaks at Pleasure Point over NOAA\'s seabed grid. '
            'Its code is open, and this page lists the research, data and code under it.')
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="icon" href="favicon.ico" sizes="any">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open source waves and oceanography</title>
<meta name="description" content="{esc(desc)}">
<meta name="color-scheme" content="dark">
<!-- GENERATED by docs/figures/gen_open_source.py from open-source.json; edit those. -->
<style>{CSS}</style>
</head>
<body>
<div class="page">
<header>
  <p class="kicker"><a href="./">Pleasure Point</a> · Pointbreak</p>
  <h1>Open source waves and oceanography</h1>
  <p class="deck"><a href="https://github.com/andyed/pointbreak">Pointbreak</a> works out where a wave breaks at Pleasure Point over NOAA’s seabed grid, without solving the fluid. Its code is MIT.</p>
  <p class="intro"><b>Try it.</b> Open <a href="sim/web-three/#preset=secondpeak&amp;cam=cliff">Second Peak in the simulator</a> and move the Tide slider, or press <kbd>[</kbd> and <kbd>]</kbd>. The water over the reef gets deeper or shallower, and the line where each wave starts to break moves with it.</p>
  <p class="intro">The rule is one constant: a wave breaks where its height reaches 0.78 of the depth (<a href="{REPO}shared/model-glsl.js"><code>shared/model-glsl.js</code></a>). The depth is NOAA’s grid plus the tide (<a href="{REPO}web-three/js/bed.js"><code>web-three/js/bed.js</code></a>). What we set by hand for each break is in <a href="{REPO}shared/params.js"><code>shared/params.js</code></a>: the peel angle, how hollow the wave is, and where the reef starts and ends.</p>
  <p class="intro lead-out">Below is what that stands on, with the other open code, research and data we found for waves.</p>
  <nav class="groups" aria-label="Sections">
{nav}
    <a href="#by-date">By date</a>
  </nav>
  <ul class="key">
    <li><span class="tag used">Used in Pointbreak</span> {n_used} entries, each with the file that shows it</li>
    <li><span class="tag evaluated">Tried, not used</span> read or tested here</li>
    <li>No tag: not used here</li>
  </ul>
</header>
{chr(10).join(body)}
<section>
<h2 id="by-date">By date</h2>
<p class="intro">A dot marks what Pointbreak uses.</p>
<ul class="bydate">
{rows}
</ul>
</section>
<footer>
  <p>Dates and licences were checked on 30 December 2026. A repository's date is the day it was created on GitHub, which is not always the day it went public. The source for every date and licence is in <a href="{REPO}docs/figures/open-source.json"><code>docs/figures/open-source.json</code></a>.</p>
  <p><a href="https://github.com/andyed/pointbreak">Pointbreak source</a> · <a href="{REPO}LICENSES.md">Licences</a> · <a href="https://mindbendingpixels.com/">Mind Bending Pixels</a></p>
</footer>
</div>
</body>
</html>
"""


if __name__ == '__main__':
    page = build()
    if '--check' in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding='utf-8') != page:
            sys.exit('open-source.html is stale: run docs/figures/gen_open_source.py')
        print('open-source.html matches open-source.json')
    else:
        OUT.write_text(page, encoding='utf-8')
        print(f'wrote {OUT.relative_to(HERE.parents[1])}')
