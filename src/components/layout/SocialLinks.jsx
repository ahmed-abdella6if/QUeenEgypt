import { FaFacebookF, FaInstagram, FaTelegram, FaTiktok, FaWhatsapp } from "react-icons/fa6";
import { useLanguage } from "../../context/LanguageContext";
import { SOCIAL_LINKS } from "../../config/siteConfig";

const PLATFORMS = [
  { key: "facebook", Icon: FaFacebookF, href: SOCIAL_LINKS.facebook },
  { key: "instagram", Icon: FaInstagram, href: SOCIAL_LINKS.instagram },
  { key: "whatsapp", Icon: FaWhatsapp, href: SOCIAL_LINKS.whatsapp },
  { key: "telegram", Icon: FaTelegram, href: SOCIAL_LINKS.telegram },
  { key: "tiktok", Icon: FaTiktok, href: SOCIAL_LINKS.tiktok },
];

export default function SocialLinks({ className = "" }) {
  const { t } = useLanguage();

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {PLATFORMS.map(({ key, Icon, href }) => (
        <a
          key={key}
          href={href || "#"}
          // Real URLs aren't available yet — see src/config/siteConfig.js.
          target={href && href !== "#" ? "_blank" : undefined}
          rel={href && href !== "#" ? "noreferrer" : undefined}
          aria-label={t(`social.platforms.${key}`)}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-border-strong)]
            text-[var(--color-ink-soft)] transition-colors duration-200 ease-[var(--ease-standard)]
            hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
        >
          <Icon className="h-4 w-4" />
        </a>
      ))}
    </div>
  );
}
