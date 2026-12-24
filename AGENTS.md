# RANGOLI v2 — development instructions

## Workflow
Work on rangoli-v2, preserve main. Inspect existing implementation before changing it. Keep changes small and tested. Do not claim hardware verification from simulation. Do not publish credentials. Repository is public; exclude personal data and secrets.

## Hardware baseline
Use docs/hardware.json as the shared configuration contract. Confirmed design choices are not equivalent to measured hardware results. Null values block real motion until calibrated. Never silently substitute legacy defaults.
ESP32-S3 WROOM N16R8 S3-PRO; two N25 12 V 170 RPM encoder motors; TA6586 ZK-5AD driver; MG995 servo (MG996R alternative not finalized); MPU6500. Verify driver input truth table, encoder voltage compatibility and board pin conflicts (especially microSD on GPIO10/11) before enabling outputs. Have physical wiring and battery protection checked by a qualified supervisor. Keep motors disabled and gate closed on boot, fault, stale commands or connection loss. No automatic restart after fault.

## Software direction
Preserve existing FastAPI/OpenCV and WSS implementation as a reference and optional backend. Proposed primary architecture: static HTTPS website with local SVG/black-white raster processing in a worker, Web Bluetooth GATT and onboard motion control. Validate browser support and performance; do not require cloud or database for basic drawing. Keep simulation separate from real hardware mode.
- SVG: preserve open/closed paths and transforms, flatten curves with physical error tolerance.
- Raster: centerline extraction for strokes, separate fill strategy for filled shapes.
- Workspace: adjustable from 609.6 mm (2 ft), aspect ratio preserved. Calculate minimum feasible size using measured deposited width, positional uncertainty, curvature and spacing. Offer resize or simplification preview before approval.
- Simplification: physical-unit RDP, small-feature removal and symmetry preservation; report measured deviation, not constants.
- Planning: account for wheel/caster swept footprint, nozzle offset, existing powder, dry travel and workspace clearance. Replace constant smudge-risk placeholders. Distinguish design area from robot operating area.
- Firmware: calibrated encoder counts per wheel revolution, closed-loop motion, IMU heading, bounded command buffer, local watchdog, explicit emergency stop, calibrated gate positions and timing. Do not assume hole diameter equals deposited line width.
- Tests: unit tests for geometry, SVG open paths, scaling, feasibility, simplification, nozzle transform, footprint, protocol and fault behavior. Compile firmware before hardware testing; record actual results separately.

## Milestones
1. Audit current repository and reconcile hardware configuration.
2. Implement and test geometry and feasibility engine.
3. Upgrade simulator and UI.
4. Implement BLE protocol and firmware integration.
5. Supervised physical calibration and validation.
6. Deployment and final report.

## Known blockers
Exact wheel track, nozzle offsets, encoder CPR, servo positions, powder widths and safe motion limits require measurement. Legacy firmware was located at firmware/esp32_rangoli_bot/esp32_rangoli_bot.ino and uses incompatible hardware/pins. It is retained as reference with a build guard on this branch. Existing README verification claims are not independently confirmed.


## Current implementation
The v2 static studio is in docs/ and the diagnostic-only firmware is in firmware/v2/. Run tests with node --test tests/v2/geometry.test.mjs and the native C++ test documented in README.md. No actuator outputs are implemented in the v2 firmware. Do not remove the legacy build guard or authorize motion without verified physical calibration and review.
