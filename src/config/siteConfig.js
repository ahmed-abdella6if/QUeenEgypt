// =============================================================
// Site configuration — real values pulled from the client's old site
// (queenegyptelbanna.com) on 2026-09-06, plus the address/map the client
// provided directly on 2026-09-06.
// =============================================================

export const CONTACT = {
  // The old site displays this as "+0201005482209" (a stray extra 0
  // before the country code) and uses it unmodified as its wa.me link,
  // which is not a valid wa.me number. Corrected here to the standard
  // E.164 form for Egypt (+20, no leading 0 on the subscriber number).
  phone: "+20 100 548 2209",
  whatsapp: "+20 100 548 2209",
  email: "quenegypt333@gmail.com",
  // Given by the client in Arabic — kept as-is (not transliterated) for
  // both languages, same as any real Egyptian street address/landmarks.
  address: "سموحة - شارع ڤيكتور عمانويل، أبراج شهرازاد (تقاطع إشارة مصطفى كامل وكفر عبده)",
};

// Google Maps link for the physical address above — a share link, not an
// embeddable URL (no Maps Embed API key configured), so it's used as a
// plain "open in Google Maps" link rather than an in-page embed.
export const MAPS_URL = "https://maps.app.goo.gl/EW6VHAKRjt3b31QY6?g_st=ic";

export const SOCIAL_LINKS = {
  facebook: "https://www.facebook.com/share/1BrxrUEeBG/?mibextid=wwXIfr",
  instagram: "https://www.instagram.com/quee.negypt1?igsh=OGludW5ybHNhOXo3&utm_source=qr",
  whatsapp: "https://wa.me/201005482209",
  telegram: "https://t.me/queenegyptelbanna",
  tiktok: "https://www.tiktok.com/@queenegypt64?_r=1&_t=ZS-92rG9Dg6zP2",
};
