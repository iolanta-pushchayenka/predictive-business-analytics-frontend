import manifest from "./synthetic-manifest.json" with { type: "json" };

// Pinned subset of analytics-core/experiments/results/synthetic-manifest.json.
// An additional file may verify these fixtures, never authorize unrelated CSV uploads.
export const { mapping, formats, options, datasets } = manifest;

export async function verifyChecksum(file, reference, imported) {
    if (!globalThis.crypto?.subtle) throw new Error("SHA-256 requires HTTPS or localhost.");
    if (file.size !== reference.csvBytes) throw new Error("Unexpected byte size.");
    const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const checksum = Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, "0")).join(
        ""
    );
    if (checksum !== reference.sha256) throw new Error("SHA-256 mismatch.");
    if (imported !== undefined) {
        const entries = imported?.datasets?.filter((d) => d.id === reference.id);
        if (
            entries?.length !== 1 ||
            entries[0].sha256 !== checksum ||
            entries[0].rowCount !== reference.rowCount
        )
            throw new Error("Imported manifest mismatch.");
    }
    return checksum;
}

export async function loadDatasets(files, manifestFile, runTask) {
    const imported = manifestFile ? JSON.parse(await manifestFile.text()) : undefined;
    const loaded = [];
    for (const file of files) {
        const ref = datasets.find((d) => file.name === d.id + ".csv");
        if (!ref || loaded.some((d) => d.info.datasetId === ref.id))
            throw new Error("Choose each D1.csv through D5.csv at most once.");
        const datasetChecksum = await verifyChecksum(file, ref, imported);
        const {
            result: { rows, columns }
        } = await runTask("PARSE_FULL", { file });
        if (
            rows.length !== ref.rowCount ||
            JSON.stringify(columns) !== JSON.stringify(Object.values(mapping))
        )
            throw new Error(ref.id + " has an unexpected schema or row count.");
        const { result: validation } = await runTask("VALIDATE_DATASET", {
            rows,
            columns,
            mapping,
            formats
        });
        const checks = validation.analysisEligibility;
        const validRows = validation.report.validSalesRows;
        const customerCount = checks.customerSegmentation.customerCount;
        const calendarDays = checks.salesForecasting.dailyObservations;
        const dates = [...new Set(validation.preparedRows.map((r) => r.date))].sort();
        const eligibility = Object.fromEntries(
            Object.entries(checks).map(([k, v]) => [k, v.status])
        );
        if (
            validation.integrity.status !== "passed" ||
            validRows !== rows.length ||
            customerCount !== ref.eligibleCustomers ||
            calendarDays !== ref.calendarDays ||
            dates.length !== calendarDays ||
            dates[0] !== ref.startDate ||
            dates.at(-1) !== ref.endDate ||
            checks.overallNetSales?.status !== "available" ||
            Object.values(eligibility).some((s) => s !== "available")
        )
            throw new Error(ref.id + " failed validation or eligibility checks.");
        loaded.push({
            rows,
            columns,
            validation,
            info: {
                datasetId: ref.id,
                filename: file.name,
                csvBytes: file.size,
                rowCount: rows.length,
                validRows,
                customerCount,
                calendarDays,
                startDate: dates[0],
                endDate: dates.at(-1),
                datasetChecksum,
                eligibility,
                generatorSeed: ref.generatorSeed,
                schemaVersion: ref.schemaVersion
            }
        });
    }
    return loaded.sort((a, b) => a.info.datasetId.localeCompare(b.info.datasetId));
}
