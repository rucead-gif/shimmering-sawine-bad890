/* global ZOM */
import { getPlatformConfig, moneyZMWFromCents, toast, isFounder } from "./utils.js";

export async function guardFounder() {
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error("Sign in");
  if (!isFounder(u)) throw new Error("Founder access only");
}

export async function loadCommissionUI() {
  const cfg = await getPlatformConfig();
  document.getElementById("commissionPct").value = (cfg.commissionBps / 100).toFixed(2);
}

export async function saveCommissionFromUI() {
  const val = Number(document.getElementById("commissionPct").value);
  if (Number.isNaN(val) || val < 0 || val > 50) throw new Error("Enter a valid % between 0 and 50.");
  const bps = Math.round(val * 100);
  await ZOM.db.collection("config").doc("platform").set({
    commissionBps: bps,
    updatedAt: ZOM.serverTimestamp()
  }, { merge: true });
  toast("Commission updated.", "ok");
}

export function watchRevenue({ cards, tableEl }) {
  const revenueRef = ZOM.db.collection("analytics").doc("revenue");
  const unsubRev = revenueRef.onSnapshot((snap) => {
    const d = snap.exists ? snap.data() || {} : {};
    cards.total.textContent = moneyZMWFromCents(d.totalEarningsCents || 0);

    const daily = d.daily || {};
    const monthly = d.monthly || {};
    const latestDay = Object.keys(daily).sort().slice(-1)[0];
    const latestMonth = Object.keys(monthly).sort().slice(-1)[0];

    cards.daily.textContent = moneyZMWFromCents(latestDay ? daily[latestDay] : 0);
    cards.monthly.textContent = moneyZMWFromCents(latestMonth ? monthly[latestMonth] : 0);
  });

  const txItems = ZOM.db.collection("analytics").doc("transactions").collection("items").orderBy("createdAt", "desc").limit(50);
  const unsubTx = txItems.onSnapshot((snap) => {
    tableEl.innerHTML = "";
    snap.forEach((doc) => {
      const t = doc.data();
      tableEl.insertAdjacentHTML("beforeend", `
        <tr class="border-t">
          <td class="p-2 font-mono text-xs">${t.orderId || ""}</td>
          <td class="p-2">${moneyZMWFromCents(t.totalCents || 0)}</td>
          <td class="p-2">${(Number(t.commissionBps || 0) / 100).toFixed(2)}%</td>
          <td class="p-2 font-semibold text-green-700">${moneyZMWFromCents(t.commissionCents || 0)}</td>
          <td class="p-2">${moneyZMWFromCents(t.sellerPayoutCents || 0)}</td>
        </tr>
      `);
    });
  });

  return () => {
    unsubRev();
    unsubTx();
  };
}

export function watchCounts({ buyersEl, sellersEl, productsEl, ordersEl }) {
  const buyersUnsub = ZOM.db.collection("users").where("role", "==", "buyer").onSnapshot((s) => { buyersEl.textContent = String(s.size); });
  const sellersUnsub = ZOM.db.collection("users").where("role", "==", "seller").onSnapshot((s) => { sellersEl.textContent = String(s.size); });
  const productsUnsub = ZOM.db.collection("products").onSnapshot((s) => { productsEl.textContent = String(s.size); });
  const ordersUnsub = ZOM.db.collection("orders").onSnapshot((s) => { ordersEl.textContent = String(s.size); });

  return () => {
    buyersUnsub();
    sellersUnsub();
    productsUnsub();
    ordersUnsub();
  };
}
