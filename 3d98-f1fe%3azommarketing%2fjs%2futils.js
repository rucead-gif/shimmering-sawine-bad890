/* global ZOM */

export function qs(sel, root=document){ return root.querySelector(sel); }
export function qsa(sel, root=document){ return [...root.querySelectorAll(sel)]; }

export function moneyZMWFromCents(cents){
  const val = (Number(cents||0) / 100);
  return new Intl.NumberFormat('en-ZM', { style:'currency', currency:'ZMW' }).format(val);
}

export function toCents(amount){
  // amount can be string/number in ZMW
  const n = Number(amount);
  if (Number.isNaN(n)) return 0;
  return Math.round(n * 100);
}

export function yyyyMmDd(d=new Date()){
  const pad = (x)=>String(x).padStart(2,'0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

export function yyyyMm(d=new Date()){
  const pad = (x)=>String(x).padStart(2,'0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}`;
}

export function safeId(...parts){
  // deterministic id for chat (no slashes)
  return parts.map(p=>String(p||'').replace(/[^a-zA-Z0-9_-]/g,'')).join('_');
}

export function toast(msg, type='info'){
  const el = document.createElement('div');
  const colors = { info:'bg-gray-900', ok:'bg-green-700', warn:'bg-yellow-600', err:'bg-red-700' };
  el.className = `fixed bottom-4 left-1/2 -translate-x-1/2 ${colors[type]||colors.info} text-white px-4 py-2 rounded shadow z-[9999]`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(()=>el.remove(), 2600);
}

export async function getPlatformConfig(){
  const ref = ZOM.db.collection('config').doc('platform');
  const snap = await ref.get();
  if (!snap.exists){
    // Create default config on first run (Founder can later adjust)
    await ref.set({
      commissionBps: ZOM.defaultCommissionBps,
      whatsappEnabled: true,
      createdAt: ZOM.serverTimestamp()
    }, { merge:true });
    return { commissionBps: ZOM.defaultCommissionBps, whatsappEnabled:true };
  }
  const d = snap.data() || {};
  return {
    commissionBps: Number(d.commissionBps ?? ZOM.defaultCommissionBps),
    whatsappEnabled: Boolean(d.whatsappEnabled ?? true)
  };
}

export function isFounder(user){
  return !!user && (user.email || '').toLowerCase() === (ZOM.founderEmail||'').toLowerCase();
}
