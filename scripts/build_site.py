#!/usr/bin/env python3
"""Assemble the public Pleasure Point page + simulation into a deploy bundle.

The simulator is not self-contained: web-three/ imports the shared model and
preset bank from shared/, which in turn imports the generated geo/depth data
from data/model/. So the bundle mirrors that relative layout rather than
flattening it — the import specifiers stay untouched and the deployed app is
byte-identical to the local one.

  <out>/index.html            the field guide
  <out>/og-card.png           social preview (gen_og.py -> render_check.mjs)
  <out>/fig-*.svg, assets/    figures (fig-week references assets/ at runtime)
  <out>/sim/web-three/        the app
  <out>/sim/shared/           params.js + model-glsl.js (imported by web-three)
  <out>/sim/data/model/       generated geo profiles + depth patches
  <out>/qa/                   the current QA set, --with-qa ONLY (see below)
  <out>/qa/index.html         sheet index
  <out>/qa/*.html, *.json     the sheets and their measurement sidecars
  <out>/qa/img/               the published frames (WebP)

QA is OPT-IN and is CURRENT STATE, not an archive: there is exactly one
published set and a new publish replaces it. Publishing it is a deliberate act
rather than a side effect of rebuilding the essay, so --with-qa is required.
The set mirrors under qa/ exactly the way the app mirrors under sim/, and for
the same reason: a sheet built with `--mode=published` links its cells at
../sim/, which resolves only if both keep their shape.

--with-qa also switches ON the essay's own link to the QA set. That link lives
in docs/figures/index.html inside a QA_LINK_BEGIN / QA_LINK_END comment and is
uncommented here, so a bundle built WITHOUT the flag carries no link at all
rather than a link to a directory that is not there. A dead link out of the
published essay is worse than no link.

Usage:
  python3 scripts/build_site.py                       # default target, no QA
  python3 scripts/build_site.py --out <dir>
  python3 scripts/build_site.py --with-qa             # ship qa/published too
"""
import argparse, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT.parent / 'mindbendingpixels-www' / 'pleasurepoint'

# (source, destination-relative-to-out). Directories copied wholesale.
ITEMS = [
    ('docs/figures/index.html',        'index.html'),
    ('docs/figures/open-source.html',  'open-source.html'),  # credits page; gen_open_source.py
    ('docs/figures/og-card.png',       'og-card.png'),
    # Per-app favicons. These and the essay's schema block were once added only
    # in the deployed copy; they live here so a rebuild cannot drop them.
    ('docs/figures/favicon.ico',       'favicon.ico'),
    ('docs/figures/favicon.svg',       'favicon.svg'),
    ('docs/figures/favicon-32.png',    'favicon-32.png'),
    ('docs/figures/apple-touch-icon.png', 'apple-touch-icon.png'),
    ('docs/figures/fig-topology.svg',  'fig-topology.svg'),
    ('docs/figures/fig-ladder.svg',    'fig-ladder.svg'),
    ('docs/figures/fig-week.svg',      'fig-week.svg'),
    ('docs/figures/fig-floor.svg',     'fig-floor.svg'),
    ('docs/figures/fig-curl.svg',      'fig-curl.svg'),
    ('docs/figures/assets',            'assets'),
    ('docs/figures/vendor',            'vendor'),
    ('docs/figures/js',                'js'),
    ('web-three/index.html',           'sim/web-three/index.html'),
    ('web-three/js',                   'sim/web-three/js'),
    ('web-three/css',                  'sim/web-three/css'),
    ('web-three/vendor',               'sim/web-three/vendor'),
    ('shared/params.js',               'sim/shared/params.js'),
    ('shared/model-glsl.js',           'sim/shared/model-glsl.js'),
    ('shared/cdip.js',                 'sim/shared/cdip.js'),
    ('shared/live-weather.js',         'sim/shared/live-weather.js'),
    ('shared/breaker-profile-glsl.js', 'sim/shared/breaker-profile-glsl.js'),  # imported by the profile explorer
    ('shared/point-map-model.js',      'sim/shared/point-map-model.js'),       # imported by the whole-point swell map
    ('shared/ocean-cutaway-model.js',  'sim/shared/ocean-cutaway-model.js'),   # imported by the underwater cutaway
    ('experiments/tube-profile.html',  'sim/experiments/tube-profile.html'),   # essay §08 embed; resolves ../shared/ under sim/
    ('experiments/point-map.html',     'sim/experiments/point-map.html'),      # essay §02 embed: whole-point swell rays & break lines
    ('experiments/ocean-cutaway.html', 'sim/experiments/ocean-cutaway.html'),  # essay §04 embed: underwater orbital motion & pressure
    ('data/model/pp_geo_profiles.js',  'sim/data/model/pp_geo_profiles.js'),
    ('data/model/pp_depth_patches.js', 'sim/data/model/pp_depth_patches.js'),
    ('data/model/pp_point_map.js',     'sim/data/model/pp_point_map.js'),      # point-map.html whole-point NCEI + OSM grid
    ('data/model/pp_reef_fit.json',    'sim/data/model/pp_reef_fit.json'),   # bed.js JSON import (2026-09-24 refit)
    ('data/osm/pp_buildings.json',     'sim/data/osm/pp_buildings.json'),    # buildings.js coastal houses
    ('data/osm/pp_paths.json',         'sim/data/osm/pp_paths.json'),        # paths.js OSM roads/paths/stairs
    ('data/osm/pp_trees.json',         'sim/data/osm/pp_trees.json'),        # trees.js NAIP cliffside cypresses
    ('data/climatology/pp_monthly_ocean.js',
     'sim/data/climatology/pp_monthly_ocean.js'),
    ('data/climatology/pp_wind_hourly.js',
     'sim/data/climatology/pp_wind_hourly.js'),   # wind.js: typical wind by month and hour
    ('data/tide/monterey_9413450.js',
     'sim/data/tide/monterey_9413450.js'),         # clock.js: tide constituents
]

# Same (source, destination) shape, but only copied under --with-qa. qa/ is
# git-ignored and regenerable, so unlike ITEMS a missing source here is a
# "you have not built the published set yet", not a broken repository.
QA_ITEMS = [
    ('qa/published', 'qa'),
]

# The essay's outbound link to the QA set, switched on only when the set ships.
# The markup sits in docs/figures/index.html between these markers, commented
# out, so the source file and any bundle built without --with-qa carry no link.
QA_LINK_OPEN = '<!-- QA_LINK_BEGIN'
QA_LINK_CLOSE = 'QA_LINK_END -->'


def enable_qa_link(index_html: Path) -> bool:
    """Uncomment the essay's QA link. Returns True if it was found and enabled.

    Injection is "delete the two markers", so EVERYTHING between them becomes
    visible page content. That is a sharp edge: an explanatory comment written
    between the markers renders as an essay paragraph, which is exactly what
    happened the first time this was built. So the payload is required to be
    markup — it must start with '<' — and prose between the markers is a build
    failure rather than a surprise on the published page.
    """
    text = index_html.read_text(encoding='utf-8')
    if QA_LINK_OPEN not in text or QA_LINK_CLOSE not in text:
        return False
    start = text.index(QA_LINK_OPEN) + len(QA_LINK_OPEN)
    payload = text[start:text.index(QA_LINK_CLOSE, start)].strip()
    if not payload.startswith('<'):
        raise SystemExit(
            'QA link block does not start with markup. Everything between\n'
            f'{QA_LINK_OPEN} and {QA_LINK_CLOSE} becomes visible page text, so\n'
            'commentary belongs in its own comment above the markers. Found:\n'
            f'  {payload.splitlines()[0][:100]!r}')
    text = text.replace(QA_LINK_OPEN, '').replace(QA_LINK_CLOSE, '')
    index_html.write_text(text, encoding='utf-8')
    return True

# Verification renders and capture scripts are development artefacts; the
# published page embeds the live app instead.
EXCLUDE_SUFFIX = ('-render.png', 'index-desktop.png', 'index-mobile.png')
EXCLUDE_NAMES = {'render_check.mjs'}

# Static/dynamic relative ES-module imports. Bare imports such as `three` are
# supplied by the page's import map and deliberately do not participate.
LOCAL_IMPORT = re.compile(
    r'''\b(?:from|import)\s*(?:\(\s*)?['"](\.{1,2}/[^'"]+)['"]''')
HTML_COMMENT = re.compile(r'<!--[\s\S]*?-->')
LOCAL_PAGE_REF = re.compile(r'''\b(?:href|src|data-src)=['"]([^'"]+)['"]''')


def copy(src: Path, dst: Path):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.is_dir():
        if dst.exists():
            shutil.rmtree(dst)
        shutil.copytree(src, dst)
    else:
        shutil.copy2(src, dst)


def missing_local_imports(out: Path):
    """Return relative module imports that the assembled bundle cannot load."""
    missing = []
    for module in out.rglob('*.js'):
        text = module.read_text(encoding='utf-8')
        for spec in LOCAL_IMPORT.findall(text):
            target = (module.parent / spec).resolve()
            if not target.is_relative_to(out) or not target.is_file():
                missing.append((module.relative_to(out), spec))
    return missing


def missing_local_page_refs(out: Path):
    """Return visible local href/src/data-src targets absent from the bundle."""
    page = out / 'index.html'
    text = HTML_COMMENT.sub('', page.read_text(encoding='utf-8'))
    missing = []
    for spec in LOCAL_PAGE_REF.findall(text):
        if re.match(r'^[a-z][a-z0-9+.-]*:', spec, re.I) or spec.startswith(('#', '/')):
            continue
        path_spec = spec.split('#', 1)[0].split('?', 1)[0]
        if not path_spec:
            continue
        target = (page.parent / path_spec).resolve()
        if not target.is_relative_to(out) or not target.exists():
            missing.append(spec)
    return missing


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(DEFAULT_OUT))
    ap.add_argument('--with-qa', action='store_true',
                    help='also publish the current QA set and the essay link to '
                         'it (opt-in; see the module docstring)')
    args = ap.parse_args()
    out = Path(args.out).resolve()

    items = list(ITEMS)
    if args.with_qa:
        for src, rel in QA_ITEMS:
            if not (ROOT / src).exists():
                print(f'--with-qa: no published QA set at {src}. Build one first:\n'
                      "  node scripts/build_qa_sheets.mjs --mode=published --note='…'")
                return 1
            items.append((src, rel))

    missing = [s for s, _ in items if not (ROOT / s).exists()]
    if missing:
        print('MISSING sources:\n  ' + '\n  '.join(missing))
        return 1

    out.mkdir(parents=True, exist_ok=True)
    for src, rel in items:
        copy(ROOT / src, out / rel)

    # prune dev artefacts that ride along inside copied directories
    removed = 0
    for p in out.rglob('*'):
        if p.is_file() and (p.name in EXCLUDE_NAMES or p.name.endswith(EXCLUDE_SUFFIX)):
            p.unlink(); removed += 1

    # The essay links out to the QA set only in bundles that carry it.
    if args.with_qa:
        if not enable_qa_link(out / 'index.html'):
            print('--with-qa: no QA_LINK_BEGIN/QA_LINK_END block in '
                  'docs/figures/index.html — the essay would ship without a link '
                  'to the QA set it is publishing.')
            return 1

    missing_imports = missing_local_imports(out)
    if missing_imports:
        print('MISSING local module imports:')
        for module, spec in missing_imports:
            print(f'  {module}: {spec}')
        return 1


    missing_refs = missing_local_page_refs(out)
    if missing_refs:
        print('MISSING local page references:')
        for spec in missing_refs:
            print(f'  index.html: {spec}')
        return 1

    files = [p for p in out.rglob('*') if p.is_file()]
    total = sum(p.stat().st_size for p in files)
    print(f'built {out}')
    print(f'  {len(files)} files, {total/1024:.0f} KB (pruned {removed} dev artefacts)')
    qa_dir = out / 'qa'
    if args.with_qa:
        qa_files = [p for p in qa_dir.rglob('*') if p.is_file()]
        qa_bytes = sum(p.stat().st_size for p in qa_files)
        frames = len(list((qa_dir / 'img').glob('*'))) if (qa_dir / 'img').is_dir() else 0
        essay_bytes = total - qa_bytes
        print(f'  qa: {len(qa_files)} files, {qa_bytes/1048576:.2f} MB '
              f'({frames} frames), essay {essay_bytes/1048576:.2f} MB')
        print('  qa: essay link ENABLED (bundles without --with-qa carry no link)')
    elif qa_dir.exists():
        print('  qa: left as-is (no --with-qa). Rerun with --with-qa to refresh it.')
    big = sorted(files, key=lambda p: -p.stat().st_size)[:5]
    for p in big:
        print(f'    {p.stat().st_size/1024:7.0f} KB  {p.relative_to(out)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
