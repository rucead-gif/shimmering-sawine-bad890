import "./firebase.js";
import { onAuth, signInEmail, signUpEmail, signOut, getMyProfile } from "./auth.js";
import { qs, toast, toCents, moneyZMWFromCents } from "./utils.js";
import { getCart, removeFromCart, cartTotals } from "./cart.js";
import { wireProductGrid, productModalHtml, wireProductModalActions } from "./products.js";
import { makeOffer } from "./offers_messages.js";
import { createOrder, DELIVERY_OPTIONS, getDeliveryFeeCents } from "./checkout_commission.js";

const modal = qs("#modal");
const modalBody = qs("#modalBody");
const modalTitle = qs("#modalTitle");

function openModal(title, html) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modal.classList.remove("hidden");
}

function closeModal() {
  modal.classList.add("hidden");
}

function updateCartBadge() {
  const count = getCart().reduce((sum, item) => sum + item.qty, 0);
  qs("#cartCount").textContent = String(count);
}

function authHtml(mode = "signin") {
  const isUp = mode === "signup";
  return `
    <form id="authForm" class="space-y-3">
      <div class="text-sm text-slate-600">${isUp ? "Create an account" : "Sign in to continue"}</div>
      ${isUp ? `<input id="authName" class="w-full border rounded px-3 py-2" placeholder="Display name" required>` : ""}
      ${isUp ? `<input id="authPhone" class="w-full border rounded px-3 py-2" placeholder="Phone (optional)">` : ""}
      <input id="authEmail" type="email" class="w-full border rounded px-3 py-2" placeholder="Email" required>
      <input id="authPass" type="password" class="w-full border rounded px-3 py-2" placeholder="Password" required>
      ${isUp ? `<select id="authRole" class="w-full border rounded px-3 py-2"><option value="buyer">Buyer</option><option value="seller">Seller</option></select>` : ""}
      <button class="w-full px-3 py-2 rounded bg-green-700 text-white hover:bg-green-800">${isUp ? "Create Account" : "Sign In"}</button>
      <button id="toggleAuthMode" type="button" class="w-full px-3 py-2 rounded border">${isUp ? "Have an account? Sign in" : "New here? Create account"}</button>
    </form>
  `;
}

function wireAuthDialog(mode = "signin") {
  openModal(mode === "signup" ? "Create account" : "Sign in", authHtml(mode));

  const form = qs("#authForm");
  const toggle = qs("#toggleAuthMode");

  toggle.onclick = () => wireAuthDialog(mode === "signin" ? "signup" : "signin");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const email = qs("#authEmail").value.trim();
    const password = qs("#authPass").value;

    try {
      if (mode === "signin") {
        await signInEmail({ email, password });
      } else {
        await signUpEmail({
          email,
          password,
          displayName: qs("#authName").value.trim() || "User",
          phone: qs("#authPhone").value.trim(),
          role: qs("#authRole").value
        });
      }
      closeModal();
    } catch (err) {
      toast(err.message || "Authentication failed", "err");
    }
  };
}

function cartModalHtml() {
  const cart = getCart();
  const { subtotalCents } = cartTotals(cart);

  const items = cart.length
    ? cart.map((item) => `
      <div class="border rounded p-3 flex items-center justify-between gap-3">
        <div>
          <div class="font-semibold">${item.title}</div>
          <div class="text-sm text-slate-600">${moneyZMWFromCents(item.priceCents)} x ${item.qty}</div>
        </div>
        <button data-remove="${item.productId}" class="px-3 py-1.5 rounded border">Remove</button>
      </div>
    `).join("")
    : `<div class="text-slate-600">Your cart is empty.</div>`;

  const options = Object.values(DELIVERY_OPTIONS)
    .map((opt) => `<option value="${opt.key}">${opt.label} (${moneyZMWFromCents(opt.feeCents)})</option>`)
    .join("");

  return `
    <div class="space-y-3">
      ${items}
      <div class="border-t pt-3 space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-sm text-slate-600">Subtotal</span>
          <span id="cartSubtotal" class="font-semibold">${moneyZMWFromCents(subtotalCents)}</span>
        </div>
        <label class="block">
          <span class="text-sm font-medium">Delivery service (optional)</span>
          <select id="checkoutDelivery" class="mt-1 w-full border rounded px-3 py-2">${options}</select>
        </label>
        <div class="flex items-center justify-between text-sm">
          <span class="text-slate-600">Delivery fee</span>
          <span id="cartDeliveryFee">${moneyZMWFromCents(0)}</span>
        </div>
        <label class="block">
          <span class="text-sm font-medium">Mobile Money network</span>
          <select id="checkoutMomo" class="mt-1 w-full border rounded px-3 py-2">
            <option value="">Select network</option>
            <option value="MTN">MTN</option>
            <option value="Airtel">Airtel</option>
            <option value="Zamtel">Zamtel</option>
          </select>
        </label>
        <label class="block">
          <span class="text-sm font-medium">Payment reference</span>
          <input id="checkoutRef" class="mt-1 w-full border rounded px-3 py-2" placeholder="Transaction ref">
        </label>
        <div class="flex items-center justify-between">
          <span class="font-semibold">Total</span>
          <span id="cartTotal" class="text-xl font-extrabold">${moneyZMWFromCents(subtotalCents)}</span>
        </div>
      </div>
      <button id="checkoutBtn" class="w-full px-3 py-2 rounded bg-gray-900 text-white hover:bg-black" ${cart.length ? "" : "disabled"}>Checkout</button>
    </div>
  `;
}

function wireCartDialog() {
  openModal("Cart & Checkout", cartModalHtml());

  const refreshTotals = () => {
    const cart = getCart();
    const { subtotalCents } = cartTotals(cart);
    const deliveryOption = qs("#checkoutDelivery")?.value || "platinum";
    const deliveryFeeCents = getDeliveryFeeCents(deliveryOption);
    const total = subtotalCents + deliveryFeeCents;

    qs("#cartSubtotal").textContent = moneyZMWFromCents(subtotalCents);
    qs("#cartDeliveryFee").textContent = moneyZMWFromCents(deliveryFeeCents);
    qs("#cartTotal").textContent = moneyZMWFromCents(total);
  };

  qs("#checkoutDelivery")?.addEventListener("change", refreshTotals);
  refreshTotals();

  modalBody.querySelectorAll("[data-remove]").forEach((btn) => {
    btn.onclick = () => {
      removeFromCart(btn.getAttribute("data-remove"));
      wireCartDialog();
      updateCartBadge();
    };
  });

  const checkoutBtn = qs("#checkoutBtn");
  if (!checkoutBtn) return;

  checkoutBtn.onclick = async () => {
    if (!window.ZOM.auth.currentUser) {
      toast("Sign in to checkout", "warn");
      wireAuthDialog("signin");
      return;
    }

    const deliveryOption = qs("#checkoutDelivery").value;
    const momoNetwork = qs("#checkoutMomo").value;
    const paymentRef = qs("#checkoutRef").value.trim();

    if (!momoNetwork || !paymentRef) {
      toast("Select MoMo network and enter payment reference", "warn");
      return;
    }

    try {
      await createOrder({
        paymentMethod: "momo",
        momoNetwork,
        paymentRef,
        deliveryOption
      });
      closeModal();
      updateCartBadge();
    } catch (err) {
      toast(err.message || "Checkout failed", "err");
    }
  };
}

function wireMarketplace() {
  wireProductGrid({
    gridEl: qs("#grid"),
    onView: (product) => {
      openModal(product.title, productModalHtml(product));
      wireProductModalActions(product, {
        onMakeOffer: async (p) => {
          if (!window.ZOM.auth.currentUser) {
            toast("Sign in to make an offer", "warn");
            wireAuthDialog("signin");
            return;
          }

          const input = window.prompt(`Offer amount for ${p.title} (ZMW)`);
          if (!input) return;
          const priceCents = toCents(input);
          if (!priceCents) {
            toast("Enter a valid offer amount", "warn");
            return;
          }

          try {
            await makeOffer({ productId: p.id, sellerId: p.sellerId, priceCents });
          } catch (err) {
            toast(err.message || "Offer failed", "err");
          }
        }
      });
    }
  });
}

qs("#modalClose").onclick = closeModal;
modal.onclick = (e) => {
  if (e.target === modal) closeModal();
};

qs("#btnAuth").onclick = () => wireAuthDialog("signin");
qs("#btnSignOut").onclick = signOut;
qs("#btnCart").onclick = wireCartDialog;

window.addEventListener("zom:cart-updated", updateCartBadge);

onAuth(async (user) => {
  if (user) {
    qs("#btnAuth").classList.add("hidden");
    qs("#btnSignOut").classList.remove("hidden");

    const profile = await getMyProfile();
    const display = profile?.displayName || user.email || "User";
    qs("#whoami").textContent = display;
  } else {
    qs("#btnAuth").classList.remove("hidden");
    qs("#btnSignOut").classList.add("hidden");
    qs("#whoami").textContent = "Guest";
  }
});

const params = new URLSearchParams(window.location.search);
if (params.get("login") === "1" || params.get("auth") === "required") {
  setTimeout(() => wireAuthDialog("signin"), 150);
}

updateCartBadge();
wireMarketplace();
