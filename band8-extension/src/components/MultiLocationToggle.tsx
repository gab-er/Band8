type MultiLocationToggleProps = {
  checked: boolean;
  disabled?: boolean;
  onChange: (nextValue: boolean) => void;
};

export function MultiLocationToggle({
  checked,
  disabled,
  onChange,
}: MultiLocationToggleProps) {
  return (
    <label className={`toggle-card ${disabled ? "toggle-disabled" : ""}`}>
      <div>
        <p className="toggle-label">Inspect from multiple locations</p>
        <p className="muted small">
          Checks this link from several regions to detect cloaking or geo-fenced
          behavior.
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
