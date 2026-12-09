# VXPT · Video Projection Calculator

Offline calculator for video engineers and projectionists: throw distance, image size, lens range, brightness (lumens, ft-L, nits), pixel density and pitch, edge-blend overlap, and zoom-and-crop layouts for wide screens. It produces a content handoff (canvas resolution, px/m, per-projector slices) for content creators.

## Use it

Open `index.html` in any browser. No install, no internet needed. Copy that one file to share it with the crew. Inputs are remembered in the browser between visits.

## Check the math

```
node test.js
```

Export Resolume XML writes a preset for `Documents/Resolume Arena/Presets/Advanced Output/` (geometry only: one screen and slice per projector; set soft-edge widths in Arena from the report). Not yet tested in a running Arena.

The tests check the engine against the worked example in the formula reference (20 × 4 m screen, three WUXGA projectors).
