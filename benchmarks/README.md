# Offline preset benchmark

## Method

78 public development runs: 60 grid runs (5 photo/frame scenarios × 4 nail counts × 3 pass/opacity tiers), then 18 refinement runs (3 promising scenarios × 6 candidate settings/solver variants). The image fixtures are the four fictional photos embedded in the app’s visual guide: studio portrait (round and rectangle), cat (rectangle), busy crowd (square), and soft low-contrast portrait (rectangle). The latter two deliberately challenge the photo-suitability guidance and are not used to select the normal-photo defaults. This is a small, non-independent set of images, not statistical proof of generalization.

For each configuration, the actual worker creates a continuous path. A separate 1200-pixel Canvas renderer uses the same physical geometry and stroke width as the user-facing preview, then downsamples to the worker resolution. Scoring deliberately uses the original cropped grayscale photo, not merely the enhanced optimization target or internal loss. Scores are heuristic, not calibrated human resemblance ratings. Real thread, nail placement and winding tension can differ.

## Selection

Mean over the three promising photo/frame scenarios (two distinct photos):

| Profile | Nails | Maximum passes | Opacity | Original match /100 | Detail similarity | Actual passes | Thread (m) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Quick | 200 | 1,500 | 10% | 69.0 | 54.3% | 1,500 | 566 |
| v3 Balanced (reference) | 200 | 3,500 | 6.5% | 71.3 | 59.2% | 2,814 | 991 |
| Efficient | 240 | 3,000 | 7.5% | 71.3 | 59.0% | 2,376 | 850 |
| 240-nail baseline | 240 | 3,500 | 6.5% | 71.7 | 60.2% | 2,753 | 984 |
| Balanced (new default) | 240 | 4,500 | 5.5% | 72.3 | 61.3% | 3,221 | 1,157 |
| v3 High detail (reference) | 200 | 7,000 | 4% | 72.7 | 61.8% | 4,279 | 1,554 |
| High detail | 240 | 7,000 | 4% | 72.7 | 62.8% | 4,223 | 1,544 |
| 280-nail high detail | 280 | 7,000 | 4% | 73.0 | 62.8% | 4,366 | 1,581 |
| 8,000-cap refinement | 240 | 8,000 | 3.5% | 72.3 | 63.4% | 4,802 | 1,765 |
| Stronger focus variant | 240 | 4,500 | 5.5% | 72.0 | 61.9% | 3,267 | 1,177 |
| Longer-chord variant | 240 | 4,500 | 5.5% | 72.0 | 60.7% | 3,315 | 1,182 |

The 240- and 280-nail base configurations largely plateaued. Efficient preserves about the v3 balanced score with fewer passes; the new Balanced default approaches the v3 high-detail score with roughly 25% fewer passes on the promising scenarios. High detail keeps thinner modeled strands for the user willing to invest more work. The tested stronger focus and longer-chord variants did not clearly outperform the existing optimizer overall, so the original solver was retained. The eight-thousand-cap setting adds passes with mixed quality gains. Quick uses 200 nails to avoid unnecessary setup for a preview.

Preset nail counts are capped to target 5 mm nominal spacing on small boards when possible, not a guarantee of safe installation. This geometric fallback has not been image-quality-tuned for every small frame. An additional private holdout was used to check the selected profiles; the image and its raw results are intentionally excluded.

## Reproduce

Install the optional development-only rasterizer and run (no network, service, or model is required at runtime):

```sh
npm install --no-save @napi-rs/canvas
node benchmarks/sweep.mjs > grid.jsonl
node benchmarks/sweep.mjs --refine > refinements.jsonl
```

Set BENCH_JOBS to limit parallel workers. The optional `--validate --holdout-only --holdout=/path/to/photo.png` command checks the chosen presets and two previous reference presets on a local photo. Never commit personal photographs or private results. The public raw measurements are in [results.jsonl](results.jsonl); runtime measurements are omitted because concurrent workers make them unsuitable for speed comparisons.
