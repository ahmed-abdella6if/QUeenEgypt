# Queen Egypt — Storefront (Stage 4)

Premium bilingual (EN/AR) ecommerce site for the Queen Egypt cookware
brand. **Stage 1** built the design system. **Stage 2** built the
homepage/navbar/footer. **Stage 3** connected the storefront to real
Supabase data. **Stage 4** adds the Product Details page and a real
client-side shopping cart. No checkout, payments, auth, or admin yet.

## Stack

- React 19 + Vite
- Tailwind CSS v4 (`@tailwindcss/vite`)
- React Router (bilingual `/en` and `/ar` route prefixes)
- Supabase JS client — actively queried
- lucide-react + react-icons (UI and social icons)

## Getting started

```bash
npm install
cp .env.example .env   # fill in your Supabase project's URL + anon key
npm run dev
```

Without real Supabase credentials, every product/category section shows
a clear "Store not connected yet" message (in the active language) instead
of a blank screen or a crash — see "Running without Supabase" below.

## Database (Supabase)

The schema (`supabase/schema.sql`) is unchanged from Stage 1 — no
migration was needed for Stage 3.

1. Create a Supabase project.
2. Open the SQL Editor and run `supabase/schema.sql` once.
3. Copy your Project URL and anon key into `.env`.
4. Add at least one active category and a few active products with
   images (via the Supabase Table Editor) to see the storefront populate.

## Data layer

```
src/services/
  categoryService.js   getActiveCategories(), getCategoryBySlug(slug)
  productService.js    getProducts({categorySlug, search, sortBy,
                        minPrice, maxPrice, page}), searchProducts(),
                        getFeaturedProducts(), getNewProducts()
```

Every function returns `{ data, error }`. `error.code` is either
`"not_configured"` (env vars missing) or `"fetch_failed"` (the query
reached Supabase but failed) — UI components never see Supabase's raw
error shape, just a code they map to a translated message.

```
src/hooks/
  useCategories.js      useCategories(), useCategory(slug)
  useProductQuery.js    drives the shop/category grid: filters, sorting,
                        page-accumulating "Load more" pagination
  useHomeProducts.js    fetches New Arrivals + Best Sellers in parallel
```

UI components never call Supabase directly — they consume these hooks,
which consume the services above.

## Routes

| Path | Page |
| --- | --- |
| `/` | Redirects to `/en` or `/ar` |
| `/:lang` | Homepage — real `is_new`/`is_featured` products |
| `/:lang/shop` | Real product grid: category tabs, sort, price filter, pagination |
| `/:lang/product/:categorySlug` | Category landing, fetched by slug (never an id) |
| `/:lang/product/:categorySlug/:productSlug` | Product Details — gallery, price, stock, quantity, add to cart, related products |
| `/:lang/cart` | Full cart page |
| `/:lang/contact-us` | Contact page (placeholder details, unchanged from Stage 2) |

Shop filters (`category`, `sort`, `min`, `max`) live in the URL query
string, so filtered views are shareable/bookmarkable. Product Details
redirects to the canonical `/:categorySlug/:productSlug` URL if the
category segment in a link doesn't match the product's real category.

## Search

The navbar search overlay runs a real, debounced (300ms) Supabase query
against `name_en` and `name_ar` (case-insensitive, both fields searched
regardless of active language). Results link directly to Product Details.

## Cart

`src/context/CartContext.jsx` is the single source of cart truth —
Navbar, ProductCard (everywhere it's rendered), Product Details, the
cart drawer, and the cart page all read/write through `useCart()`.
Nothing duplicates cart logic locally.

```js
const {
  items, addToCart, removeFromCart, updateQuantity, clearCart,
  getCartItem, cartItemsCount, cartSubtotal,
  isCartOpen, openCart, closeCart,
} = useCart();
```

- **Persistence**: `localStorage` under the key `queen-egypt-cart`.
  Invalid/corrupted data (bad JSON, wrong shape, non-array) is validated
  item-by-item on read and silently discarded — never crashes the app.
- **Cart items store only what the UI needs** (id, slug, name_en, name_ar,
  price, salePrice, image, stock, categorySlug, quantity) — never the full
  Supabase product record.
- **Quantity is always clamped** to `[1, stock]`, both in the UI
  (`QuantitySelector`) and defensively inside `addToCart`/`updateQuantity`.
  Adding a product already in the cart increases its quantity (capped at
  stock) instead of creating a duplicate line.
- **Money math** happens in integer minor units (`src/utils/money.js`) so
  summing many cart lines never drifts from floating-point rounding.
- **Confirmation**: adding to cart opens the cart drawer (`openCart()`) —
  the brief's suggested "cart drawer opening" pattern, applied consistently
  from ProductCard, Product Details, and Related Products.
- **Client-side only**, as scoped: no `cart`/`orders`/`customers` tables,
  no Supabase writes. `supabase/schema.sql` is unchanged from Stage 1.

## Mock data

Still fully removed (Stage 3). No mock data was reintroduced in Stage 4.

## Running without Supabase

If `.env` is missing or incomplete, `src/lib/supabaseClient.js` still
constructs a valid (placeholder) client so the app doesn't crash at
import time, but `isSupabaseConfigured` is `false` and every service
function short-circuits before making a network request. Every
data-driven section (homepage products/categories, shop, category
pages, product details, search) shows a translated "Store not connected
yet" message via the shared `DataState` component instead of hanging or
breaking. The cart works fully offline regardless, since it's client-side.

## Scripts

- `npm run dev` — start the dev server
- `npm run build` — production build (outputs to `dist/`)
- `npm run preview` — preview the production build locally
- `npm run lint` — run oxlint

## Project structure

```
src/
  components/
    ui/          Container, Button, Input, Badge, SectionHeader,
                 LoadingState, EmptyState, DataState, Modal (modal/drawer/top,
                 drawer now scrolls properly), Reveal, Breadcrumbs
    layout/      Navbar (real cart count), Footer, SearchOverlay (links to
                 Product Details), SocialLinks
    home/        Hero, FeaturedCategories, FeaturedProducts (cart-wired),
                 BrandEditorial, WhyChooseUs, SocialSection, NewsletterCTA
    product/     ProductCard (links to Product Details, cart-wired),
                 WishlistButton (extracted, still visual-only),
                 QuantitySelector, ImageGallery
    cart/        CartLineItem (shared by drawer + cart page), CartDrawerContent
  config/
    navigation.js, siteConfig.js
  context/
    LanguageContext.jsx   URL-driven (/en, /ar) language + RTL state
    CartContext.jsx       global cart state + localStorage persistence
  data/
    categoryCopy.js
  hooks/
    useCategories.js, useProductQuery.js, useHomeProducts.js, useProduct.js,
    useRelatedProducts.js, useAddToCartHandler.js, useScrolled.js, useInViewOnce.js
  i18n/
    en.json, ar.json
  layout/
    RootLayout.jsx, LangRedirect.jsx
  lib/
    supabaseClient.js
  services/
    categoryService.js, productService.js (+ getProductBySlug, getRelatedProducts)
  utils/
    money.js (safe currency math/formatting), productLinks.js (getProductPath)
  pages/
    HomePage.jsx, ShopPage.jsx, CategoryPage.jsx, ProductDetailsPage.jsx,
    CartPage.jsx, ContactPage.jsx
  App.jsx, main.jsx
supabase/
  schema.sql               unchanged since Stage 1 — no migration needed
```

Since this was written: authentication, customer accounts, checkout
(cash on delivery), orders, and an admin portal have all been added in
later stages — this file describes Stage 4 only and is otherwise out of
date.
