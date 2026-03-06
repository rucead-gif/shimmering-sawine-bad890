import "./firebase.js";
import { onAuth, signOut } from "./auth.js";
import { toast } from "./utils.js";
import { guardSeller, watchMyProducts, upsertProductFromForm, watchOrders, watchIncomingOffers } from "./seller.js";

const meEl = document.getElementById("me");

document.getElementById("btnOut").onclick = signOut;

onAuth(async (user) => {
  if (!user) {
    window.location.replace("index.html?auth=required&next=seller.html");
    return;
  }

  try {
    const me = await guardSeller();
    meEl.textContent = `${me.displayName || user.email} (seller)`;

    watchMyProducts({ listEl: document.getElementById("myProducts") });
    watchOrders({ listEl: document.getElementById("orders") });
    watchIncomingOffers({ listEl: document.getElementById("offers") });
  } catch (err) {
    toast(err.message || "Seller access required", "err");
    window.location.replace("index.html?auth=required&next=seller.html");
  }
});

document.getElementById("productForm").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await upsertProductFromForm();
  } catch (err) {
    toast(err.message || "Save failed", "err");
  }
};

document.getElementById("btnReset").onclick = () => {
  document.getElementById("productForm").reset();
  document.getElementById("p_id").value = "";
};
