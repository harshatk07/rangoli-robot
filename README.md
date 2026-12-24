# RANGOLI — Autonomous Rangoli Drawing Robot (v2)

**Design and Development of an IoT Based Autonomous Rangoli Design Robot with Web Control**  
Potti Sriramulu Chalavadi Mallikarjunarao College of Engineering & Technology (Autonomous)  
Department of CSE (IoT) · Team Number: 12

Live website: [Rangoli Robot](https://harshatk07.github.io/rangoli-robot/)

A final-year IoT project: a browser-based tool for designing, evaluating and eventually drawing rangoli with a differential-drive ESP32-S3 robot.

**Development status:** simulation and diagnostic software prototype. Real robot motion is not enabled or validated.

## Start the free Rangoli Robot
The static website runs without an account, paid API, database, or backend. Uploaded designs are processed locally, not sent to a server. Once cached, the site can work offline; the initial visit requires connectivity.

From this repository, run:

```sh
python -m http.server 8000 --directory docs
```

Open http://localhost:8000 on the same computer. On a compatible browser, the Bluetooth chooser requires an HTTPS (or localhost) secure context and an explicit click on Scan for robot in the connection dialog. Bluetooth availability varies by device/browser; the simulator works without Bluetooth. The site does not automatically connect to arbitrary nearby devices. Its dialog checks browser support and displays discovery, permission, connection and firmware errors. Scanning is restricted to RANGOLI V2 devices and the expected GATT diagnostic service is verified before accepting a connection. GitHub Pages is configured to deploy the `rangoli-v2` branch and `/docs` directory over HTTPS.

## What works in the prototype

The calm sage-and-ivory two-column dashboard includes clickable pattern presets, downloadable SVG/PNG practice artwork, drag-and-drop import, zoom, playback and visual spacing flags.

- Import SVG outlines/paths, or black-and-white PNG/JPEG/WebP stroke drawings.
- Trace raster strokes to centreline paths locally, with adjustable resolution and polarity.
- Fit the design within an adjustable 2–30 ft area, preserving aspect ratio.
- Estimate minimum recommended area from close-stroke spacing, line width, position error and small features; inspect flagged locations.
- Simplify paths in physical millimetres and compare with the original. Review lost details before accepting.
- Select a simulated 3, 4 or 5 mm gate and enter measured deposited stroke width separately.
- Preview approximate robot movement, nozzle placement, dry travel, operating area and elapsed time. The planner compares bounded stroke-order and dry-travel alternatives using a conservative 4 mm powder contact grid, including turns and both wheels and caster. It reports contact episodes, modeled contacted cells/area, and reduction versus a direct route. No route is certified safe; powder flow and motion settings are editable simulation estimates.
- Export simulation JSON. It is not executable motor commands.
- Connect to matching diagnostic firmware with BLE, transfer bounded geometry into memory, and clear it. No real movement or gate operation is authorized.

See [design limits, hardware status and verification](RANGOLI_V2.md) and [hardware configuration](docs/hardware.json).

## Tests

```sh
node --test tests/v2/*.test.mjs
g++ -std=c++20 -Wall -Wextra -Werror -Ifirmware/v2/include tests/v2/firmware_test.cpp -o /tmp/rangoli-v2-test
/tmp/rangoli-v2-test
```

For a diagnostic firmware **build only** after installing PlatformIO: `pio run -d firmware/v2`. The generic ESP32-S3 diagnostic target compiled successfully in [GitHub Actions](https://github.com/harshatk07/rangoli-robot/actions/runs/51544584590). Verify the exact N16R8 board configuration before uploading any code. See the validation checklist before interacting with physical hardware.

## Repository structure

- `docs/`: static Rangoli Robot, offline assets, shared hardware baseline.
- `firmware/v2/`: isolated diagnostic BLE firmware and testable motion math.
- `tests/v2/`: software and native protocol/geometry tests.
- `core/`, `static/`, `templates/`: legacy backend and website (preserved for reference).
- `firmware/esp32_rangoli_bot/`: mismatched legacy sketch; intentionally blocked from compilation on v2.

The original project and its historical README remain on the [main branch](https://github.com/harshatk07/rangoli-robot/tree/main). Do not assume their older test claims or pin mappings apply to v2.
