import { useCart } from "../context/CartContext";

/**
 * Returns a function that adds a product to the cart and opens the cart
 * drawer as the confirmation (per the brief's "cart drawer opening" option)
 * — used by every place that renders ProductCard or the Product Details
 * "Add to Cart" button, so this two-step pattern lives in one place.
 */
export function useAddToCartHandler() {
  const { addToCart, openCart } = useCart();

  return (product, quantity = 1) => {
    addToCart(product, quantity);
    openCart();
  };
}
