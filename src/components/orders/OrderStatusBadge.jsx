import Badge from "../ui/Badge";
import { useLanguage } from "../../context/LanguageContext";

const STATUS_TONE = {
  pending: "neutral",
  confirmed: "primary",
  processing: "primary",
  shipped: "accent",
  delivered: "primary",
  cancelled: "danger",
};

const PAYMENT_TONE = {
  pending: "neutral",
  paid: "primary",
  failed: "danger",
  refunded: "neutral",
};

export function OrderStatusBadge({ status }) {
  const { t } = useLanguage();
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{t(`orderStatus.${status}`)}</Badge>;
}

export function PaymentStatusBadge({ status }) {
  const { t } = useLanguage();
  return <Badge tone={PAYMENT_TONE[status] ?? "neutral"}>{t(`paymentStatus.${status}`)}</Badge>;
}
