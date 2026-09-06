import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, CookingPot } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { getThumbnailUrl } from "../../utils/imageTransform";

export default function ImageGallery({ images, alt }) {
  const { t, isRtl } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef(null);

  // `images` can swap entirely (e.g. picking a different color on Product
  // Details) — without this, an activeIndex from the previous set could
  // point past the end of a shorter new one.
  useEffect(() => {
    setActiveIndex(0);
  }, [images]);

  const hasImages = images && images.length > 0;
  const activeImage = hasImages ? images[activeIndex] : null;

  // The browser's native `load` event does not fire for an <img> that's
  // already cached by the time its listener is attached — a very real,
  // common case (revisiting a product, or the color/general gallery
  // showing a photo the browser already fetched elsewhere on the same
  // page). Without this, the image would stay invisible (opacity-0)
  // forever, since nothing would ever flip `loaded` to true. Checking
  // `.complete` right after this element commits catches that case;
  // `onLoad` below still covers a genuinely fresh network fetch.
  useEffect(() => {
    setLoaded(Boolean(imgRef.current?.complete));
  }, [activeImage]);

  const goTo = (index) => {
    setActiveIndex(index);
  };
  const goPrev = () => goTo((activeIndex - 1 + images.length) % images.length);
  const goNext = () => goTo((activeIndex + 1) % images.length);

  // Chevron direction follows reading direction: in RTL, "previous" moves
  // visually right, so the icons swap along with the button roles.
  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div>
      <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]">
        {activeImage ? (
          <img
            key={activeImage}
            ref={imgRef}
            src={activeImage}
            alt={alt}
            onLoad={() => setLoaded(true)}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            className={`h-full w-full object-cover transition-opacity duration-300 ease-[var(--ease-standard)] ${
              loaded ? "opacity-100" : "opacity-0"
            }`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <CookingPot className="h-16 w-16 text-[var(--color-border-strong)]" strokeWidth={1} />
          </div>
        )}

        {hasImages && images.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label={t("productDetails.previousImage")}
              className="absolute start-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center
                rounded-full bg-[var(--color-surface)]/90 text-[var(--color-ink)] shadow-[var(--shadow-subtle)]
                hover:bg-[var(--color-surface)]"
            >
              <PrevIcon className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={t("productDetails.nextImage")}
              className="absolute end-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center
                rounded-full bg-[var(--color-surface)]/90 text-[var(--color-ink)] shadow-[var(--shadow-subtle)]
                hover:bg-[var(--color-surface)]"
            >
              <NextIcon className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </>
        )}
      </div>

      {hasImages && images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((src, index) => (
            <button
              key={src}
              type="button"
              onClick={() => goTo(index)}
              aria-label={t("productDetails.viewImage").replace("{number}", index + 1)}
              aria-current={index === activeIndex}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border transition-colors
                duration-200 ease-[var(--ease-standard)] ${
                  index === activeIndex ? "border-[var(--color-primary)]" : "border-[var(--color-border)] opacity-70 hover:opacity-100"
                }`}
            >
              <img
                src={getThumbnailUrl(src, 128)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
