import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

export default function PasswordInput({ id, label, error, className = "", ...props }) {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-[var(--color-ink-soft)]">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className={`w-full rounded-[var(--radius-sm)] border bg-[var(--color-surface)] py-2.5 ps-3.5 pe-11
            text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]
            transition-colors duration-200 ease-[var(--ease-standard)]
            ${error ? "border-[var(--color-error)]" : "border-[var(--color-border-strong)]"}
            focus:border-[var(--color-primary)] focus:outline-none`}
          aria-invalid={Boolean(error)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={t(visible ? "auth.hidePassword" : "auth.showPassword")}
          className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          {visible ? <EyeOff className="h-4 w-4" strokeWidth={1.75} /> : <Eye className="h-4 w-4" strokeWidth={1.75} />}
        </button>
      </div>
      {error && <span className="text-xs text-[var(--color-error)]">{error}</span>}
    </div>
  );
}