const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n/100);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let products=[], filter='All', cart={items:[],total_paise:0}, token=sessionStorage.getItem('token'), pending=null;
let busy=false, timer;
function tell(message){
  clearTimeout(timer);
  if($('panel').open){let error=$('message'); if(!error){error=document.createElement('p');error.id='message';error.className='error';error.role='alert';$('panelBody').prepend(error);}error.textContent=message;return;}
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
async function action(fn){if(busy)return;busy=true;try{await fn();}catch(e){tell(e.message);}finally{busy=false;}}
function panel(title,html){$('panelTitle').textContent=title;$('panelBody').innerHTML=html;if(!$('panel').open)$('panel').showModal();}
$('close').onclick=()=>$('panel').close();
$('panel').addEventListener('close',()=>{pending=null;});
function badge(){$('account').textContent=token?'Account':'Sign in';$('bag').textContent='Bag ('+cart.items.reduce((s,i)=>s+i.quantity,0)+')';}
function logout(){token=null;sessionStorage.removeItem('token');sessionStorage.removeItem('checkout');cart={items:[],total_paise:0};badge();}
function authForm(newUser){
  panel(newUser?'Create an account':'Sign in', '<form id="auth"><label>Email<input type="email" name="email" required autocomplete="email"></label><label>Password<input type="password" name="password" minlength="8" maxlength="128" required autocomplete="'+(newUser?'new-password':'current-password')+'"></label><div class="actions"><button class="primary">'+(newUser?'Create account':'Sign in')+'</button><button type="button" id="toggle">'+(newUser?'Already registered?':'Create account')+'</button></div></form>');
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
async function quantity(id,n){cart=await api('cart/'+id,'PUT',{quantity:n});sessionStorage.removeItem('checkout');badge();bag();}
$('products').onclick=e=>{const b=e.target.closest('[data-add]');if(b)action(()=>protectedAction(()=>{const id=Number(b.dataset.add);return quantity(id,(cart.items.find(i=>i.product_id===id)?.quantity||0)+1);}));};
function bag(){
  panel('Your bag',cart.items.length?cart.items.map(i=>'<div class="line"><span>'+esc(i.name)+'<br><small>'+money(i.price_paise)+'</small></span><span><button aria-label="Decrease quantity" data-id="'+i.product_id+'" data-n="'+(i.quantity-1)+'">−</button> '+i.quantity+' <button aria-label="Increase quantity" data-id="'+i.product_id+'" data-n="'+(i.quantity+1)+'">+</button></span></div>').join('')+'<p class="line"><b>Total</b><b>'+money(cart.total_paise)+'</b></p><p class="muted">Demo checkout. No payment or delivery.</p><button class="primary" id="checkout">Place demo order</button>':'<p>Your bag is empty.</p>');
  $('panelBody').querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>action(()=>quantity(Number(b.dataset.id),Number(b.dataset.n))));
  if($('checkout'))$('checkout').onclick=()=>action(async()=>{
    let id=sessionStorage.getItem('checkout')||crypto.randomUUID();sessionStorage.setItem('checkout',id);
    const o=await api('orders','POST',{request_id:id});sessionStorage.removeItem('checkout');cart=await api('cart');badge();products=await api('products');render();
    panel('Order placed','<p>Order #'+o.id+' · '+money(o.total_paise)+'</p><button id="history">View my orders</button>');$('history').onclick=()=>action(account);
  });
}
async function account(){
  const orders=await api('orders');panel('Your orders',(orders.length?orders.map(o=>'<section><div class="line"><b>Order #'+o.id+'</b><span>'+esc(o.status)+' · '+money(o.total_paise)+'</span></div><p>'+o.items.map(i=>esc(i.name)+' × '+i.quantity).join(', ')+'</p></section>').join(''):'<p>No orders yet.</p>')+'<button id="logout">Sign out</button>');
  $('logout').onclick=()=>{logout();$('panel').close();};
}
$('bag').onclick=()=>action(()=>protectedAction(async()=>{cart=await api('cart');badge();bag();}));
$('account').onclick=()=>action(()=>protectedAction(account));
action(async()=>{products=await api('products');render();badge();if(token){cart=await api('cart');badge();}});
