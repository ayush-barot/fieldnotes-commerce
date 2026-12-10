const $ = id => document.getElementById(id);
const path = location.pathname;
const catalog = path === '/';
const titles = {'/wishlist':'Wishlist', '/bag':'Your bag', '/checkout':'Checkout', '/orders':'Your orders', '/signin':'Sign in'};
const pageTitle = titles[path] || 'Order placed';
const currency = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:2, minimumFractionDigits:0});
const money = paise => currency.format(paise / 100);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const token = () => sessionStorage.getItem('token');
let products = [], saved = new Set(), cart = {items:[]}, filter = 'All', busy = false, timer;
const shopLink = '<a class="cta" href="/#collection">Continue shopping</a>';
const icons = {
  shop:'<path d="m3 9 2-6h14l2 6M4 10v11h16V10M9 21v-7h6v7M3 9q2 4 5 0 2 4 4 0 2 4 5 0 2 4 4 0"/>',
  wishlist:'<path d="M20.5 5.5a5 5 0 0 0-7 0L12 7l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.5a5 5 0 0 0 0-7Z"/>',
  bag:'<path d="M5 8h14l1 13H4L5 8Z"/><path d="M8.5 9V6a3.5 3.5 0 0 1 7 0v3"/>',
  orders:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3ZM8 8h8M8 12h7"/>'
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
function notice(message) {
  clearTimeout(timer);
  $('notice').textContent = message;
  timer = setTimeout(() => $('notice').textContent = '', 4000);
}
function resetSession() {
  for (const key of ['token','checkout','shopIntent']) sessionStorage.removeItem(key);
}
async function api(route, method='GET', data) {
  const headers = {'Content-Type':'application/json'};
  if (token()) headers.Authorization = 'Bearer ' + token();
  const res = await fetch('/api/' + route, {method,headers,body:JSON.stringify(data)});
  const result = await res.json();
  if (!res.ok) {
    if (res.status === 401 && token()) {
      resetSession();
      location.replace(signinUrl(path));
    }
    throw Error(typeof result.detail === 'string' ? result.detail : result.detail?.[0]?.msg || 'Request failed');
  }
  return result;
}
async function action(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } catch (e) { notice(e.message); } finally { busy = false; }
}
const signinUrl = next => '/signin?next=' + encodeURIComponent(next);
function header() {
  const count = cart.items.reduce((s,i)=>s+i.quantity,0);
  const nav = [['/','Shop','shop'],['/wishlist','Wishlist','wishlist'],['/bag','Bag','bag'],['/orders','Orders','orders']];
  $('siteHeader').innerHTML = `<a class="brand" href="/">Fieldnotes<span>✳</span></a>
    <nav class="store-nav" aria-label="Shopping">${nav.map(([url,label,key])=>
      `<a href="${url}" ${path===url?'aria-current="page"':''}>${icon(key)}<span>${label}</span>${key==='bag'&&count?`<b class="bubble">${count}</b>`:''}</a>`).join('')}</nav>
    <div class="account-links"><a href="/docs" target="_blank" rel="noopener">API docs</a>${token()?'<button id="logout">Sign out</button>':`<a class="signin" href="${signinUrl(path==='/signin'?'/':path)}">Sign in</a>`}</div>`;
}
const nextPage = () => {
  const next = new URLSearchParams(location.search).get('next');
  return ['/', '/wishlist','/bag','/checkout','/orders'].includes(next) || /^\/confirmation\/\d+$/.test(next||'') ? next : '/';
};
function requireLogin(kind, id) {
  if (token()) return true;
  sessionStorage.setItem('shopIntent',JSON.stringify({kind,id}));
  location.assign(signinUrl(kind === 'add' ? '/bag' : '/wishlist')+'&intent=1');
  return false;
}
function artwork(p,thumb=false) {
  return `<div aria-hidden="true" class="art ${thumb?'thumb':''} ${esc(p.art||'book')}"><div class="object">${esc(p.name)}</div></div>`;
}
function card(p) {
  const liked = saved.has(p.id);
  return `<article class="product-card"><div class="product-visual">${artwork(p)}
    <button class="heart" data-save="${p.id}" aria-pressed="${liked}" aria-label="${liked?'Remove from':'Save to'} wishlist: ${esc(p.name)}">${icon('wishlist')}</button></div>
    <span class="category">${esc(p.category)}</span><h3>${esc(p.name)}</h3><p>${esc(p.description)}</p>
    <div class="buy"><b>${money(p.price_paise)}</b><button data-add="${p.id}" ${p.stock?'':'disabled'}>${p.stock?'Add to bag':'Sold out'}</button></div></article>`;
}
function collection() {
  const cats = ['All',...new Set(products.map(p=>p.category))];
  $('filters').innerHTML = cats.map(c=>`<button data-filter="${esc(c)}" aria-pressed="${c===filter}">${esc(c)}</button>`).join('');
  const list = products.filter(p=>filter==='All'||p.category===filter);
  $('count').textContent = list.length+' products';
  $('products').innerHTML = list.map(card).join('');
}
function screen(title,html, count='') {
  $('screen').innerHTML = `<a class="back-link" href="/">‹ Shop</a><div class="screen-heading"><h1>${esc(title)}</h1>${count?`<span>${esc(count)}</span>`:''}</div>${html}`;
  document.title = title+' · Fieldnotes';
}
function empty(title, hint, key) {
  return `<div class="empty-state"><span class="state-icon">${icon(key)}</span><h2>${title}</h2><p>${hint}</p>${shopLink}</div>`;
}
function wishlist() {
  const list = products.filter(p=>saved.has(p.id));
  screen('Wishlist',list.length?`<div class="cards">${list.map(card).join('')}</div>`:empty('Your wishlist is empty','Tap the heart on a product to save it here.','wishlist'),list.length+' saved');
}
function thumbnail(line) {
  const product=products.find(p=>p.id===line.product_id);
  return artwork({name:line.name,art:product?.art},true);
}
function cartLine(line) {
  const product=products.find(p=>p.id===line.product_id);
  const name=esc(line.name), id=line.product_id;
  return `<li class="cart-line" data-product="${id}">${thumbnail(line)}
    <div class="line-info"><span class="category">${esc(product?.category||'')}</span><h3>${name}</h3><span class="unit">${money(line.price_paise)} each</span>
    <div class="line-tools"><div class="stepper" role="group" aria-label="Quantity for ${name}">
    <button data-adjust="minus" aria-label="Decrease quantity of ${name}">−</button><span>${line.quantity}</span>
    <button data-adjust="plus" aria-label="Increase quantity of ${name}" ${line.quantity>=Math.min(99,product?.stock??99)?'disabled':''}>+</button></div>
    <button class="remove" data-adjust="remove" aria-label="Remove ${name}">Remove</button></div></div>
    <strong class="line-total">${money(line.price_paise*line.quantity)}</strong></li>`;
}
function receiptLine(i) {
  return `<li class="receipt-line">${thumbnail(i)}<div><strong>${esc(i.name)}</strong><span>Qty ${i.quantity} · ${money(i.price_paise)} each</span></div><b>${money(i.price_paise*i.quantity)}</b></li>`;
}
function amounts(p) {
  return `<dl class="amounts"><div><dt>Item subtotal</dt><dd>${money(p.subtotal_paise)}</dd></div>
    <div><dt>Delivery</dt><dd>${p.delivery_paise?money(p.delivery_paise):'Free'}</dd></div>
    <div class="grand"><dt>Order total</dt><dd>${money(p.total_paise)}</dd></div></dl>`;
}
function summary(review) {
  const p=cart.pricing;
  return `<aside class="price-box"><h2>Price details</h2>${amounts(p)}
    <p class="delivery-rule">Standard delivery is ${money(p.standard_delivery_paise)} below ${money(p.free_delivery_threshold_paise)}. Free on orders of ${money(p.free_delivery_threshold_paise)} or more.</p>
    ${review?'<button class="primary" id="place">Place demo order</button>':'<a class="cta" href="/checkout">Continue to checkout</a>'}
    <p class="demo-note">Demo checkout. No payment or delivery.</p></aside>`;
}
function bagPage(review=false) {
  const count=cart.items.reduce((s,i)=>s+i.quantity,0);
  const contents=!count?empty('Your bag is empty','Choose something from the collection to get started.','bag'):
    `<div class="shop-layout"><section class="paper-card"><div class="section-top"><h2>${review?'Review your items':'Bag items'}</h2>
    ${review?'<a href="/bag">Edit bag</a>':''}</div><ul class="cart-list">${cart.items.map(review?receiptLine:cartLine).join('')}</ul></section>${summary(review)}</div>`;
  screen(review?'Checkout':'Your bag',contents,count+' '+(count===1?'item':'items'));
}
function receipt(o) {
  return `<article class="order-card"><div class="order-heading"><h2>Order #${o.id}</h2><span class="status">${esc(o.status)}</span></div>
    <ul>${o.items.map(receiptLine).join('')}</ul>${amounts(o)}</article>`;
}
async function ordersPage() {
  const list=await api('orders');
  if (path.startsWith('/confirmation/')) {
    const order=list.find(o=>o.id===Number(path.split('/').pop()));
    screen(order?'Order placed':'Order unavailable',`<div class="history-wrap">${order?receipt(order):''}<p><a class="cta" href="/orders">View my orders</a></p></div>`);
  } else {
    screen('Your orders',list.length?`<div class="history-wrap">${list.map(receipt).join('')}</div>`:empty('No orders yet','Your demo purchases will appear here.','orders'));
  }
}
async function changeQuantity(id,n) {
  cart=await api('cart/'+id,'PUT',{quantity:n});
  sessionStorage.removeItem('checkout');
  header();
}
async function toggleWish(id) {
  if (!requireLogin('save',id)) return;
  const wasSaved=saved.has(id);
  await api('wishlist/'+id,wasSaved?'DELETE':'PUT');
  if (wasSaved) saved.delete(id); else saved.add(id);
  if(catalog) collection(); else wishlist();
  (document.querySelector(`[data-save="${id}"]`)||document.querySelector('[data-save], .empty-state a'))?.focus({preventScroll:true});
  notice(wasSaved?'Removed from wishlist':'Saved to wishlist');
}
async function place() {
  const key=sessionStorage.getItem('checkout')||crypto.randomUUID();
  sessionStorage.setItem('checkout',key);
  const button=$('place');
  button.disabled=true; button.textContent='Placing order…';
  try {
    const order=await api('orders','POST',{request_id:key,expected_total_paise:cart.pricing.total_paise});
    sessionStorage.removeItem('checkout');
    location.replace('/confirmation/'+order.id);
  } catch(error) {
    button.disabled=false; button.textContent='Place demo order';
    throw error;
  }
}
function authForm(register=false) {
  screen(register?'Create an account':'Sign in',`<form id="auth" class="auth-card" data-register="${register}"><label>Email<input name="email" type="email" autocomplete="email" required></label>
    <label>Password<input name="password" type="password" minlength="8" maxlength="128" autocomplete="${register?'new-password':'current-password'}" required></label>
    <div class="actions"><button class="primary">${register?'Create account':'Sign in'}</button><button type="button" id="switchAuth">${register?'Already registered?':'Create account'}</button></div></form>`);
}
document.addEventListener('submit',e=>{
  if(e.target.id!=='auth')return;
  e.preventDefault();
  const form=e.target;
  action(async()=>{
    const data=Object.fromEntries(new FormData(form));
    const auth=await api('auth/'+(form.dataset.register==='true'?'register':'login'),'POST',data);
    sessionStorage.setItem('token',auth.access_token);
    const intent=new URLSearchParams(location.search).has('intent') && JSON.parse(sessionStorage.getItem('shopIntent')||'null');
    sessionStorage.removeItem('shopIntent');
    if(intent?.kind==='save') await api('wishlist/'+intent.id,'PUT');
    if(intent?.kind==='add'){
      cart=await api('cart');
      await changeQuantity(intent.id,(cart.items.find(i=>i.product_id===intent.id)?.quantity||0)+1);
    }
    location.replace(nextPage());
  });
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b || (b.form && b.type==='submit')) return;
  action(async()=>{
    if(b.id==='switchAuth') return authForm($('auth').dataset.register!=='true');
    if(b.id==='logout'){resetSession();location.assign('/');return;}
    if(b.dataset.filter){filter=b.dataset.filter;collection();return;}
    if(b.dataset.save) return toggleWish(Number(b.dataset.save));
    if(b.dataset.add){
      const id=Number(b.dataset.add);
      if(!requireLogin('add',id))return;
      await changeQuantity(id,(cart.items.find(i=>i.product_id===id)?.quantity||0)+1);
      location.assign('/bag');return;
    }
    if(b.dataset.adjust){
      const id=Number(b.closest('[data-product]').dataset.product);
      const line=cart.items.find(i=>i.product_id===id);
      await changeQuantity(id,b.dataset.adjust==='remove'?0:line.quantity+(b.dataset.adjust==='plus'?1:-1));
      bagPage();
      (document.querySelector(`[data-product="${id}"] [data-adjust="${b.dataset.adjust}"]:enabled`)||document.querySelector('[data-adjust]:enabled, .empty-state a'))?.focus({preventScroll:true});
      return;
    }
    if(b.id==='place')await place();
  });
});
async function start() {
  header();
  if(path==='/signin') {
    if(token())location.replace(nextPage());else authForm();
    return;
  }
  if(!catalog&&!token()){
    screen(pageTitle,`<div class="auth-card"><p>Sign in to open your ${esc(path.startsWith('/confirmation/')?'order':pageTitle.toLowerCase().replace(/^your /,''))}.</p><a class="cta" href="${signinUrl(path)}">Sign in</a></div>`);
    return;
  }
  [products,cart,saved]=await Promise.all([api('products'),token()?api('cart'):{items:[]},token()?api('wishlist').then(ids=>new Set(ids)):new Set()]);
  header();
  if(catalog)collection();
  else if(path==='/wishlist')wishlist();
  else if(path==='/bag'||path==='/checkout')bagPage(path==='/checkout');
  else await ordersPage();
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
action(async()=>{try{await start();}finally{$('screen')?.removeAttribute('aria-busy');}});
