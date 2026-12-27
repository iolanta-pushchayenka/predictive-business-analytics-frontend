import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { consolidate } from "./consolidate.js";
import { serialize } from "../src/research/export.js";

try {
    const [out, ...files] = process.argv.slice(2);
    if (!files.length || files.length % 2)
        throw Error(
            "Usage: node scripts/verify.js NEW_DIRECTORY records.json metadata.json [records.json metadata.json ...]"
        );
    function read(file) {
        try {
            return JSON.parse(readFileSync(file, "utf8"));
        } catch (e) {
            throw Error(file + " - " + e.message, { cause: e });
        }
    }
    const pairs = [];
    for (let i = 0; i < files.length; i += 2)
        pairs.push({ records: read(files[i]), meta: read(files[i + 1]) });
    const result = consolidate(pairs);
    mkdirSync(out);
    for (const [key, data] of Object.entries(result)) {
        writeFileSync(join(out, key + ".json"), JSON.stringify(data, null, 2));
        if (key === "measured" || key === "warmups")
            writeFileSync(join(out, key + ".csv"), serialize("csv", data));
    }
    console.log(JSON.stringify(result.summary, null, 2));
    if (!result.summary.checksPassed) process.exitCode = 2;
} catch (e) {
    console.error("Verification failed:", e.message);
    process.exitCode = 1;
}
