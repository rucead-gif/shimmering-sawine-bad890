/* global ZOM */
import { moneyZMWFromCents, toast, toCents } from './utils.js';
import { addToCart } from './cart.js';

export async function seedDemoDataIfEmpty(){
  const snap = await ZOM.db.collection('products').limit(1).get();
  if (!snap.empty) return;

  // Demo seller placeholder
  await ZOM.db.collection('products').add({
    title: 'Maize (25kg bag)',
    description: 'Quality maize meal bag (demo item).',
    priceCents: toCents(380),
    imageUrl: 'https://images.unsplash.com/photo-1604908554025-4297c6b045a4?auto=format&fit=crop&w=1200&q=60',
    location: 'Lusaka',
    sellerId: 'demoSeller',
    sellerPhone: '0970000000',
    active: true,
    createdAt: ZOM.serverTimestamp(),
    updatedAt: ZOM.serverTimestamp()
  });
}

export function renderProductCard(doc){
  const p = { id: doc.id, ...(doc.data()||{}) };
  const img = p.imageUrl ? `<img src="${p.imageUrl}" class="h-44 w-full object-cover" alt="${p.title}">` : '';

  return `
  <div class="bg-white rounded-lg shadow overflow-hidden">
    ${img}
    <div class="p-4">
      <div class="flex items-start justify-between gap-3">
        <h3 class="font-semibold text-gray-900">${p.title}</h3>
        <span class="text-green-700 font-bold whitespace-nowrap">${moneyZMWFromCents(p.priceCents)}</span>
      </div>
      <p class="text-sm text-gray-600 mt-1 line-clamp-2">${p.description || ''}</p>
      <div class="text-xs text-gray-500 mt-2">${p.location || 'Zambia'} • Seller: ${p.sellerId || ''}</div>
      <div class="mt-3 grid grid-cols-2 gap-2">
        <button data-view="${p.id}" class="w-full px-3 py-2 rounded bg-gray-900 text-white hover:bg-black">View</button>
        <button data-add="${p.id}" class="w-full px-3 py-2 rounded bg-green-700 text-white hover:bg-green-800">Add</button>
      </div>
    </div>
  </div>`;
}

export async function wireProductGrid({gridEl, modalEl, modalBodyEl, onView}){
  await seedDemoDataIfEmpty();

  ZOM.db.collection('products').where('active','==',true).orderBy('createdAt','desc')
    .onSnapshot((snap)=>{
      gridEl.innerHTML = '';
      snap.forEach(doc => { gridEl.insertAdjacentHTML('beforeend', renderProductCard(doc)); });

      // wire buttons
      gridEl.querySelectorAll('[data-add]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute('data-add');
          const pSnap = await ZOM.db.collection('products').doc(id).get();
          if (!pSnap.exists) return;
          addToCart({ id, ...pSnap.data() }, 1);
        };
      });

      gridEl.querySelectorAll('[data-view]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute('data-view');
          const pSnap = await ZOM.db.collection('products').doc(id).get();
          if (!pSnap.exists) return;
          const p = { id, ...pSnap.data() };
          onView?.(p);
        };
      });
    });
}

export function productModalHtml(p, {canOffer=true, canChat=true}={}){
  const img = p.imageUrl ? `<img src="${p.imageUrl}" class="h-60 w-full object-cover rounded" alt="${p.title}">` : '';
  return `
    <div class="space-y-3">
      ${img}
      <div class="flex items-start justify-between gap-3">
        <h2 class="text-xl font-bold">${p.title}</h2>
        <div class="text-green-700 font-extrabold">${moneyZMWFromCents(p.priceCents)}</div>
      </div>
      <div class="text-sm text-gray-700">${p.description || ''}</div>
      <div class="text-sm text-gray-600">Location: <span class="font-medium">${p.location||'Zambia'}</span></div>
      <div class="text-sm text-gray-600">Seller ID: <span class="font-mono">${p.sellerId||''}</span></div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2">
        <button id="pm_add" class="px-3 py-2 rounded bg-green-700 text-white hover:bg-green-800">Add to cart</button>
        ${canOffer ? `<button id="pm_offer" class="px-3 py-2 rounded bg-yellow-600 text-white hover:bg-yellow-700">Make Offer</button>`:''}
        ${canChat ? `<button id="pm_chat" class="px-3 py-2 rounded bg-gray-900 text-white hover:bg-black">Message Seller</button>`:''}
      </div>

      <div class="pt-2">
        <div class="text-xs text-gray-500">Tip: For quick contact you can use WhatsApp if the seller provided a phone number.</div>
        ${p.sellerPhone ? `<a target="_blank" class="inline-flex items-center gap-2 text-green-700 font-semibold mt-1" href="https://wa.me/26${String(p.sellerPhone).replace(/\D/g,'')}">
          <span>WhatsApp seller</span>
        </a>` : ''}
      </div>
    </div>
  `;
}

export function wireProductModalActions(p, {onMakeOffer, onMessageSeller}){
  const addBtn = document.getElementById('pm_add');
  if (addBtn) addBtn.onclick = ()=> addToCart(p, 1);

  const offerBtn = document.getElementById('pm_offer');
  if (offerBtn) offerBtn.onclick = ()=> onMakeOffer?.(p);

  const chatBtn = document.getElementById('pm_chat');
  if (chatBtn) chatBtn.onclick = ()=> onMessageSeller?.(p);
}
