# Threadloom

Turn a photograph into a continuous-thread string-art pattern. Make your own nail board and use a visual or voice-guided assembly guide to wind a black thread (or optional black and white correction layers) between numbered nails.

Threadloom is an independent, browser-only tool written in plain HTML, CSS and JavaScript. It does not require an account, activation code, subscription, API key, build process, or backend.

## Quick start

1. Download [index.html](index.html) from this repository or clone the project.
2. Open the file in a modern browser. If your browser restricts workers or local storage for local files, serve the folder locally instead:

   ```sh
   git clone https://github.com/eligrinfeld/threadloom.git
   cd threadloom
   python3 -m http.server 8000
   ```

   Open http://localhost:8000 in your browser.
3. Choose a photograph (try the built-in studio portrait or landscape for a starting point). Use the visual photo guide and local suitability assessment to select a sharp, simple image. Auto enhance is optional; crop, zoom and adjust contrast to isolate the subject. For portraits, position the adjustable focus ellipse over the eyes, nose and mouth.
4. Choose a round, rectangular or square frame. Select a standard stretched-canvas preset (8 × 10 through 36 × 48 inches) or enter measured outer dimensions, select inches or centimeters, swap portrait/landscape orientation, and set the nail inset from each outside edge. Choose a benchmarked detail preset (or customize nail count, pass limit and darkness), then click **Generate string art**.
5. Compare the original and simulated artwork in split view; the prepared photo is available separately. Review the simulation match, detail similarity, tonal error reduction and focus-area fit before winding. Try Fine portrait for a thinner black thread or Two-thread portrait for a black/white/black build if important features are missing. Download the nail sequence, print the assembly guide, or export your project as JSON.
6. Use **Build your board** for the material list, nail-coordinate CSV and printable full-size tiled template.
7. Open **Assembly guide** to follow the numbered nails. Tie the thread at the starting nail, wrap the destination nail, and mark each pass as complete. Hands-free mode is optional: pause it if you fall behind. The optional two-thread guide automatically stops at a color change: tie off at the current nail, tie on the next color at the same nail, then wrap the destination.

Photos are processed locally in the browser. Generated patterns and assembly progress are saved in browser storage when supported; export a project file for backup or transfer. The project JSON can contain a cropped image, so share it only when you intend to share that image. Browser speech synthesis depends on the device and its installed voices.

## DIY board

A suggested starting setup for a readily available rectangular stretched canvas:

| Item | Starting specification |
| --- | --- |
| Canvas frame | 16 × 20 inches (40.64 × 50.8 cm), measured outside |
| Nail inset | 0.75 in (1.905 cm) on every side, **only if the stretcher bars are solid at that location** |
| Nail perimeter | 14.5 × 18.5 in (36.83 × 46.99 cm) |
| Nails | 200 small, smooth, narrow-headed pins plus spares |
| Spacing | Approx. 8.4 mm along the perimeter |
| Thread | Strong fine black polyester or nylon; optional white thread of matching thickness; use the generated per-color length estimate and buy extra |
| Tools | Hammer, measuring ruler, pencil, tape, printer, eye protection |

Round and square boards are supported too; the original 50 × 50 cm round board with a 2 cm inset retains a 46 cm nail circle and about 7.2 mm nominal spacing.

**Stretched-canvas warning:** Fabric alone cannot safely hold the nails or the cumulative tension of thousands of strands. Check that the inset lands the pins in solid wooden stretcher bars on all four sides, avoiding staples, corner joints and braces. If the wood is too thin or the frame flexes, use a sturdy separate wooden frame or backing instead. Test pin length and anchoring on scrap material first.

Paint or cover a solid board with a light-colored surface if needed. Print the nail template at **100% scale**, using the selected paper size and no fit-to-page setting. Measure the 5 cm calibration line before trimming and joining the tile borders. Align the outer outline to the measured frame. Nail 1 is at the top center and the numbering increases clockwise as viewed from the front. Nails are spaced at equal distances along the inset perimeter, and do not necessarily land exactly at each corner. The coordinate CSV includes positions relative to both the center and the top-left corner. Keep nails perpendicular with a uniform exposed height, wear eye protection, and use light, even tension.

Once every pass is complete, tie the thread securely to the final nail.

## How it works

The photograph is cropped to the selected nail-area aspect ratio and reduced to a grayscale darkness map with a maximum dimension of 224 pixels. Geometry is expressed in physical centimeters, then projected onto the raster. The target is masked to the inset round or rectangular region. A Web Worker precomputes fractional anti-aliased rasterized lines between valid pairs of nails spaced equally along the inset perimeter. Starting from the first nail, the greedy optimizer chooses the next connection based on the estimated reduction in weighted squared darkness error (with optional portrait focus and local-detail weighting), while avoiding very short chords and recently visited nails and lightly penalizing repeated chords. It updates accumulated opacity after each pass. The sequence is one continuous path, not a collection of disconnected lines. In v5, portrait mode also weights gradients to better retain facial detail. The optional layered profile composites black, white and black in order, with two tie-off points at the same physical nails; its guide and print/text exports identify the color for each pass.

Thread length is calculated from the Euclidean distances between the actual physical nail coordinates, plus a 15% allowance for wraps and waste. The algorithm keeps the best continuous prefix and may stop before the selected maximum. Quick, Efficient, Balanced and High detail presets use offline-tested combinations of nails, opacity and pass limits. Balanced defaults to 240 nails, 4,500 maximum passes and 5.5% modeled opacity. On small boards the recommended count is reduced to aim for 5 mm nominal spacing where the 80-nail minimum permits. Manual adjustment switches to Custom; saving/restoring an existing project preserves its path and nail count. More passes and lower opacity can increase fine detail but substantially increase winding time and thread length. Straight-edge connections on rectangular frames are excluded.

## Photo and pattern quality

The visual guide uses fictional example photographs. Suitability checks tonal separation, edge definition, brightness and competing peripheral detail locally; these are image heuristics, not face recognition. Automatic enhancement uses percentile tone stretching, midtone brightening, smoothing and local contrast. Portrait mode prioritizes the manually adjustable subject ellipse. Optional peripheral lightening is not background segmentation. The primary quality score compares the actual simulated artwork with the **original grayscale crop** using multiscale detail correlation, tonal error and structural similarity. Prepared-target match is also displayed; older projects lacking an original are explicitly labeled as saved-target comparisons. It is not calibrated against physical builds or human likeness ratings. A poor score is a reason to inspect the split view, not a definitive judgment.

The UI renders the same physical geometry on Canvas, provides winding progress and optional speech synthesis, and generates an ordered text list, PNG, project JSON, coordinate CSV, and print-ready guides. There are no third-party runtime dependencies.

## Offline benchmark tuning

Instead of repeatedly searching settings for every uploaded photo, development runs a parameter sweep on representative public fictional fixtures. The independent 1200-pixel renderer draws the actual continuous paths and scores their appearance against the original grayscale crop, separately from the worker's optimization loss. It also records physical thread length and actual passes; the worker may stop early.

The tested grid covers four nail counts, three pass/opacity tiers, five photo/frame scenarios, then six refinements across three promising scenarios. The additional v5 portrait benchmark compares coarse, v4 high detail, feature-aware high detail, fine black and black/white/black profiles in 20 runs. See [benchmark results and methodology](benchmarks/README.md) and [reproducible sweep](benchmarks/sweep.mjs). The guidance optimizes quality versus build effort rather than assuming the largest possible nail count is best. It is not a trained neural model, automatic face detection, or a guarantee of likeness.

## Development

- `index.html` – complete standalone application, including all styles and the inline background worker.
- `tests/worker.test.mjs` – dependency-free smoke tests for the line generator.

Run the tests with Node.js 18 or newer:

```sh
node --test tests/worker.test.mjs
```

Version 1 and 2 projects are migrated to version 3 without changing the circular nail positions, path, or assembly progress. Automated tests cover circle, square, portrait and landscape geometry, tile sizing, valid continuous paths, exact lengths, project migration, image assessment, enhancement, quality metrics, portrait settings, straight-edge exclusion, recommended preset geometry and original-image provenance. Version 3 retains a cropped original and prepared image where available. Version 4 stores per-pass colors for the optional layered workflow. The original and prepared PNGs are restored directly without repeatedly re-cropping, and existing paths remain unchanged. The portrait example was browser-tested in round and 16 × 20-inch rectangular frames, including split view, high-detail generation and winding. The two-thread guide was exercised in the browser, including a color change and manual confirmation. Actual finished artwork depends on thread thickness, nail placement and tension; a physical portrait has not yet been validated against the simulation. Print scaling and speech support vary by browser and device.

## Contributions

Issues, bug reports, ideas and pull requests are welcome. Useful next steps include physical build feedback, improved opacity calibration, additional board shapes, and more sophisticated optimization.

## License

MIT — see [LICENSE](LICENSE). Threadloom is independent and is not affiliated with any commercial string-art kit provider.
