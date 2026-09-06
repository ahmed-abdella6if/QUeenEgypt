import { Component } from "react";

// Deliberately NOT using useLanguage()/t() here — this boundary can catch an
// error thrown anywhere below it, including inside the app's own context
// providers, so it can't safely assume the i18n/context tree is intact.
// `document.documentElement.lang`/`dir` are set directly by LanguageProvider
// on the root element, so they're readable independent of React state.
const COPY = {
  en: {
    title: "Something went wrong",
    body: "An unexpected error occurred. Please reload the page — your cart and account are unaffected.",
    reload: "Reload page",
  },
  ar: {
    title: "حدث خطأ ما",
    body: "حدث خطأ غير متوقع. يرجى إعادة تحميل الصفحة — سلة التسوق وحسابك لم يتأثرا.",
    reload: "إعادة تحميل الصفحة",
  },
};

/**
 * Last-resort, production-safe fallback for the whole app. Never renders
 * `error.message`/stack to the customer — only `console.error`, for
 * developers reading logs. Wraps <App/> in main.jsx.
 */
export default class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("[ErrorBoundary] Unhandled error:", error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    const lang = document.documentElement.lang === "ar" ? "ar" : "en";
    const dir = document.documentElement.dir === "rtl" ? "rtl" : "ltr";
    const copy = COPY[lang];

    return (
      <div
        dir={dir}
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--color-bg)] px-6 text-center"
      >
        <h1 className="text-2xl text-[var(--color-ink)]">{copy.title}</h1>
        <p className="max-w-sm text-[var(--color-ink-muted)]">{copy.body}</p>
        <button
          type="button"
          onClick={this.handleReload}
          className="rounded-[var(--radius-sm)] bg-[var(--color-ink)] px-5 py-2.5 text-sm font-medium
            text-[var(--color-bg)] transition-colors duration-200 ease-[var(--ease-standard)] hover:bg-[var(--color-ink-soft)]"
        >
          {copy.reload}
        </button>
      </div>
    );
  }
}
