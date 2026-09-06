import { Minus, Plus } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Controlled quantity stepper. `max` is the product's stock — the parent
 * never receives a value outside [1, max] from here, so no caller needs
 * to re-clamp what this component reports.
 */
export default function QuantitySelector({ value, max, onChange, size = "md" }) {
  const { t } = useLanguage();
  const atMin = value <= 1;
  const atMax = value >= max;

  const clamp = (next) => Math.max(1, Math.min(next, max));

  const handleInputChange = (event) => {
    const raw = event.target.value;
    if (raw === "") return; // let the user clear the field while typing
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    onChange(clamp(parsed));
  };

  const handleBlur = (event) => {
    if (event.target.value === "") onChange(1);
  };

  const buttonSize = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  const inputWidth = size === "sm" ? "w-9" : "w-12";

  return (
    <div
      className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border-strong)]"
      role="group"
      aria-label={t("productDetails.quantity")}
    >
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={atMin}
        aria-label={t("productDetails.decreaseQuantity")}
        className={`flex ${buttonSize} items-center justify-center text-[var(--color-ink-soft)]
          transition-colors duration-200 ease-[var(--ease-standard)]
          hover:text-[var(--color-ink)] disabled:opacity-30 disabled:hover:text-[var(--color-ink-soft)]`}
      >
        <Minus className="h-3.5 w-3.5" strokeWidth={2} />
      </button>

      <input
        type="text"
        inputMode="numeric"
        value={value}
        onChange={handleInputChange}
        onBlur={handleBlur}
        aria-label={t("productDetails.quantity")}
        className={`${inputWidth} border-x border-[var(--color-border)] bg-transparent py-1.5 text-center text-sm
          text-[var(--color-ink)] focus:outline-none`}
      />

      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={atMax}
        aria-label={t("productDetails.increaseQuantity")}
        className={`flex ${buttonSize} items-center justify-center text-[var(--color-ink-soft)]
          transition-colors duration-200 ease-[var(--ease-standard)]
          hover:text-[var(--color-ink)] disabled:opacity-30 disabled:hover:text-[var(--color-ink-soft)]`}
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
    </div>
  );
}
