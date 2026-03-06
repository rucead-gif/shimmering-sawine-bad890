import { toast } from "./utils.js";

const KEY = "zom_cart_v1";

function emitCartChanged() {
  window.dispatchEvent(new CustomEvent("zom:cart-updated", { detail: getCart() }));
}

export function getCart() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function setCart(items) {
  localStorage.setItem(KEY, JSON.stringify(items));
  emitCartChanged();
}

export function addToCart(product, qty = 1) {
  const cart = getCart();
  const idx = cart.findIndex((x) => x.productId === product.id);
  if (idx >= 0) {
    cart[idx].qty += qty;
  } else {
    cart.push({
      productId: product.id,
      title: product.title,
      priceCents: product.priceCents,
      sellerId: product.sellerId,
      imageUrl: product.imageUrl || null,
      qty
    });
  }
  setCart(cart);
  toast("Added to cart", "ok");
  return cart;
}

export function removeFromCart(productId) {
  const cart = getCart().filter((x) => x.productId !== productId);
  setCart(cart);
  toast("Removed item", "info");
  return cart;
}

export function clearCart() {
  setCart([]);
}

export function cartTotals(cart = getCart()) {
  const subtotalCents = cart.reduce((s, x) => s + x.priceCents * x.qty, 0);
  return { subtotalCents };
}
