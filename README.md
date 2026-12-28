# Threadloom

Turn a photograph into a continuous-thread string-art pattern. Make your own nail board and use a visual or voice-guided assembly guide to wind a single thread between numbered nails.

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
3. Choose a photograph (the built-in cat example is a good starting point). Crop, zoom and adjust contrast to isolate the subject.
4. Set the nail count, maximum number of thread passes, thread darkness, and nail-circle diameter. Click **Generate string art**.
5. Preview the result or compare it with the grayscale source. Download the nail sequence, print the assembly guide, or export your project as JSON.
6. Use **Build your board** for the material list, nail-coordinate CSV and printable full-size tiled template.
7. Open **Assembly guide** to follow the numbered nails. Tie the thread at the starting nail, wrap the destination nail, and mark each pass as complete. Hands-free mode is optional: pause it if you fall behind.

Photos are processed locally in the browser. Generated patterns and assembly progress are saved in browser storage when supported; export a project file for backup or transfer. The project JSON can contain a cropped image, so share it only when you intend to share that image. Browser speech synthesis depends on the device and its installed voices.

## DIY board

A suggested starting setup:

| Item | Starting specification |
| --- | --- |
| Board | Approx. 20 × 20 inches (50 × 50 cm), 1/2–3/4 inch plywood or MDF |
| Nail circle | 46 cm diameter (18.1 inches) |
| Nails | 200 small, smooth, narrow-headed nails plus spares |
| Spacing | Approx. 7.2 mm along the circumference |
| Thread | Strong fine black polyester or nylon; use the generated length estimate and buy extra |
| Tools | Hammer, measuring ruler, pencil, tape, printer, eye protection |

Paint the board white or another light color. Print the nail template at **100% scale**, without fit-to-page, using the selected paper size. Measure the 5 cm calibration line before taping the tile borders together. Nail 1 is at 12 o'clock; numbers increase clockwise as seen from the front. Keep the nails perpendicular with a uniform exposed height. Test your nails in scrap wood first, protect your eyes, and use gentle, even thread tension.

Once every pass is complete, tie the thread securely to the final nail.

## How it works

The image is cropped and reduced to a 224 × 224 grayscale darkness map masked to the circular loom. A Web Worker precomputes rasterized lines between valid pairs of equally spaced nails. Starting from the first nail, the greedy optimizer chooses the next connection based on the estimated reduction in squared darkness error, while avoiding very short chords and recently visited nails and lightly penalizing repeated chords. It updates accumulated opacity after each pass. The sequence is one continuous path, not a collection of disconnected lines.

Thread length is calculated from the exact chord lengths for the chosen diameter, plus a 15% allowance for wraps and waste. The algorithm may stop before the selected maximum when additional passes are no longer improving the approximation.

The UI renders the path on Canvas, provides winding progress and optional speech synthesis, and generates an ordered text list, PNG, project JSON, coordinate CSV, and print-ready guides. There are no third-party runtime dependencies.

## Development

- `index.html` – complete standalone application, including all styles and the inline background worker.
- `tests/worker.test.mjs` – dependency-free smoke tests for the line generator.

Run the tests with Node.js 18 or newer:

```sh
node --test tests/worker.test.mjs
```

The initial version has been tested for basic generation and winding in a browser. Actual finished artwork depends on thread thickness, nail placement and tension; a physical portrait has not yet been validated against the simulation. Print scaling and speech support vary by browser and device.

## Contributions

Issues, bug reports, ideas and pull requests are welcome. Useful next steps include physical build feedback, improved opacity calibration, support for different board shapes, and more sophisticated optimization.

## License

MIT — see [LICENSE](LICENSE). Threadloom is independent and is not affiliated with any commercial string-art kit provider.
