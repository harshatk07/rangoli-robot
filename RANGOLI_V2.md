# RANGOLI v2 — engineering and validation notes

## Architecture
Browser (SVG parser or raster decoder) → local Web Worker (centrelines, millimetre scaling, simplification, spacing analysis and simulation) → Canvas preview / JSON export. Optional Web Bluetooth sends a bounded diagnostic geometry payload to ESP32-S3 RAM. The protocol uses sequenced chunks, FNV-1a integrity checking, length limits and a timeout. Integrity checking is not authentication. Diagnostic mode deliberately has no actuator commands and never energizes the drive or servo outputs. There is no remote server or database.

## Design decisions
The 2 ft minimum is a project requirement (609.6 mm). The 30 ft maximum, 8 MB input limit, sampling bounds, provisional stroke-width defaults and bounded multi-order route comparison are software design choices, not robot specifications. The minimum-size calculation is a heuristic, not a certified feasibility decision. In particular, intentional intersections, curved/staggered details and raster artifacts may produce misleading flags; checks can be incomplete if complexity limits are reached. Simplification removes small paths and uses Ramer–Douglas–Peucker; it is not a symmetry-aware optimizer. SVG support covers common outline geometry and transforms, not all SVG rendering (text, masks, filters, clip paths and external resources are not reproduced); raster tracing assumes line-oriented designs, not automatic filled-region hatching or multi-colour layouts. Tiny junction artifacts (up to approximately three source pixels across) may be merged or removed when attached to a junction, and the preview reports this; isolated short strokes are preserved.

The simulator treats the nozzle as offset from the differential-drive axle, draws straight segments and repositions with the gate simulated closed. It estimates wheel/caster footprint contacts rather than guaranteeing powder preservation. Smooth curvature tracking, exact gate response, collision-free routing and real closed-loop hardware execution remain unimplemented. Simulated time is an estimate. Coordinate and gate geometry are provisional. A nominal gate aperture is not a deposited powder width.
 
### Powder-aware planning
The direct nearest-stroke plan is a baseline. A bounded search compares alternative stroke orders/directions and forward/reverse dry travel with L-shaped or outside-perimeter detours; it ranks modeled contacted powder cells first, retains a route only if it does not increase sampled contact exposure, then considers contact episodes and time. The swept circular footprints include the left and right wheels, caster, position error and sampling margin; powder cells are marked as the nozzle draws. The 4 mm grid is conservative and may overestimate actual contact area. Orange marks in Robot view are a bounded representative visualization of potentially contacted cells, not physical damage. Contact episodes split when contact stops and resumes; by-phase and by-part counts can overlap. Faster or slower motion changes modeled time but not geometric clearance for the same route. Time omits acceleration, settling and gate latency; powder consumption uses an optional measured flow rate × drawing time. The robot starts near the first stroke on a blank floor; docking, exit, obstacles, existing powder, air disturbance, traction and floor boundaries are not modeled. Operating bounds may extend outside the selected drawing area. A zero-contact estimate is not hardware verification; no clean route found does not prove impossibility. Actual dimensions, powder flow, safe speeds and physical behavior need supervised calibration before motion is authorized.


## Hardware data and prerequisites
The baseline in docs/hardware.json distinguishes design choices, estimates and unknown values. Hardware must be inspected and tested by a qualified supervisor before enabling actuator outputs. Required measurements/verification:
- Exact board model and pin mapping, including board accessories that may occupy GPIO10/11.
- Actual driver truth table and safe electrical limits, voltage/logic compatibility, verified grounding and supply protection.
- Encoder counts per wheel revolution, directions, effective wheel diameter and track width.
- Actual nozzle and caster offsets, clearance from floor and gate positions (closed / each hole).
- Deposited line widths and gate opening/closing delay at representative speeds using appropriate rangoli material; repeatability, tracking errors and safe speed limits.
- Fail-safe behavior on reset, connection loss, undervoltage, faults, timeout, and emergency stop. No automatic restart.

A qualified supervisor should verify all physical wiring, safety of the power system and mechanical containment. Do not use the legacy firmware: it targets a TB6612FNG/MPU6050/ESP32-WROOM arrangement with different pins. The v2 firmware is diagnostic-only: even a successful BLE upload is not an execution test.

## Verification at this revision

| Check | Status |
| --- | --- |
| Node geometry and protocol unit suite | 37 tests passed locally (including footprint contact by phase/part, modeled area, route improvement, speed-invariance of geometric contact, timing, UI controls, plus earlier coverage) |
| Portable native C++ protocol and motion-model unit test | Passed (strict warnings) |
| Live browser UI, SVG/PNG/JPEG/WebP import, Canvas preview, playback and auto-resize | Passed on the previous published sage-and-ivory dashboard in desktop Chrome; sample SVG and PNG both traced 11 strokes with no spacing flags at default 2 × 2 ft. JPEG and WebP encodings of the same test pattern also traced 11 strokes; all three built-in patterns passed default spacing. Simplification and recommended resizing also passed; JSON export was downloaded and verified and an intentionally malformed SVG produced a readable error while retaining the previous pattern. |
| Offline and actual BLE Web APIs | Cache manifest tested; offline behavior and physical connection not yet validated. The browser connection dialog exposes unsupported API and scan errors; successful GATT discovery and diagnostic lock are unit-tested with a mock device. |
| ESP32-S3 PlatformIO firmware compilation | Passed in [GitHub Actions run 51544584590](https://github.com/harshatk07/rangoli-robot/actions/runs/51544584590), after correcting an SDK symbol collision. Compiled for the generic ESP32-S3-DevKitC-1-N8 diagnostic target (not the exact N16R8 configuration); no firmware uploaded. RAM usage 76,796 / 327,680 bytes, application flash 944,077 / 3,342,336 bytes. |
| Actual BLE pairing and diagnostic payload on board | Pending physical hardware |
| Autonomous drawing, measured accuracy, safety and calibration | Pending physical hardware and control integration |
| Legacy Python/FastAPI pipeline tests | Not run; OpenCV unavailable |

The original lotus PNG fixture initially produced 53 fragmented strokes and an excessively large size recommendation; junction cleanup reduced it to 11 strokes with estimated spacing passing at 2 × 2 ft. Both the actual PNG fixture and corresponding SVG path data are regression tested. The software test suite does not validate the physical robot. A review demonstration can use the simulator independently of the robot. The BLE connection can only be demonstrated against successfully built and validated diagnostic firmware on compatible hardware.

## Recommended completion order
1. Static site published over HTTPS, desktop browser workflows verified; verify on intended phones and laptops, including offline cache.
2. Diagnostic firmware compiles on the generic ESP32-S3 target. Review actual N16R8 board identification, correct flash/PSRAM configuration and perform supervised connector/diagnostic tests before uploading to the project board.
3. Record measured geometry and actuator/sensor calibration in hardware.json and validate a revised controller with outputs disabled first.
4. Develop and independently review drive/servo safety, finite command execution, local stop and fail-safe state machine before authorizing powered movement.
5. Validate real drawing accuracy and powder preservation with supervised trials. Report measured results, not simulation estimates.
