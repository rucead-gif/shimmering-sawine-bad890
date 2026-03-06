/* global ZOM */
import { safeId, toast, toCents, moneyZMWFromCents } from './utils.js';
import { getMyProfile } from './auth.js';

export async function makeOffer({productId, sellerId, priceCents}){
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error('Sign in first');
  const my = await getMyProfile();
  if (!my) throw new Error('Profile missing');

  const offerRef = await ZOM.db.collection('offers').add({
    buyerId: u.uid,
    buyerName: my.displayName || 'Buyer',
    sellerId,
    productId,
    priceCents: Number(priceCents||0),
    status: 'pending', // pending | accepted | rejected | countered | buyer_accepted
    createdAt: ZOM.serverTimestamp(),
    updatedAt: ZOM.serverTimestamp(),
    lastActionBy: u.uid
  });

  // Create deterministic chat for this product+buyer+seller
  const chatId = safeId(productId, u.uid, sellerId);
  const chatRef = ZOM.db.collection('chats').doc(chatId);
  await chatRef.set({
    chatId,
    productId,
    offerId: offerRef.id,
    participants: [u.uid, sellerId],
    unread: { [sellerId]: 1, [u.uid]: 0 },
    lastMessage: `Offer made: ${moneyZMWFromCents(priceCents)}`,
    lastAt: ZOM.serverTimestamp(),
    createdAt: ZOM.serverTimestamp()
  }, { merge:true });

  await chatRef.collection('messages').add({
    senderId: u.uid,
    text: `Hi! I want to offer ${moneyZMWFromCents(priceCents)} for this item.`,
    type: 'offer',
    createdAt: ZOM.serverTimestamp()
  });

  toast('Offer sent to seller.', 'ok');
  return { offerId: offerRef.id, chatId };
}

export async function sellerOfferAction({offerId, action, counterPriceCents=null}){
  // action: accept | reject | counter
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error('Sign in');
  const offerRef = ZOM.db.collection('offers').doc(offerId);

  await ZOM.db.runTransaction(async (tx)=>{
    const snap = await tx.get(offerRef);
    if (!snap.exists) throw new Error('Offer not found');
    const o = snap.data();
    if (o.sellerId !== u.uid) throw new Error('Not seller');

    let status = o.status;
    let priceCents = o.priceCents;

    if (action === 'accept') status = 'accepted';
    if (action === 'reject') status = 'rejected';
    if (action === 'counter') {
      status = 'countered';
      priceCents = Number(counterPriceCents||o.priceCents);
    }

    tx.update(offerRef, { status, priceCents, updatedAt: ZOM.serverTimestamp(), lastActionBy: u.uid });
  });

  toast('Offer updated.', 'ok');
}

export async function buyerAcceptCounter({offerId}){
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error('Sign in');
  const offerRef = ZOM.db.collection('offers').doc(offerId);
  await ZOM.db.runTransaction(async (tx)=>{
    const snap = await tx.get(offerRef);
    if (!snap.exists) throw new Error('Offer not found');
    const o = snap.data();
    if (o.buyerId !== u.uid) throw new Error('Not buyer');
    if (o.status !== 'countered') throw new Error('No counter to accept');
    tx.update(offerRef, { status:'buyer_accepted', updatedAt: ZOM.serverTimestamp(), lastActionBy: u.uid });
  });
  toast('Counter accepted. You can proceed to checkout.', 'ok');
}

export async function sendMessage({chatId, text}){
  const u = ZOM.auth.currentUser;
  if (!u) throw new Error('Sign in');
  const chatRef = ZOM.db.collection('chats').doc(chatId);

  await ZOM.db.runTransaction(async (tx)=>{
    const chatSnap = await tx.get(chatRef);
    if (!chatSnap.exists) throw new Error('Chat not found');
    const chat = chatSnap.data();
    if (!chat.participants?.includes(u.uid)) throw new Error('Not participant');

    const other = chat.participants.find(x=>x!==u.uid);
    const unread = chat.unread || {};
    unread[other] = (unread[other] || 0) + 1;

    tx.set(chatRef, {
      lastMessage: text,
      lastAt: ZOM.serverTimestamp(),
      unread
    }, { merge:true });

    const msgRef = chatRef.collection('messages').doc();
    tx.set(msgRef, { senderId: u.uid, text, type:'text', createdAt: ZOM.serverTimestamp() });
  });
}

export function watchChat({chatId, listEl, onHeader}){
  const u = ZOM.auth.currentUser;
  if (!u) return ()=>{};

  const chatRef = ZOM.db.collection('chats').doc(chatId);

  const unsubChat = chatRef.onSnapshot(snap=>{
    if (!snap.exists) return;
    const chat = snap.data();
    onHeader?.(chat);

    // mark as read for this user
    const unread = chat.unread || {};
    if ((unread[u.uid] || 0) > 0){
      unread[u.uid] = 0;
      chatRef.set({ unread }, { merge:true });
    }
  });

  const unsubMsgs = chatRef.collection('messages').orderBy('createdAt','asc').limit(200)
    .onSnapshot(snap=>{
      listEl.innerHTML = '';
      snap.forEach(doc=>{
        const m = doc.data();
        const mine = m.senderId === u.uid;
        const cls = mine ? 'bg-green-700 text-white ml-auto' : 'bg-gray-200 text-gray-900 mr-auto';
        listEl.insertAdjacentHTML('beforeend', `
          <div class="max-w-[80%] px-3 py-2 rounded ${cls}">
            <div class="text-sm">${(m.text||'').replace(/</g,'&lt;')}</div>
          </div>
        `);
      });
      listEl.scrollTop = listEl.scrollHeight;
    });

  return ()=>{ unsubChat(); unsubMsgs(); };
}

export function offerDialogHtml(product){
  return `
  <div class="space-y-3">
    <div class="text-lg font-bold">Make an Offer</div>
    <div class="text-sm text-gray-600">Product: <span class="font-semibold">${product.title}</span></div>
    <label class="block">
      <span class="text-sm font-medium text-gray-700">Offer price (ZMW)</span>
      <input id="offer_price" type="number" min="1" step="0.01" class="mt-1 w-full border rounded px-3 py-2" placeholder="e.g. 250" />
    </label>
    <button id="offer_send" class="w-full px-3 py-2 rounded bg-yellow-600 text-white hover:bg-yellow-700">Send Offer</button>
  </div>`;
}

export function wireOfferDialog(product, onSubmit){
  const btn = document.getElementById('offer_send');
  btn.onclick = async ()=>{
    const val = document.getElementById('offer_price').value;
    const cents = toCents(val);
    if (!cents) return toast('Enter a valid amount', 'warn');
    await onSubmit(cents);
  };
}
