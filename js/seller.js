/* global ZOM */
import { getMyProfile } from "./auth.js";
import { moneyZMWFromCents, toast, toCents } from "./utils.js";
import { applyCommissionIfNeeded } from "./checkout_commission.js";
import { sellerOfferAction } from "./offers_messages.js";

export async function guardSeller() {
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error("Sign in");
  const me = await getMyProfile();
  if (!me || me.role !== "seller") throw new Error("Seller account required");
  return me;
}

export function watchMyProducts({ listEl }) {
  const u = ZOM.auth.currentUser;
  return ZOM.db.collection("products").where("sellerId", "==", u.uid).orderBy("createdAt", "desc")
    .onSnapshot((snap) => {
      listEl.innerHTML = "";
      snap.forEach((doc) => {
        const p = { id: doc.id, ...(doc.data() || {}) };
        listEl.insertAdjacentHTML("beforeend", `
          <div class="border rounded p-3 flex items-center justify-between gap-3">
            <div>
              <div class="font-semibold">${p.title}</div>
              <div class="text-sm text-gray-600">${moneyZMWFromCents(p.priceCents)} • ${p.active ? "Active" : "Hidden"}</div>
            </div>
            <div class="flex gap-2">
              <button data-edit="${p.id}" class="px-3 py-1.5 rounded bg-gray-900 text-white">Edit</button>
              <button data-toggle="${p.id}" class="px-3 py-1.5 rounded bg-green-700 text-white">Toggle</button>
            </div>
          </div>
        `);
      });

      listEl.querySelectorAll("[data-toggle]").forEach((btn) => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-toggle");
          const ref = ZOM.db.collection("products").doc(id);
          const snap = await ref.get();
          const active = !!snap.data()?.active;
          await ref.set({ active: !active, updatedAt: ZOM.serverTimestamp() }, { merge: true });
          toast("Updated", "ok");
        };
      });

      listEl.querySelectorAll("[data-edit]").forEach((btn) => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-edit");
          const snap = await ZOM.db.collection("products").doc(id).get();
          if (!snap.exists) return;
          const p = snap.data();
          document.getElementById("p_id").value = id;
          document.getElementById("p_title").value = p.title || "";
          document.getElementById("p_price").value = (Number(p.priceCents || 0) / 100).toFixed(2);
          document.getElementById("p_image").value = p.imageUrl || "";
          document.getElementById("p_location").value = p.location || "";
          document.getElementById("p_phone").value = p.sellerPhone || "";
          document.getElementById("p_desc").value = p.description || "";
          window.scrollTo({ top: 0, behavior: "smooth" });
        };
      });
    });
}

export async function upsertProductFromForm() {
  const u = ZOM.auth.currentUser;
  const id = document.getElementById("p_id").value.trim();
  const title = document.getElementById("p_title").value.trim();
  const priceCents = toCents(document.getElementById("p_price").value);
  const imageUrl = document.getElementById("p_image").value.trim();
  const location = document.getElementById("p_location").value.trim();
  const sellerPhone = document.getElementById("p_phone").value.trim();
  const description = document.getElementById("p_desc").value.trim();

  if (!title || !priceCents) throw new Error("Title and price required");

  const data = {
    title,
    priceCents,
    imageUrl: imageUrl || null,
    location: location || "Zambia",
    sellerId: u.uid,
    sellerPhone: sellerPhone || null,
    description: description || "",
    active: true,
    updatedAt: ZOM.serverTimestamp()
  };

  if (id) {
    await ZOM.db.collection("products").doc(id).set(data, { merge: true });
    toast("Product updated.", "ok");
  } else {
    await ZOM.db.collection("products").add({ ...data, createdAt: ZOM.serverTimestamp() });
    toast("Product created.", "ok");
  }

  document.getElementById("productForm").reset();
  document.getElementById("p_id").value = "";
}

export function watchOrders({ listEl }) {
  const u = ZOM.auth.currentUser;
  return ZOM.db.collection("orders").where("sellerId", "==", u.uid).orderBy("createdAt", "desc")
    .onSnapshot((snap) => {
      listEl.innerHTML = "";
      snap.forEach((doc) => {
        const o = { id: doc.id, ...(doc.data() || {}) };
        const delivery = o.deliveryOption ? `${o.deliveryOption} (${moneyZMWFromCents(o.deliveryFeeCents)})` : "-";
        listEl.insertAdjacentHTML("beforeend", `
          <div class="border rounded p-3 space-y-2">
            <div class="flex items-start justify-between gap-3">
              <div>
                <div class="font-semibold">Order ${o.id.slice(0, 6)}…</div>
                <div class="text-sm text-gray-600">Total: ${moneyZMWFromCents(o.totalCents)} • Status: <span class="font-medium">${o.status}</span></div>
                <div class="text-xs text-gray-500">Delivery: ${delivery}</div>
                <div class="text-xs text-gray-500">MoMo: ${o.momoNetwork || "-"} • Ref: ${o.paymentRef || "-"}</div>
              </div>
              <div class="flex gap-2 flex-wrap justify-end">
                <button data-status="processing" data-id="${o.id}" class="px-3 py-1.5 rounded bg-gray-900 text-white">Processing</button>
                <button data-status="shipped" data-id="${o.id}" class="px-3 py-1.5 rounded bg-yellow-600 text-white">Shipped</button>
                <button data-status="completed" data-id="${o.id}" class="px-3 py-1.5 rounded bg-green-700 text-white">Complete</button>
              </div>
            </div>
            ${o.commissionApplied ? `<div class="text-sm bg-green-50 border border-green-200 rounded p-2">Commission: <b>${moneyZMWFromCents(o.commissionCents)}</b> • Seller payout: <b>${moneyZMWFromCents(o.sellerPayoutCents)}</b></div>` : ""}
          </div>
        `);
      });

      listEl.querySelectorAll("[data-status]").forEach((btn) => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-id");
          const status = btn.getAttribute("data-status");
          const ref = ZOM.db.collection("orders").doc(id);
          await ref.set({ status, updatedAt: ZOM.serverTimestamp() }, { merge: true });
          if (status === "completed") {
            await applyCommissionIfNeeded({ orderId: id });
          }
          toast("Order updated.", "ok");
        };
      });
    });
}

export function watchIncomingOffers({ listEl }) {
  const u = ZOM.auth.currentUser;
  return ZOM.db.collection("offers").where("sellerId", "==", u.uid).orderBy("updatedAt", "desc")
    .onSnapshot((snap) => {
      listEl.innerHTML = "";
      snap.forEach((doc) => {
        const o = { id: doc.id, ...(doc.data() || {}) };
        listEl.insertAdjacentHTML("beforeend", `
          <div class="border rounded p-3">
            <div class="flex items-start justify-between gap-3">
              <div>
                <div class="font-semibold">Offer: ${moneyZMWFromCents(o.priceCents)} <span class="text-xs text-gray-500">(${o.status})</span></div>
                <div class="text-sm text-gray-600">Buyer: ${o.buyerName || o.buyerId}</div>
              </div>
              <div class="flex gap-2 flex-wrap justify-end">
                <button data-act="accept" data-id="${o.id}" class="px-3 py-1.5 rounded bg-green-700 text-white">Accept</button>
                <button data-act="reject" data-id="${o.id}" class="px-3 py-1.5 rounded bg-red-700 text-white">Reject</button>
                <button data-act="counter" data-id="${o.id}" class="px-3 py-1.5 rounded bg-yellow-600 text-white">Counter</button>
              </div>
            </div>
          </div>
        `);
      });

      listEl.querySelectorAll("[data-act]").forEach((btn) => {
        btn.onclick = async () => {
          const offerId = btn.getAttribute("data-id");
          const act = btn.getAttribute("data-act");
          if (act === "counter") {
            const val = window.prompt("Enter counter price in ZMW");
            if (!val) return;
            await sellerOfferAction({ offerId, action: "counter", counterPriceCents: toCents(val) });
            return;
          }
          await sellerOfferAction({ offerId, action: act });
        };
      });
    });
}
