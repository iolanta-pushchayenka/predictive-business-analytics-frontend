import { useRef, useState } from "react";
import { useAnalysisWorker } from "./useAnalysisWorker.js";

const initialFormats = {
    date: "",
    amount: "",
    twoDigitYearCentury: 2000
};

// Manage the CSV Wizard and delegate processing to Web Worker.
export function useCsvUpload() {
    const { runTask, cancelAll } = useAnalysisWorker();

    const [currentStep, setCurrentStep] = useState(1);
    const [file, setFile] = useState(null);
    const [columns, setColumns] = useState([]);
    const [preview, setPreview] = useState([]);
    const [error, setError] = useState("");

    const [confirmedMapping, setConfirmedMapping] = useState(null);
    const [fullDataset, setFullDataset] = useState(null);
    const [initialProfile, setInitialProfile] = useState(null);

    const fullRows = fullDataset?.rows ?? [];

    const [previewLoading, setPreviewLoading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [fileVersion, setFileVersion] = useState(0);
    const [analysisVersion, setAnalysisVersion] = useState(0);
    const [historySessionKey, setHistorySessionKey] = useState(null);
    const [formats, setFormats] = useState({ ...initialFormats });
    const [formatDetection, setFormatDetection] = useState(null);
    const [validationResult, setValidationResult] = useState(null);
    const [processingMode, setProcessingMode] = useState("client");

    const operationIdRef = useRef(0);
    const processingRef = useRef(false);

    // Select a new CSV and request the first five rows.
    async function handleFileSelect(selectedFile) {
        const operationId = ++operationIdRef.current;

        // Stop processing the previously selected dataset.
        cancelAll();
        processingRef.current = false;

        setFileVersion((version) => version + 1);
        setAnalysisVersion((version) => version + 1);
        setCurrentStep(1);
        setFile(null);
        setColumns([]);
        setPreview([]);
        setError("");
        setConfirmedMapping(null);
        setFullDataset(null);
        setInitialProfile(null);
        setPreviewLoading(false);
        setProcessing(false);
        setFormats({ ...initialFormats });
        setFormatDetection(null);
        setValidationResult(null);
        setHistorySessionKey(null);
        setProcessingMode("client");

        if (!selectedFile) return;

        if (!selectedFile.name.toLowerCase().endsWith(".csv")) {
            setError("Please select a CSV file.");
            return;
        }

        if (selectedFile.size === 0) {
            setError("The selected file is empty.");
            return;
        }

        setPreviewLoading(true);

        try {
            const { result } = await runTask("PARSE_PREVIEW", {
                file: selectedFile
            });

            // Ignore results belonging to an older upload.
            if (operationId !== operationIdRef.current) return;

            setFile(selectedFile);
            setColumns(result.columns);
            setPreview(result.rows);
        } catch (err) {
            if (operationId !== operationIdRef.current) return;
            if (err.name === "AbortError") return;

            setError(err.message || "Failed to read CSV file.");
        } finally {
            if (operationId === operationIdRef.current) {
                setPreviewLoading(false);
            }
        }
    }

    // Parse the complete CSV before opening Column Mapping.
    async function handleContinueFromUpload() {
        if (!file || previewLoading || processingRef.current) {
            return;
        }

        setError("");

        if (fullDataset) {
            setCurrentStep(2);
            return;
        }

        const operationId = ++operationIdRef.current;

        processingRef.current = true;
        setProcessing(true);

        try {
            const { result } = await runTask("PARSE_FULL", {
                file
            });

            if (operationId !== operationIdRef.current) return;

            setFullDataset(result);
            setColumns(result.columns);
            setPreview(result.rows.slice(0, 5));
            setFormatDetection(null);
            setFormats({ ...initialFormats });
            setCurrentStep(2);
        } catch (err) {
            if (operationId !== operationIdRef.current) return;
            if (err.name === "AbortError") return;

            setError(err.message || "Failed to process CSV.");
        } finally {
            if (operationId === operationIdRef.current) {
                processingRef.current = false;
                setProcessing(false);
            }
        }
    }

    // Profile the dataset and detect date and amount formats in Worker.
    async function handleMappingConfirm(mapping) {
        if (!fullDataset || processingRef.current) return;

        const operationId = ++operationIdRef.current;

        setError("");
        processingRef.current = true;
        setProcessing(true);

        try {
            // Validate mapping and generate the initial dataset profile.
            const { result: profile } = await runTask("PROFILE_DATASET", {
                rows: fullDataset.rows,
                columns: fullDataset.columns,
                mapping
            });

            if (operationId !== operationIdRef.current) return;

            // Detect supported date and amount formats.
            const { result: detection } = await runTask("DETECT_FORMATS", {
                rows: fullDataset.rows,
                columns: fullDataset.columns,
                mapping
            });

            if (operationId !== operationIdRef.current) return;

            // Preselect only formats detected without ambiguity.
            const suggestedFormats = {
                date: detection.date.status === "detected" ? detection.date.suggestedFormat : "",
                amount:
                    detection.amount.status === "detected" ? detection.amount.suggestedFormat : "",
                twoDigitYearCentury: 2000
            };

            setInitialProfile(profile);
            setConfirmedMapping(mapping);
            setAnalysisVersion((version) => version + 1);
            setFormatDetection(detection);
            setFormats(suggestedFormats);
            setValidationResult(null);
            setHistorySessionKey(null);
            setCurrentStep(3);
        } catch (err) {
            if (operationId !== operationIdRef.current) return;
            if (err.name === "AbortError") return;

            setError(err.message || "Failed to detect dataset formats.");
        } finally {
            if (operationId === operationIdRef.current) {
                processingRef.current = false;
                setProcessing(false);
            }
        }
    }

    // Reset mapping-dependent results when the user edits columns.
    function handleMappingChange() {
        ++operationIdRef.current;
        cancelAll();

        processingRef.current = false;
        setProcessing(false);
        setConfirmedMapping(null);
        setInitialProfile(null);
        setFormatDetection(null);
        setFormats({ ...initialFormats });
        setValidationResult(null);
        setHistorySessionKey(null);
        setAnalysisVersion((version) => version + 1);
        setError("");
    }

    // Update selected formats and invalidate previous validation results.
    function handleFormatChange(nextFormats) {
        if (processingRef.current) {
            ++operationIdRef.current;
            cancelAll();
            processingRef.current = false;
            setProcessing(false);
        }

        setFormats(nextFormats);
        setAnalysisVersion((version) => version + 1);
        setValidationResult(null);
        setHistorySessionKey(null);
        setError("");
    }

    // Normalize and validate the dataset using confirmed formats.
    async function handleValidateDataset() {
        if (
            !confirmedMapping ||
            !fullRows.length ||
            !formats.date ||
            !formats.amount ||
            processingRef.current
        ) {
            return;
        }

        const operationId = ++operationIdRef.current;

        setError("");
        setValidationResult(null);
        processingRef.current = true;
        setProcessing(true);

        try {
            const { result } = await runTask("VALIDATE_DATASET", {
                rows: fullRows,
                columns: fullDataset.columns,
                mapping: confirmedMapping,
                formats
            });

            if (operationId !== operationIdRef.current) return;

            // Create one session identifier for the validated dataset.
            setHistorySessionKey(crypto.randomUUID());
            setValidationResult(result);
            setCurrentStep(4);
        } catch (err) {
            if (operationId !== operationIdRef.current) return;
            if (err.name === "AbortError") return;

            setError(err.message || "Failed to validate dataset.");
        } finally {
            if (operationId === operationIdRef.current) {
                processingRef.current = false;
                setProcessing(false);
            }
        }
    }

    // Return to the previous CSV Wizard step.
    function handleBack() {
        if (processingRef.current || previewLoading || currentStep <= 1) {
            return;
        }

        setError("");
        setCurrentStep((step) => step - 1);
    }

    // Update the selected analysis computation mode.
    function handleProcessingModeChange(mode) {
        if (mode !== "client" && mode !== "server") {
            return;
        }

        // Invalidate results only when the mode actually changes.
        if (mode !== processingMode) {
            setProcessingMode(mode);
            setAnalysisVersion((version) => version + 1);
        }
    }

    return {
        currentStep,
        file,
        columns,
        preview,
        error,
        confirmedMapping,
        fullRows,
        initialProfile,
        previewLoading,
        processing,
        fileVersion,
        analysisVersion,
        historySessionKey,
        formats,
        formatDetection,
        validationResult,
        processingMode,

        // Share the same Worker with AnalysisPage.
        runTask,
        cancelAll,

        handleFileSelect,
        handleContinueFromUpload,
        handleMappingConfirm,
        handleMappingChange,
        handleFormatChange,
        handleValidateDataset,
        handleBack,
        handleProcessingModeChange
    };
}
