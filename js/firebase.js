const firebaseConfig = {
  apiKey: "AIzaSyAWBxupKZzVaOG28e4BaSIaunsPYXlqWpQ",
  authDomain: "start-in-production-mode-615c5.firebaseapp.com",
  projectId: "start-in-production-mode-615c5",
  storageBucket: "start-in-production-mode-615c5.firebasestorage.app",
  messagingSenderId: "41851254860",
  appId: "1:41851254860:web:7400f7261614456c369ce9"
};

if (!window.firebase) {
  throw new Error("Firebase compat SDK is required before js/firebase.js");
}

const app = window.firebase.apps.length
  ? window.firebase.app()
  : window.firebase.initializeApp(firebaseConfig);

const auth = window.firebase.auth(app);
const db = window.firebase.firestore(app);
const serverTimestamp = window.firebase.firestore.FieldValue.serverTimestamp;

const ZOM = {
  app,
  auth,
  db,
  serverTimestamp,
  founderEmail: "rucead@gmail.com",
  defaultCommissionBps: 1000
};

window.ZOM = ZOM;

export { app, auth, db, serverTimestamp, ZOM };
