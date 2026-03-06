/* global ZOM */
import { safeId, toast, moneyZMWFromCents } from "./utils.js";
import { getMyProfile } from "./auth.js";

export async function makeOffer({ productId, sellerId, priceCents }) {
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error("Sign in first");
  const my = await getMyProfile();
  if (!my) throw new Error("Profile missing");

  const offerRef = await ZOM.db.collection("offers").add({
    buyerId: u.uid,
    buyerName: my.displayName || "Buyer",
    sellerId,
    productId,
    priceCents: Number(priceCents || 0),
    status: "pending",
    createdAt: ZOM.serverTimestamp(),
    updatedAt: ZOM.serverTimestamp(),
    lastActionBy: u.uid
  });

  const chatId = safeId(productId, u.uid, sellerId);
  const chatRef = ZOM.db.collection("chats").doc(chatId);
  await chatRef.set({
    chatId,
    productId,
    offerId: offerRef.id,
    participants: [u.uid, sellerId],
    unread: { [sellerId]: 1, [u.uid]: 0 },
    lastMessage: `Offer made: ${moneyZMWFromCents(priceCents)}`,
    lastAt: ZOM.serverTimestamp(),
    createdAt: ZOM.serverTimestamp()
  }, { merge: true });

  await chatRef.collection("messages").add({
    senderId: u.uid,
    text: `Hi! Offer is ${moneyZMWFromCents(priceCents)}.`,
    type: "offer",
    createdAt: ZOM.serverTimestamp()
  });

  toast("Offer sent to seller.", "ok");
  return { offerId: offerRef.id, chatId };
}

export async function sellerOfferAction({ offerId, action, counterPriceCents = null }) {
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error("Sign in");

  const offerRef = ZOM.db.collection("offers").doc(offerId);
  await ZOM.db.runTransaction(async (tx) => {
    const snap = await tx.get(offerRef);
    if (!snap.exists) throw new Error("Offer not found");

    const o = snap.data();
    if (o.sellerId !== u.uid) throw new Error("Not seller");

    let status = o.status;
    let priceCents = o.priceCents;
    if (action === "accept") status = "accepted";
    if (action === "reject") status = "rejected";
    if (action === "counter") {
      status = "countered";
      priceCents = Number(counterPriceCents || o.priceCents);
    }

    tx.update(offerRef, {
      status,
      priceCents,
      updatedAt: ZOM.serverTimestamp(),
      lastActionBy: u.uid
    });
  });

  toast("Offer updated.", "ok");
}
