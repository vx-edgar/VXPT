// Run: node test.js — checks the engine in index.html against the worked example in the formula reference.
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/index.html', 'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const VXPT = new Function('module', src + '; return VXPT;')({});
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, expected ${b}`);

const job = { screenW: 20, screenH: 4, gain: 1, rx: 1920, ry: 1200, lumens: 20000, derate: 0.8, trMin: 1.2, trMax: 1.8,
  portrait: false, cols: 3, rows: 1, overlapX: 288, overlapY: 0, imageW: '', throwD: 10 };
const r = VXPT.compute(job);
assert.deepStrictEqual(r.errors, []);
assert.deepStrictEqual(r.warnings, []);
near(r.image.w, 7.407, 0.001, 'image width');
near(r.image.h, 4.630, 0.001, 'image height');
near(r.density.pxPerM, 259.2, 0.01, 'px/m');
near(r.density.pitchMm, 3.858, 0.001, 'pitch');
assert.strictEqual(r.canvas.w, 5184);
assert.strictEqual(r.canvas.h, 1037);
near(r.throw.min, 8.889, 0.001, 'D min');
near(r.throw.max, 13.333, 0.001, 'D max');
near(r.throw.trNeeded, 1.35, 0.001, 'TR at 10 m');
near(r.brightness.ftl, 43.3, 0.1, 'ft-L');
near(r.brightness.nits, 148.4, 0.2, 'nits');
near(r.spill, 0.136, 0.001, 'spill');
near(r.overlapM.x, 1.111, 0.001, 'overlap m');
assert.strictEqual(r.colsNoCrop, 4);
assert.deepStrictEqual(r.x.tiles.map(t => [t.canvasFrom, t.canvasTo]), [[0, 1919], [1632, 3551], [3264, 5183]]);
assert.deepStrictEqual([r.y.tiles[0].rasterFrom, r.y.tiles[0].rasterTo], [81, 1117]);

// Tall screen: the array overfills horizontally, so the outer projectors lose columns instead.
const tall = VXPT.compute({ ...job, screenW: 10, screenH: 6, cols: 2 });
assert.strictEqual(tall.y.canvas, 1200);
assert.ok(tall.x.tiles[0].rasterFrom > 0 && tall.x.tiles[1].rasterTo < 1919, 'outer columns cropped');

// Zoomed in too far, throw out of range, and bad input are all reported.
assert.ok(VXPT.compute({ ...job, imageW: 5 }).warnings.some(w => /does not cover/.test(w)));
const lens = { ...job, trMin: 1.2, trMax: 1.8 };
assert.ok(VXPT.compute({ ...lens, throwD: 20 }).notes.some(w => /outside the lens range/.test(w)));
assert.deepStrictEqual(VXPT.compute({ ...lens, throwD: 10 }).notes, []);
// Throw ratio is calculated with no lens range at all, for any distance or width.
const free = VXPT.compute({ ...job, trMin: '', trMax: '', throwD: 9.03, screenW: 40 });
assert.deepStrictEqual([free.errors, free.warnings, free.notes], [[], [], []]);
near(free.throw.trNeeded, 9.03 / free.image.w, 1e-9, 'TR = D / width');
assert.strictEqual(VXPT.compute({ ...job, trMin: '', trMax: '', throwD: '' }).throw.trNeeded, null);
assert.ok(VXPT.compute({ ...job, overlapX: 1920 }).errors.length > 0);
assert.ok(VXPT.compute({ ...job, screenW: 0 }).errors.length > 0);

// Portrait: raster swaps and throw ratio follows the native width, now vertical on screen.
const p = VXPT.compute({ ...job, portrait: true, cols: 6, overlapX: 180 });
assert.deepStrictEqual(p.raster, { rx: 1200, ry: 1920 });
near(p.throw.min, 1.2 * p.image.h, 1e-9, 'portrait throw uses image height');

// Resolume export: one Screen per projector, slice geometry from the worked example.
const xml = VXPT.resolumeXml(job, r, 'T & <1>', 1, true);
assert.strictEqual((xml.match(/<Screen /g) || []).length, 3);
assert.ok(xml.includes('<CurrentCompositionTextureSize width="5184" height="1037"/>'));
assert.ok(xml.includes('name="T &amp; &lt;1&gt;"') && !xml.includes('T & <1>'));
const p2 = xml.split('<Screen ')[2];
assert.ok(/<InputRect orientation="0">\s*<v x="1632" y="0"\/>\s*<v x="3552" y="0"\/>\s*<v x="3552" y="1037"\/>\s*<v x="1632" y="1037"\/>/.test(p2), 'P2 input rect');
assert.ok(/<OutputRect orientation="0">\s*<v x="0" y="81"\/>\s*<v x="1920" y="81"\/>\s*<v x="1920" y="1118"\/>\s*<v x="0" y="1118"\/>/.test(p2), 'P2 output rect');
assert.ok(/width="1920" height="1200"/.test(p2), 'output device is the native raster');
assert.strictEqual(new Set(xml.match(/uniqueId="\d+"/g)).size, 6, 'unique ids');

// Default (content-size) export: screen and slice are canvas height, no masked rows.
const xc = VXPT.resolumeXml(job, r, 'T', 1), c2 = xc.split('<Screen ')[2];
assert.ok(/<OutputRect orientation="0">\s*<v x="0" y="0"\/>\s*<v x="1920" y="0"\/>\s*<v x="1920" y="1037"\/>\s*<v x="0" y="1037"\/>/.test(c2), 'content-size output rect');
assert.ok(/width="1920" height="1037"\/>/.test(c2), 'content-size output device');

// Auto blend: with the doc's worked example width (7.4074 m) the overlap solves to 288 px; 4 columns filling the height need 560 px.
const ab1 = VXPT.autoBlend({ ...job, autoX: true, autoY: false, imageW: 20 / 2.7 });
assert.strictEqual(ab1.overlapX, 288);
const ab2 = VXPT.autoBlend({ ...job, autoX: true, autoY: false, cols: 4, overlapX: 0 });
assert.strictEqual(ab2.overlapX, 560); near(ab2.imageW, 6.4, 1e-9, 'fills height');
const ab3 = VXPT.autoBlend({ ...job, autoX: true, autoY: false, overlapX: 0 });
assert.deepStrictEqual([ab3.overlapX, ab3.short], [0, ['X']]); // 3 projectors at full height cannot cover 20 m
const eff = { ...job, overlapX: ab2.overlapX, imageW: ab2.imageW, cols: 4 }, re = VXPT.compute(eff);
near(re.cover.w, 20, 0.01, 'array closes on the screen');
assert.strictEqual(VXPT.autoBlend({ ...job, autoX: true, cols: 1 }).overlapX, job.overlapX);

console.log('All VXPT engine checks passed.');

// Regression: 45 x 17.85 m, 2 columns, auto blend (rounded to whole px) must not report a false "too small" warning.
{
  const j = { screenW: 45, screenH: 17.85, gain: 1, rx: 1920, ry: 1200, lumens: 20000, derate: 1, trMin: '', trMax: '',
    portrait: false, cols: 2, rows: 1, autoX: true, autoY: false, overlapX: 0, overlapY: 0, imageW: '', throwD: 52 };
  const ab = VXPT.autoBlend(j);
  const rr = VXPT.compute(Object.assign({}, j, { overlapX: ab.overlapX, imageW: ab.imageW || '' }));
  assert.deepStrictEqual(rr.warnings, [], 'auto blend rounding must not warn: ' + JSON.stringify(rr.warnings));
}

// MPCDI: regions are fractions of the canvas; layout follows a blend-only file that WATCHOUT reads.
{
  const rr = VXPT.compute(job), m = VXPT.mpcdiXml(job, rr, 'T', '2026-01-01 00:00:00');
  assert.strictEqual(m.regions.length, 3);
  assert.ok(m.xml.includes('profile="2d"') && m.xml.includes('version="2.0"') && m.xml.includes('xResolution="5184" yResolution="1037"'));
  assert.ok(m.xml.includes('<region id="channel_2" x="0.31481481481"') && m.xml.includes('xSize="0.37037037037"'));
  assert.ok(/<fileset region="channel_1">\s*<geometryWarpFile>\s*<path>warp_1.pfm<\/path>/.test(m.xml), 'WATCHOUT needs a geometryWarpFile per fileset');
  assert.ok(/<files>\s*<fileset region="channel_1">/.test(m.xml) && m.xml.indexOf('</files>') > m.xml.lastIndexOf('</fileset>'));
  const g = m.regions[2]; near((g.tx.canvasFrom + g.w) / rr.canvas.w, 1, 1e-9, 'last region reaches canvas edge');
}
