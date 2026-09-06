import LoadingState from "./LoadingState";
import EmptyState from "./EmptyState";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Renders LoadingState / a translated error EmptyState / a custom empty
 * EmptyState / children, in that priority order. `error.code` (see
 * src/services/*) maps to `errors.notConfiguredTitle`/`errors.fetchFailedTitle`
 * (and matching *Body keys) in the i18n files.
 */
export default function DataState({ loading, error, isEmpty, loadingCount = 4, emptyTitle, emptyBody, children }) {
  const { t } = useLanguage();

  if (loading) return <LoadingState count={loadingCount} />;

  if (error) {
    const key = error.code === "not_configured" ? "notConfigured" : "fetchFailed";
    return <EmptyState title={t(`errors.${key}Title`)} body={t(`errors.${key}Body`)} />;
  }

  if (isEmpty) return <EmptyState title={emptyTitle} body={emptyBody} />;

  return children;
}
