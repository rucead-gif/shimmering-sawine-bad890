import "./firebase.js";
import { onAuth, signOut } from "./auth.js";
import { toast } from "./utils.js";
import { guardFounder, loadCommissionUI, saveCommissionFromUI, watchRevenue, watchCounts } from "./admin.js";

const meEl = document.getElementById("me");

document.getElementById("btnOut").onclick = signOut;
document.getElementById("btnSaveCommission").onclick = async () => {
  try {
    await saveCommissionFromUI();
  } catch (err) {
    toast(err.message || "Save failed", "err");
  }
};

onAuth(async (user) => {
  if (!user) {
    window.location.replace("index.html?auth=required&next=admin.html");
    return;
  }

  try {
    await guardFounder();
    meEl.textContent = user.email || "Founder";
    await loadCommissionUI();

    watchRevenue({
      cards: {
        total: document.getElementById("revTotal"),
        daily: document.getElementById("revDaily"),
        monthly: document.getElementById("revMonthly")
      },
      tableEl: document.getElementById("txTable")
    });

    watchCounts({
      buyersEl: document.getElementById("cBuyers"),
      sellersEl: document.getElementById("cSellers"),
      productsEl: document.getElementById("cProducts"),
      ordersEl: document.getElementById("cOrders")
    });
  } catch (err) {
    toast(err.message || "Founder access required", "err");
    window.location.replace("index.html?auth=required&next=admin.html");
  }
});
