const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n/100);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let products=[], filter='All', cart={items:[],total_paise:0}, token=sessionStorage.getItem('token'), pending=null;
let busy=false, timer;
function tell(message){
  clearTimeout(timer);
  if ($('panel').open) { $('message').textContent = message; return; }
  $('notice').textContent=message;timer=setTimeout(()=>$('notice').textContent='',3500);
}
async function api(path,method='GET',data){
  const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:data===undefined?undefined:JSON.stringify(data)});
  const result=await res.json();
  if(!res.ok){
    if(res.status===401 && token){logout();authForm(false);}
    throw Error(typeof result.detail==='string'?result.detail:result.detail?.[0]?.msg||'Request failed');
  }
  return result;
}
// A dismissed panel must stay dismissed when an outstanding request completes.
let dismissal = 0;
let activeRequest = 0;
let view = '';
let opener;

async function action(fn) {
  if (busy) return;
  busy = true;
  activeRequest = dismissal;
  const dialog = $('panel');
  dialog.setAttribute('aria-busy', 'true');
  $('message').textContent = '';
  try {
    await fn();
  } catch (error) {
    tell(error.message);
  } finally {
    busy = false;
    dialog.removeAttribute('aria-busy');
  }
}

function panel(title, html, footer = '', nextView = 'auth') {
  if (busy && activeRequest !== dismissal) return false;
  const dialog = $('panel');
  const changeView = !dialog.open || view !== nextView;
  if (!dialog.open) opener = document.activeElement;
  view = nextView;
  dialog.dataset.view = view;
  $('panelTitle').textContent = title;
  $('panelBody').innerHTML = html;
  $('panelFoot').innerHTML = footer;
  $('panelFoot').hidden = !footer;
  $('message').textContent = '';
  if (!dialog.open) dialog.showModal();
  if (changeView) {
    $('panelBody').scrollTop = 0;
    (view === 'auth' ? dialog.querySelector('input') : $('panelTitle')).focus();
  }
  return true;
}

function closePanel() {
  dismissal++;
  pending = null;
  view = '';
  $('panel').close();
  const target = opener?.isConnected ? opener : $('bag');
  target?.focus({preventScroll: true});
}

$('close').onclick = closePanel;
$('panel').addEventListener('cancel', event => {
  event.preventDefault();
  closePanel();
});
$('panel').addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const controls = Array.from($('panel').querySelectorAll('button:enabled, input:enabled, a[href]'))
    .filter(element => element.getClientRects().length);
  const first = controls[0];
  const last = controls[controls.length - 1];
  const focused = document.activeElement;
  if (event.shiftKey && (focused === first || !controls.includes(focused))) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && focused === last) {
    event.preventDefault();
    first?.focus();
  }
});
$('panel').addEventListener('click', event => {
  if (event.target !== $('panel')) return;
  const rect = $('panel').getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) closePanel();
});

function itemCount(items) {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

function badge() {
  const count = itemCount(cart.items);
  $('account').textContent = token ? 'Orders' : 'Sign in';
  $('bagCount').textContent = count;
  $('bag').setAttribute('aria-label', `Bag, ${count} ${count === 1 ? 'item' : 'items'}`);
}
function logout(){token=null;sessionStorage.removeItem('token');sessionStorage.removeItem('checkout');cart={items:[],total_paise:0};badge();}
function authForm(newUser){
  if (!panel(newUser?'Create an account':'Sign in', '<form id="auth"><label>Email<input type="email" name="email" required autocomplete="email"></label><label>Password<input type="password" name="password" minlength="8" maxlength="128" required autocomplete="'+(newUser?'new-password':'current-password')+'"></label><div class="actions"><button class="primary">'+(newUser?'Create account':'Sign in')+'</button><button type="button" id="toggle">'+(newUser?'Already registered?':'Create account')+'</button></div></form>')) return;
  $('toggle').onclick=()=>authForm(!newUser);
  $('auth').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));action(async()=>{
    const r=await api('auth/'+(newUser?'register':'login'),'POST',data);
    token=r.access_token;sessionStorage.setItem('token',token);cart=await api('cart');badge();
    const next=pending;pending=null;if(next)await next();else await account();
  });};
}
function protectedAction(fn){if(token)return fn();pending=fn;authForm(false);}
function render(){
  const cats=['All',...new Set(products.map(p=>p.category))];
  $('filters').replaceChildren(...cats.map(c=>{const b=document.createElement('button');b.textContent=c;b.setAttribute('aria-pressed',c===filter);b.onclick=()=>{filter=c;render();};return b;}));
  const list=products.filter(p=>filter==='All'||p.category===filter);$('count').textContent=list.length+' products';
  $('products').innerHTML=list.map(p=>'<article><div aria-hidden="true" class="art '+esc(p.art)+'"><div class="object">'+esc(p.name)+'</div></div><h3>'+esc(p.name)+'</h3><p>'+esc(p.description)+'</p><div class="buy"><b>'+money(p.price_paise)+'</b><button data-add="'+p.id+'" '+(!p.stock?'disabled':'')+'>'+(!p.stock?'Sold out':'Add to bag')+'</button></div></article>').join('');
}
const continueButton = '<button type="button" data-continue>Continue shopping</button>';
const bagIcon = $('bag').querySelector('svg').outerHTML;

function emptyState(title, icon) {
  return `<div class="empty-state"><span class="state-icon" aria-hidden="true">${icon}</span>
    <h3>${title}</h3>${continueButton}</div>`;
}

function thumbnail(line) {
  const product = products.find(p => p.id === line.product_id);
  return `<div class="art thumb ${esc(product?.art || 'book')}" aria-hidden="true">
    <div class="object">${esc(line.name)}</div></div>`;
}

function cartLine(line) {
  const product = products.find(p => p.id === line.product_id);
  const name = esc(line.name);
  const limit = Math.min(99, product?.stock ?? 99);
  return `<li class="cart-line" data-product="${line.product_id}">
    ${thumbnail(line)}
    <div class="line-info">
      ${product ? `<span class="category">${esc(product.category)}</span>` : ''}
      <h3>${name}</h3><span class="unit">${money(line.price_paise)} each</span>
      <div class="line-tools">
        <div class="stepper" role="group" aria-label="Quantity for ${name}">
          <button data-adjust="minus" aria-label="Decrease quantity of ${name}">−</button>
          <span>${line.quantity}</span>
          <button data-adjust="plus" aria-label="Increase quantity of ${name}" ${line.quantity >= limit ? 'disabled' : ''}>+</button>
        </div>
        <button class="remove" data-adjust="remove" aria-label="Remove ${name}">Remove</button>
      </div>
    </div>
    <strong class="line-total" aria-label="Line total">${money(line.quantity * line.price_paise)}</strong>
  </li>`;
}

function bag() {
  if (!cart.items.length) return panel('Your bag', emptyState('Your bag is empty', bagIcon), '', 'bag');
  const count = itemCount(cart.items);
  const footer = `<div class="subtotal"><span>Subtotal</span><strong>${money(cart.total_paise)}</strong></div>
    <p class="demo-note">Demo checkout. No payment or delivery.</p>
    <div class="drawer-actions"><button class="primary" id="checkout">Place demo order</button>${continueButton}</div>`;
  return panel('Your bag', `<p class="item-count">${count} ${count === 1 ? 'item' : 'items'}</p>
    <ul class="cart-list">${cart.items.map(cartLine).join('')}</ul>`, footer, 'bag');
}

async function quantity(id, n, control) {
  const oldPosition = cart.items.findIndex(i => i.product_id === id);
  cart = await api('cart/' + id, 'PUT', {quantity: n});
  sessionStorage.removeItem('checkout');
  badge();
  if (!bag()) return;
  $('panelStatus').textContent = n ? `Quantity ${n}. Subtotal ${money(cart.total_paise)}.` : 'Item removed.';
  const row = $('panelBody').querySelector(`[data-product="${id}"]`)
    || $('panelBody').querySelectorAll('.cart-line')[Math.min(oldPosition, cart.items.length - 1)];
  if (control) {
    const target = row?.querySelector(`[data-adjust="${control}"]:enabled`)
      || row?.querySelector('button:enabled') || $('panelBody').querySelector('[data-continue]');
    target?.focus({preventScroll: true});
  }
}

$('products').onclick = event => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  const id = Number(button.dataset.add);
  action(() => protectedAction(() => quantity(id, (cart.items.find(i => i.product_id === id)?.quantity || 0) + 1)));
};

function orderCard(order) {
  const lines = order.items.map(line => `<li class="receipt-line">
    ${thumbnail(line)}<div><strong>${esc(line.name)}</strong><span>Qty ${line.quantity} · ${money(line.price_paise)} each</span></div>
    <b>${money(line.quantity * line.price_paise)}</b></li>`).join('');
  return `<article class="order-card"><div class="order-heading">
    <h3>Order #${order.id}</h3><span class="status">${esc(order.status)}</span></div>
    <ul>${lines}</ul><div class="order-total"><span>Order total</span><strong>${money(order.total_paise)}</strong></div></article>`;
}

async function account() {
  const orders = await api('orders');
  const lookingAt = orders.length ? orders.map(orderCard).join('') : emptyState('No orders yet', bagIcon);
  panel('Your orders', lookingAt, '<button class="signout" id="logout">Sign out</button>', 'orders');
}

async function checkout() {
  const id = sessionStorage.getItem('checkout') || crypto.randomUUID();
  sessionStorage.setItem('checkout', id);
  const submit = $('checkout');
  submit.textContent = 'Placing order…';
  let order;
  try {
    order = await api('orders', 'POST', {request_id: id});
  } finally {
    submit.textContent = 'Place demo order';
  }
  sessionStorage.removeItem('checkout');
  cart = {items: [], total_paise: 0};
  badge();
  const shown = panel('Order placed', `<div class="confirmation">
    <span class="state-icon" aria-hidden="true">✓</span><h3>Thank you for your order.</h3>
    <p>Demo checkout. No payment or delivery.</p></div>${orderCard(order)}`,
    `<div class="drawer-actions"><button class="primary" id="history">View my orders</button>${continueButton}</div>`, 'confirmation');
  if (!shown) tell(`Order #${order.id} placed.`);
  products = await api('products');
  render();
}

$('panel').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-continue')) return closePanel();
  if (button.id === 'checkout') return action(checkout);
  if (button.id === 'history') return action(account);
  if (button.id === 'logout') {
    if (busy) return;
    logout();
    return closePanel();
  }
  const control = button.dataset.adjust;
  if (!control) return;
  const id = Number(button.closest('[data-product]').dataset.product);
  const line = cart.items.find(i => i.product_id === id);
  const delta = control === 'plus' ? 1 : -1;
  action(() => quantity(id, control === 'remove' ? 0 : line.quantity + delta, control));
});

$('bag').onclick = () => action(() => protectedAction(async () => {
  cart = await api('cart');
  badge();
  bag();
}));
$('account').onclick = () => action(() => protectedAction(account));
action(async () => {
  products = await api('products');
  render();
  badge();
  if (token) {
    cart = await api('cart');
    badge();
  }
});
