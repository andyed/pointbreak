// Contact sheets for the pocket-scoop capture (scripts/capture_pocket_scoop.mjs):
// one sheet per rig, rows = arms (default, scoop, breaking, breakingscoop),
// columns = the sim clocks in order, so each row reads left to right as the
// sequence and each column is one clock across arms. Labels are white on
// #141414 (contrast 18:1). Needs ImageMagick 7 (`magick`) on PATH and a font
// file it can open: SHEET_FONT, default the macOS system Arial (ImageMagick's
// own default font lookup fails on this setup).
//
// Usage: node scripts/build_pocket_scoop_sheets.mjs [qa/pocket-scoop-2026-12-20]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const FONT = process.env.SHEET_FONT || '/System/Library/Fonts/Supplemental/Arial.ttf';
const DIR = resolve(process.argv[2] || 'qa/pocket-scoop-2026-12-20');
const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const ARM_ORDER = ['default', 'scoop', 'breaking', 'breakingscoop'];
const ARM_LABEL = { default: 'today', scoop: '#scoop=1', breaking: '#breaking=1', breakingscoop: '#breaking=1&scoop=1' };
const rigs = [...new Set(manifest.frames.map((f) => f.rig))];
for (const rig of rigs) {
  const frames = manifest.frames.filter((f) => f.rig === rig);
  const sims = [...new Set(frames.map((f) => f.sim))].sort((a, b) => a - b);
  const arms = ARM_ORDER.filter((a) => frames.some((f) => f.arm === a));
  const args = ['montage'];
  for (const arm of arms) {
    for (const sim of sims) {
      const f = frames.find((r) => r.arm === arm && r.sim === sim);
      args.push('-label', `${ARM_LABEL[arm]}  t=${sim}s`, join(DIR, f.file));
    }
  }
  const out = join(DIR, `sheet_${rig}.jpg`);
  args.push('-tile', `${sims.length}x${arms.length}`, '-geometry', '440x248+3+3',
            '-background', '#141414', '-fill', '#ffffff', '-font', FONT, '-pointsize', '15',
            '-quality', '72', out);
  execFileSync('magick', args, { stdio: 'inherit' });
  console.log(`wrote ${out}`);
}
