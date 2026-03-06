/* global ZOM */
import { getCart, cartTotals, clearCart } from "./cart.js";
import { getPlatformConfig, yyyyMmDd, yyyyMm, toast } from "./utils.js";

export const DELIVERY_OPTIONS = {
  platinum: { key: "platinum", label: "Platinum", feeCents: 0 },
  zambiaExpress: { key: "zambiaExpress", label: "Zambia Express", feeCents: 3500 },
  localTrucking: { key: "localTrucking", label: "Local Trucking", feeCents: 6500 }
};

export function getDeliveryFeeCents(deliveryOption) {
  if (!deliveryOption) return 0;
  const opt = DELIVERY_OPTIONS[deliveryOption];
  return Number(opt?.feeCents || 0);
}

export async function createOrder({ paymentMethod, momoNetwork, paymentRef, deliveryOption }) {
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error("Sign in");

  const cart = getCart();
  if (!cart.length) throw new Error("Cart is empty");

  const sellerId = cart[0].sellerId;
  const singleSeller = cart.every((x) => x.sellerId === sellerId);
  if (!singleSeller) {
    throw new Error("Checkout supports one seller per order. Remove mixed-seller items and retry.");
  }

  const { subtotalCents } = cartTotals(cart);
  const deliveryFeeCents = getDeliveryFeeCents(deliveryOption);
  const totalCents = subtotalCents + deliveryFeeCents;

  const orderRef = await ZOM.db.collection("orders").add({
    buyerId: u.uid,
    sellerId,
    items: cart,
    subtotalCents,
    deliveryOption: deliveryOption || "platinum",
    deliveryFeeCents,
    totalCents,
    paymentMethod,
    momoNetwork: momoNetwork || null,
    paymentRef: paymentRef || null,
    status: "payment_pending",
    commissionApplied: false,
    commissionBps: null,
    commissionCents: null,
    sellerPayoutCents: null,
    createdAt: ZOM.serverTimestamp(),
    updatedAt: ZOM.serverTimestamp()
  });

  clearCart();
  toast("Order created.", "ok");
  return orderRef.id;
}

export async function applyCommissionIfNeeded({ orderId }) {
  const platform = await getPlatformConfig();
  const commissionBps = Number(platform.commissionBps);

  const orderRef = ZOM.db.collection("orders").doc(orderId);
  const revenueRef = ZOM.db.collection("analytics").doc("revenue");

  await ZOM.db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) throw new Error("Order not found");
    const o = snap.data();

    if (o.status !== "completed") throw new Error("Order not completed");
    if (o.commissionApplied) return;

    const totalCents = Number(o.totalCents || 0);
    const commissionCents = Math.round((totalCents * commissionBps) / 10000);
    const sellerPayoutCents = totalCents - commissionCents;

    tx.set(orderRef, {
      commissionApplied: true,
      commissionBps,
      commissionCents,
      sellerPayoutCents,
      completedAt: ZOM.serverTimestamp(),
      updatedAt: ZOM.serverTimestamp()
    }, { merge: true });

    const dayKey = yyyyMmDd(new Date());
    const monthKey = yyyyMm(new Date());

    const revSnap = await tx.get(revenueRef);
    const base = revSnap.exists ? revSnap.data() || {} : {};
    const daily = base.daily || {};
    const monthly = base.monthly || {};

    daily[dayKey] = Number(daily[dayKey] || 0) + commissionCents;
    monthly[monthKey] = Number(monthly[monthKey] || 0) + commissionCents;

    tx.set(revenueRef, {
      totalEarningsCents: Number(base.totalEarningsCents || 0) + commissionCents,
      daily,
      monthly,
      updatedAt: ZOM.serverTimestamp()
    }, { merge: true });

    const txDoc = ZOM.db.collection("analytics").doc("transactions").collection("items").doc();
    tx.set(txDoc, {
      orderId,
      sellerId: o.sellerId,
      buyerId: o.buyerId,
      totalCents,
      commissionBps,
      commissionCents,
      sellerPayoutCents,
      createdAt: ZOM.serverTimestamp()
    });
  });
}
