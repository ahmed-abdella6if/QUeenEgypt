import { useState } from "react";
import Input from "../ui/Input";
import Button from "../ui/Button";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Customer/shipping form. Client-side validation here is purely UX — the
 * same fields are re-validated (and are what's actually trusted) inside
 * create_order() server-side, per the migration. No email field — the
 * store doesn't send order emails, so there's nothing to collect one for;
 * a guest order is tracked afterward by order number + phone instead (see
 * TrackOrderPage / track_guest_order()).
 */
export default function CheckoutForm({ submitting, disabled, onSubmit }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({ name: "", phone: "", address: "", city: "", notes: "" });
  const [touched, setTouched] = useState(false);

  const errors = {
    name: touched && !form.name.trim() ? t("checkout.errors.invalidCustomerName") : null,
    phone: touched && !form.phone.trim() ? t("checkout.errors.invalidCustomerPhone") : null,
    address: touched && !form.address.trim() ? t("checkout.errors.invalidCustomerAddress") : null,
    city: touched && !form.city.trim() ? t("checkout.errors.invalidCustomerCity") : null,
  };

  const handleChange = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const handleSubmit = (event) => {
    event.preventDefault();
    setTouched(true);
    if (!form.name.trim() || !form.phone.trim() || !form.address.trim() || !form.city.trim()) return;
    onSubmit(form);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
        <h2 className="text-lg text-[var(--color-ink)]">{t("checkout.shippingTitle")}</h2>

        <div className="mt-4 flex flex-col gap-4">
          <Input
            id="checkout-name"
            label={t("checkout.fullName")}
            value={form.name}
            onChange={handleChange("name")}
            error={errors.name}
            autoComplete="name"
            required
          />
          <Input
            id="checkout-phone"
            type="tel"
            label={t("checkout.phone")}
            value={form.phone}
            onChange={handleChange("phone")}
            error={errors.phone}
            autoComplete="tel"
            required
          />
          <Input
            id="checkout-address"
            label={t("checkout.address")}
            value={form.address}
            onChange={handleChange("address")}
            error={errors.address}
            autoComplete="street-address"
            required
          />
          <Input
            id="checkout-city"
            label={t("checkout.city")}
            value={form.city}
            onChange={handleChange("city")}
            error={errors.city}
            autoComplete="address-level2"
            required
          />
          <label className="flex flex-col gap-1.5" htmlFor="checkout-notes">
            <span className="text-sm font-medium text-[var(--color-ink-soft)]">{t("checkout.notes")}</span>
            <textarea
              id="checkout-notes"
              value={form.notes}
              onChange={handleChange("notes")}
              placeholder={t("checkout.notesPlaceholder")}
              rows={3}
              className="w-full resize-none rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2.5
                text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]
                transition-colors duration-200 ease-[var(--ease-standard)]
                focus:border-[var(--color-primary)] focus:outline-none"
            />
          </label>
        </div>
      </div>

      <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
        <h2 className="text-lg text-[var(--color-ink)]">{t("checkout.paymentMethod")}</h2>
        <p className="mt-3 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] px-4 py-3 text-sm text-[var(--color-ink)]">
          {t("checkout.paymentMethodCod")}
        </p>
      </div>

      <Button type="submit" size="lg" disabled={disabled || submitting} className="justify-center">
        {submitting ? t("checkout.placingOrder") : t("checkout.placeOrder")}
      </Button>
    </form>
  );
}
