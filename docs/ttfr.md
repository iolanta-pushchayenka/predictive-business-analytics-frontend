# Experiment B · Time to First Result

## Research Protocol 1.0 Draft

Pilot validation is pending. New B records and companion metadata use exportVersion 2. Metadata carries protocolVersion "1.0-draft" and experimentType B. The input dataset schemaVersion 1 is independent. Older stage5-v1 exports remain readable. Use repetition for the protocol's runNumber. Keep cacheHit null because fresh trial state cannot establish end-to-end cache behavior.

For the physical D1 pilot, enter the manual environment after choosing the alias and confirm the build revisions. Select both modes, one warm-up and one measured repetition per mode, yielding four attempts per device. Keep unsuccessful attempts and verify all three files. The steps below describe the larger draft plan.

Use an optimized build with `VITE_RESEARCH_BENCHMARK=true`. See [research collection](research-collection.md) for verified revisions and draft status. Use HTTPS or localhost for Web Crypto. Keep the API, build, network and power settings consistent.

1. Sign in normally in the same tab, then open `/research/benchmark`. AuthProvider retains its existing sessionStorage model. Select the five original synthetic CSV files and validate them. The optional manifest adds a check against the pinned references.
2. Select **B - Time to First Result (TTFR)**, a nonpersonal device alias, all five sizes and both modes. Keep 2 warm-ups and 5 measured repetitions. Verify 20 warm-ups plus 50 measured attempts. Each size starts Client then Server, reversing the pair for each subsequent repetition. Execution order includes warm-ups.
3. Keep the page in the foreground at the top, with Total Sales unobstructed. Avoid scrolling or switching tabs. Confirm the transition from validation to the analysis dashboard and the progress indicator. The first run may include lazy chunk loading. The prepared Worker, browser and network can warm up.
4. Export JSON, CSV and metadata after completion or Stop. Export before restarting or leaving. A retry is a fresh series with new IDs. There is no automatic replacement of failed observations. The measured file includes unsuccessful attempts. Use status to identify successful observations and retain failures for review. Repeat separately on a physical laptop and smartphone, retaining distinct device aliases and recording browser/OS versions and orientation. Metadata includes browser family/major and OS family where recognized.
5. For a separate pilot, stop during loading, verify partial export and restart. Inspect requests for all three authenticated POSTs and absence of sessionKey. Check that the ordinary dashboard still uses history. Do not copy tokens or request bodies into experiment notes.

## Boundaries and differences from ordinary use

The controller mounts the shared workspace and actual UploadPage at validated step 4, using the checksum-verified rows, mapping, formats and validation output. It clicks the enabled Continue button. Its handler takes a browser performance.now() reading immediately before React Router navigation. File reading, parsing, selection, validation and initial Worker setup are excluded.

The router replaces the research location with a run ID in location state. This keeps the controller mounted in the same document. The workspace switches to the lazy AnalysisPage without pushing /analysis or repeating the protected-route check. The normal route still navigates to /analysis. Each attempt remounts the workspace with a fresh analysis version, empty hook state and segmentation cache. A microtask prevents discarded StrictMode effects from launching duplicate work. EDA, seven-day Forecast and automatic Segmentation (seed 42) start together through the usual hooks. Experiment A uses Manual K=3 for isolated segmentation. Confirm this workload distinction in the final protocol. B exports null isolated operation timings, requestBytes and consistencyStatus. Client jobs share one Worker. Server calls use the current token and omit the history key, so this excludes history writes and differs from ordinary server history.

The endpoint is the first **Total Sales** value, the first card in the EDA grid. Only valid canonical decimal revenue reaches the trial card. Its React ref schedules two animation frames after DOM commit. At the second frame or later the value must contain formatted money, remain connected in a visible document, have nonzero dimensions and pass a viewport center hit test. CSS visibility and opacity are checked when checkVisibility is supported. A second performance.now() reading freezes TTFR. This estimates first paint and can include extra frame time. It cannot confirm physical display, actual attention or complete glyph visibility. UTC is a label only. Node clocks and isolated operation metrics never enter the duration.

The 90-second deadline covers the entire attempt including outstanding work. There is also a pre-click setup watchdog. A trial waits for all three tasks, including local forecast history, before advancing. A late workload failure can retain an observed duration with unsuccessful status. A missing observation stays null. Stop, timeout, hidden document or failure halts the series and cancels Worker jobs. In-flight HTTP requests drain under their existing deadlines. A lost response cannot establish when Node finished. Confirm the server is idle before restarting. Leaving the page disposes the Worker. Recover settled attempts from the local checkpoint if available. No telemetry service is used.

## Legacy version 1 example export

This single row came from an automated headless Chrome client smoke test with a 1344 × 702 viewport. The alias identifies the test configuration. The timing is illustrative and should be excluded from the physical-device study.

```json
{
    "experimentId": "1104de3e-03d0-4c10-a558-71f40f72b6b7",
    "deviceId": "laptop",
    "frontendCommit": null,
    "backendCommit": null,
    "coreCommit": "0d3d013360af65102c734edb23eeab700169b65d",
    "datasetId": "D5",
    "operation": "ttfr",
    "mode": "client",
    "repetition": 5,
    "isWarmup": false,
    "executionOrder": 35,
    "datasetChecksum": "2bbfbc99b5edbb1ecfe4489fe92f702cc2cca3e0270bb0a60b9e780c14e0f89a",
    "rowCount": 50000,
    "customerCount": 200,
    "calendarDays": 365,
    "runId": "bbd053e5-337d-4e53-8f2d-c38a20ef8cc5",
    "timestampUtc": "2026-12-24T01:16:23.304Z",
    "selectedFirstKpi": "Total Sales",
    "ttfrMs": 1088,
    "status": "success",
    "errorCategory": null
}
```
