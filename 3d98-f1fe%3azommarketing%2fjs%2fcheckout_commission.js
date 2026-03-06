/* global ZOM */
import { getCart, cartTotals, clearCart } from './cart.js';
import { getPlatformConfig, yyyyMmDd, yyyyMm, toast } from './utils.js';

export async function createOrder({paymentMethod, momoNetwork, paymentRef, deliveryFeeCents=0}){
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error('Sign in');

  const cart = getCart();
  if (!cart.length) throw new Error('Cart is empty');

  // Marketplace simplification: one order per seller at checkout
  const sellerId = cart[0].sellerId;
  const sameSeller = cart.every(x=>x.sellerId === sellerId);
  if (!sameSeller) throw new Error('Checkout supports one seller at a time (please split your cart).');

  const { subtotalCents } = cartTotals(cart);
  const totalCents = subtotalCents + Number(deliveryFeeCents||0);

  const orderRef = await ZOM.db.collection('orders').add({
    buyerId: u.uid,
    sellerId,
    items: cart,
    subtotalCents,
    deliveryFeeCents: Number(deliveryFeeCents||0),
    totalCents,
    paymentMethod, // 'momo'
    momoNetwork: momoNetwork || null, // MTN | Airtel | Zamtel
    paymentRef: paymentRef || null,
    status: 'payment_pending', // payment_pending | processing | shipped | completed | cancelled

    // Commission fields set when completed
    commissionApplied: false,
    commissionBps: null,
    commissionCents: null,
    sellerPayoutCents: null,

    createdAt: ZOM.serverTimestamp(),
    updatedAt: ZOM.serverTimestamp()
  });

  clearCart();
  toast('Order created. Seller will confirm payment and complete the order.', 'ok');
  return orderRef.id;
}

export async function applyCommissionIfNeeded({orderId}){
  const platform = await getPlatformConfig();
  const commissionBps = Number(platform.commissionBps);

  const orderRef = ZOM.db.collection('orders').doc(orderId);
  const revenueRef = ZOM.db.collection('analytics').doc('revenue');
  const txRef = ZOM.db.collection('analytics').doc('transactions');

  await ZOM.db.runTransaction(async (tx)=>{
    const snap = await tx.get(orderRef);
    if (!snap.exists) throw new Error('Order not found');
    const o = snap.data();

    if (o.status !== 'completed') throw new Error('Order not completed');
    if (o.commissionApplied) return; // already applied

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
    }, { merge:true });

    const dayKey = yyyyMmDd(new Date());
    const monthKey = yyyyMm(new Date());

    const revSnap = await tx.get(revenueRef);
    const base = revSnap.exists ? (revSnap.data()||{}) : {};

    const daily = base.daily || {};
    const monthly = base.monthly || {};

    daily[dayKey] = Number(daily[dayKey] || 0) + commissionCents;
    monthly[monthKey] = Number(monthly[monthKey] || 0) + commissionCents;

    tx.set(revenueRef, {
      totalEarningsCents: Number(base.totalEarningsCents || 0) + commissionCents,
      daily,
      monthly,
      updatedAt: ZOM.serverTimestamp()
    }, { merge:true });

    const txDoc = ZOM.db.collection('analytics').doc('transactions').collection('items').doc();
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
