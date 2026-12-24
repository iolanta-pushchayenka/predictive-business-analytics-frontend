# Stage 6 collection checklist

1. Open /research/benchmark over HTTPS or localhost in a single regular browser tab. Use a distinct non-personal device alias per device. Record the deployed frontend and backend commits separately if metadata reports null. Sign in for Server runs.
2. Verify D1 through D5. Smoke-test D1 on each device first. Check that the browser saves all three files and can select them together in Verify downloads.
3. For the full default plan select both modes, two warm-ups and five measured repetitions. A with all three operations yields 60 warm-ups and 150 measured attempts. B yields 20 warm-ups and 50 measured attempts. Keep the tab visible and the screen awake.
4. After each series download JSON, CSV and metadata separately. Match the experiment UUID across all three. Check the original files together before opening CSV in a spreadsheet. Transfer the originals to the collection computer and repeat verification there. Retain the originals, including failed attempts. Delete the local checkpoint only after checking the transferred copies.
5. For analysis exclude warm-ups. Review failures, incomplete attempts, missing timings and unconfirmed A comparisons before including measurements. Check planned counts against the intended design even when a smaller configured series passes. Keep smoke tests separate. Use the overlap checks below for repeated downloads.

## Recovery and limitations

Local storage is scoped to the browser profile and site origin, shared across sign-ins. Only observation records and series metadata are checkpointed. Each settled attempt replaces the series snapshot outside the measured interval, including updates to earlier comparison results. An interrupted snapshot excludes unsettled work. Recover by series UUID on the same origin. Recovery allows export without reloading CSV inputs. It never resumes or merges series. Confirm outstanding server work has ended before starting a fresh series.

If storage fills, export the in-memory results before refreshing. The older checkpoint may lack the final attempts. Clearing site data, private browsing or browser eviction can remove checkpoints. Large custom plans can exceed browser quotas.

New A and B exports use the same draft protocol identifier. Verification compares the planned prefix, pinned dataset identifiers and dimensions, run identity, status, timing availability, summary, run index and exact CSV serialization. It checks consistency across files and cannot authenticate their origin or detect coordinated edits. A partial set of observations can agree across files and still require review.

## Checkpoint exports

Use **Pause after mode group** (B shows **Pause after group**). Wait for Paused after both modes of the current repetition or the one selected mode. This lets A finish updating comparison status. Tap each Export button separately and confirm the files are in Downloads or Files. Ordinary mobile browsers can block unattended downloads. Paused exports are marked Interrupted and include the count in each filename. Resume in the same live tab or Stop to end the series. Record any pause in the trial notes because it can affect the environment. Avoid pausing during final collection unless the finalized protocol allows it.

A Stop waits for the current attempt. B Stop can cancel the current trial and retains the incomplete record while requests drain. On error, save the available triplet before retrying. Recover after reload by experimentId, export, and start a fresh series only after checking server activity. The page needs site storage to start. An empty checkpoint has no observations to export.

## Contract and interpretation

The backend document at ../predictive-business-analytics-backend/docs/research/research-protocol.md identifies Research Protocol 1.0 Draft, pending pilot validation. Both experiments export protocolVersion "1.0-draft" and protocolStatus "draft". Confirm any final changes with the researcher before main collection. Keep the protocol revision with the build archive. Never relabel older observations.

The observation schema version is exportVersion 2 in rows and metadata. The separate schemaVersion 1 in the synthetic manifest and A dataset details describes the input data only. The verifier still accepts stage4-v1 for A and stage5-v1 for B with legacy export versions 1 and 2. Verify legacy series separately from the pilot.

Protocol section 9 calls the repeat number runNumber. Use repetition in both experiments, with isWarmup distinguishing phases and executionOrder giving absolute order. The protocol's analytical computation measure maps to operationComputeMs. Preserve the existing raw computationMs for Worker task duration, including work outside the analytical function. totalTimeMs measures the Worker round trip and operationLatencyMs extends through usable result validation. Do not pool these durations. The records JSON and companion metadata JSON together form the complete export.

Version 2 retains the JSON array, CSV header and companion metadata object. Null is an empty CSV cell. Use JSON as authoritative. Both types carry exportVersion, experimentType (A or B), experimentId, runId, timestampUtc, datasetId, datasetChecksum (SHA-256), rowCount, customerCount, calendarDays, deviceId, operation, mode, repetition, isWarmup, executionOrder, status, errorCategory, frontendCommit, backendCommit and coreCommit. Metadata retains experiment, config, datasets, environment, worker, deadlineMs (90000), start/end UTC, outcome, plan size, summary and ordered run index. Interrupted snapshots may lack an end time. Order starts at one, repetition restarts after warm-ups. Success has null errorCategory. Failed and incomplete records retain the error. Summary success and error counts cover measured attempts only.

- A uses eda, forecast or segmentation. Segmentation uses Manual K=3, seed 42, maxIterations 100 and tolerance 0.000001. ttfrMs and selectedFirstKpi are null. operationLatencyMs spans payload setup through usable response, operationComputeMs isolates the calculation, preparationMs is null for prepared Client EDA. Client raw computationMs and totalTimeMs describe task and round trip. Server retains the applicable edaMs, forecastMs or segmentationMs plus totalMs and serialized requestBytes. Other raw fields are null. Inspect timingUnavailable and paired consistencyStatus (passed, failed or not_evaluated).
- B uses ttfr, selectedFirstKpi Total Sales and ttfrMs. See [TTFR](ttfr.md) for visibility, task draining and late errors. A missing KPI stays null. The normal concurrent workflow uses automatic segmentation with seed 42. B leaves isolated operation metrics, requestBytes and consistencyStatus null. Confirm this distinction from the manual A configuration when finalizing the draft.
- Legacy exportVersion 1 uses metadata experiment to establish the type and lacks row version/type and reliable build-state evidence. Verify legacy pairs separately. Original fields stay intact. Checks flag zeros in inapplicable fields and nonpositive TTFR. A real zero is possible for a finite operation interval. Files alone cannot distinguish all fabricated values, authenticate origin or prove the intended plan.

## Pilot controls and environment

After setting a nonpersonal alias, open **Research environment**. Enter the device model, RAM with units, processor, OS and browser versions, network type and conditions, server Node.js version, hosting configuration and region. Use the same values for the same device under unchanged conditions. The verifier checks the environment per alias. Keep changed conditions in separate collections. Changing the alias clears the manual fields. Each series snapshots environment.manual at Start. Unknown values stay null with warnings. Browser and OS estimates come from the user agent and may be incomplete. No raw user agent or hardware fingerprint is saved. Avoid personal names, account names, device identifiers, IP addresses, network names and credentials. Entries are stored in checkpoints and exported metadata. Verify their accuracy independently.

A issues a fresh Worker task or authenticated POST for each operation. Client EDA reuses validated input. B remounts the workspace with a new segmentation cache each trial. Both reuse the prepared Worker while available. Browser code, network connections and server processes can warm up. cacheHit stays null because no end-to-end cache evidence is available. Verify actual task dispatch and requests in a separate diagnostic check. Investigate suspected reuse before accepting observations.

For a D1 pilot on each physical device select both modes, one warm-up and one measured repetition. Expect 12 A observations for all operations and 4 B observations. Keep the device cool and the tab visible. Confirm consistent A results and a visible Total Sales KPI in B. Keep validation failures, interruptions and retries separate. Use the full default counts above only for the main plan.

The observation deadline is 90,000 ms. In A, a usable result arriving at or beyond the deadline is incomplete with errorCategory timeout. Its observed durations are preserved. A timer firing before a result leaves unavailable durations null. Both verifiers flag any A success at or beyond the deadline as invalid in timingOrders and deadlineOrders, including warm-ups and legacy files. B requires a positive TTFR below the deadline. The status mapping is failed for errors and incomplete for timeouts or interruptions. Check errorCategory and retain every attempt.

## Offline verification and combination

Use Node 22.22.2 or compatible from the frontend root. Supply a new directory outside the source checkout and one or more pairs in records then metadata order. Filenames here are placeholders.

```powershell
node scripts/verify.js ../checked laptop.json laptop-meta.json phone.json phone-meta.json
```

Use the browser triplet check for exact CSV agreement. The CLI writes measured.json, measured.csv, warmups.json, warmups.csv, metadata.json and summary.json. It preserves unsuccessful attempts in their phase. No averaging or filtering by success occurs. Inspect timingOrders and comparisonOrders by executionOrder. Exit 0 means the supplied plans passed structural and measurement checks. Review warnings independently for approval and provenance. Exit 2 writes review data for partial series, failures, missing timings or comparison problems. Exit 1 indicates an error such as malformed data, incompatible build, conflict or output failure. Keep the originals and rerun into a fresh directory after resolving problems.

Overlap policy for one experimentId requires matching fixed metadata, execution positions and deep equality of every repeated runId including all values. Keep the longest matching prefix once, preferring a terminal snapshot on ties. Only Interrupted snapshots may extend. Report repeated IDs. Reject conflicting duplicates, divergent positions, different builds or a changed environment for the same alias. Independent retries keep separate IDs. Verify intended devices, experiment types and D1-D5 coverage manually against the study plan. A configured subset can pass. Unknown commits cannot establish equal builds.

Example CLI check with synthetic D1 B records for laptop and phone, one warm-up and one measured repetition per mode, abbreviated below. This tests file handling only.

```json
{
    "devices": ["laptop", "phone"],
    "attempts": 8,
    "measured": 4,
    "warmups": 4,
    "failed": 0,
    "incomplete": 0,
    "duplicates": [],
    "checksPassed": true
}
```

## Freeze and deliver a research build

After approval and commit of all research sources, use a fresh detached checkout at the full reviewed frontend SHA. Verify the research files are tracked. Use a clean shell without inherited VITE overrides or local env files. Example PowerShell in that checkout:

```powershell
git rev-parse HEAD
git status --porcelain --untracked-files=all
npm.cmd ci
npm.cmd ls analytics-core
$env:VITE_RESEARCH_BENCHMARK="true"
$env:VITE_API_URL="https://predictive-business-analytics-backend.onrender.com/api"
# Only after independent confirmation of the live Render deployment:
# $env:VITE_CONFIRMED_BACKEND_COMMIT="<full 40-character deployed SHA>"
npm.cmd run build
git status --porcelain --untracked-files=all
Compress-Archive -Path dist/* -DestinationPath ../research-build.zip
Get-FileHash ../research-build.zip -Algorithm SHA256
Remove-Item Env:VITE_RESEARCH_BENCHMARK
```

Require empty status before and after, matching reviewed HEAD and installed core resolution, successful commands and an unused archive name. Vite reads Git and compares installed npm lock resolution to the project lock. A dirty build records HEAD as the base revision and warns that local changes are excluded from that identity. Unknown Git state is also unsuitable for freezing. Build only from a reviewed, unchanged checkout. Check pilot metadata for frontendDirty false, expected revisions, production true, buildMode production and the intended API via browser requests. Keep the archive, digest, configuration, Node/npm versions and deployment evidence together. Serve the same archived bytes on both devices. A rebuild may differ. Verify Render's active deployment SHA against deployment records before and after collection. Leave the confirmed variable unset when unknown. Local backend HEAD is insufficient. The old VITE_FRONTEND_COMMIT and VITE_BACKEND_COMMIT are ignored. Keep research variables out of ordinary deployment and build it separately.

## Physical phone

Host the static artifact behind an authenticated private HTTPS preview with a certificate trusted on both devices and SPA fallback to index.html. Restrict the entire preview at the host. The research flag controls bundling and does not provide access control. Use an origin already permitted by the same HTTPS API for authenticated requests, including preflight. If access or CORS fails, stop and arrange the approved origin before trials. No new API endpoint is required.

Open the preview on the phone, pass the host access check and sign in through the app in the same tab. Open /research/benchmark on that origin. Phone localhost points to the phone. Plain LAN HTTP may lack secure-context Web Crypto. Transfer the unchanged D1.csv through D5.csv from analytics-core/experiments/data and optional results/synthetic-manifest.json by USB or a private file transfer into Files. Avoid spreadsheet re-saving. Validate on device. Pilot D1 in both modes and check authentication, visible KPI, storage and download behavior before collecting. Transfer each original triplet back via USB or private transfer into separate device and series folders, then verify on the laptop. Never transfer tokens or browser storage.
