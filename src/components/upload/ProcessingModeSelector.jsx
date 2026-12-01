import "./ProcessingModeSelector.css";

const modes = [
    {
        value: "client",
        title: "Client-side processing",
        description:
            "Calculations run locally in your browser. Your CSV is not uploaded to the server."
    },
    {
        value: "server",
        title: "Server-side processing",
        description:
            "Your dataset is sent to the server for analysis. Results can be used for server-side history."
    }
];

// Allow the user to select where the analysis will run.
export default function ProcessingModeSelector({ value, onChange, disabled = false }) {
    return (
        <fieldset className="processing-mode" disabled={disabled}>
            <legend>Choose processing mode</legend>

            <p className="processing-mode-description">
                Select where your dataset will be processed.
            </p>

            <div className="processing-mode-options">
                {modes.map((mode) => (
                    <label
                        key={mode.value}
                        className={`processing-mode-option ${
                            value === mode.value ? "processing-mode-option--selected" : ""
                        }`}
                    >
                        <input
                            type="radio"
                            name="processingMode"
                            value={mode.value}
                            checked={value === mode.value}
                            onChange={() => onChange(mode.value)}
                        />

                        <span className="processing-mode-content">
                            <strong>{mode.title}</strong>
                            <span>{mode.description}</span>
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
