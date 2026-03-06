/* global ZOM */
import { toast } from "./utils.js";

export async function ensureUserProfile(user, extra = {}) {
  const ref = ZOM.db.collection("users").doc(user.uid);
  const snap = await ref.get();
  if (!snap.exists) {
    await ref.set({
      uid: user.uid,
      email: user.email || null,
      displayName: extra.displayName || user.displayName || "User",
      phone: extra.phone || null,
      role: extra.role || "buyer",
      createdAt: ZOM.serverTimestamp(),
      updatedAt: ZOM.serverTimestamp()
    });
    return;
  }

  await ref.set({ updatedAt: ZOM.serverTimestamp(), ...extra }, { merge: true });
}

export async function signUpEmail({ email, password, displayName, phone, role }) {
  const cred = await ZOM.auth.createUserWithEmailAndPassword(email, password);
  await cred.user.updateProfile({ displayName });
  await ensureUserProfile(cred.user, { displayName, phone, role });
  toast("Account created.", "ok");
  return cred.user;
}

export async function signInEmail({ email, password }) {
  const cred = await ZOM.auth.signInWithEmailAndPassword(email, password);
  await ensureUserProfile(cred.user);
  toast("Signed in.", "ok");
  return cred.user;
}

export async function signOut() {
  await ZOM.auth.signOut();
  toast("Signed out.", "info");
}

export async function getMyProfile() {
  const u = ZOM.auth.currentUser;
  if (!u) return null;
  const snap = await ZOM.db.collection("users").doc(u.uid).get();
  return snap.exists ? snap.data() : null;
}

export function onAuth(cb) {
  return ZOM.auth.onAuthStateChanged(cb);
}
