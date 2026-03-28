type AnalyzeFlowToggleProps = {
  checked: boolean;
  disabled?: boolean;
  onChange: (nextValue: boolean) => void;
};

export function AnalyzeFlowToggle({
  checked,
  disabled,
  onChange,
}: AnalyzeFlowToggleProps) {
  return (
    <label className={`toggle-card ${disabled ? "toggle-disabled" : ""}`}>
      <div>
        <p className="toggle-label">Analyze full flow</p>
        <p className="muted small">
          Safely follows the suspicious page through multiple steps and checks where
          the flow becomes risky.
        </p>
      </div>
      <button
        aria-checked={checked}
        className={`toggle-switch ${checked ? "toggle-switch-on" : ""}`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        role="switch"
        type="button"
      >
        <span className="toggle-thumb" />
      </button>
    </label>
  );
}
