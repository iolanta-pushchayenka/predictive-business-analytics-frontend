export const protocolVersion = "1.0-draft";
export const environmentFields = {
    deviceModel: "Device model",
    ram: "RAM (include units)",
    processor: "Processor",
    osVersion: "OS and version",
    browserVersion: "Browser and version",
    network: "Network type and conditions",
    nodeVersion: "Server Node.js version",
    hosting: "Hosting platform and instance configuration",
    region: "Hosting region"
};
export const fieldLimit = 120;
export function manualEnvironment(input = {}) {
    return Object.fromEntries(
        Object.keys(environmentFields).map((key) => [key, input[key]?.trim() || null])
    );
}
export const inapplicable = {
    A: { ttfrMs: null, selectedFirstKpi: null },
    B: {
        operationComputeMs: null,
        computationMs: null,
        operationLatencyMs: null,
        preparationMs: null,
        requestBytes: null,
        consistencyStatus: null
    }
};
