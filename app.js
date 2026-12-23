import { supabase } from "./supabase.js";

// Confirm the browser client can reach the Ghostline Supabase project.
supabase.auth.getSession().then(({ error }) => {
  if (error) console.error("Ghostline Supabase connection check failed:", error.message);
  else console.info("Ghostline Supabase client initialized.");
});

// Customer authentication: passwords are managed by Supabase Auth, never by this site.
const authModal = document.getElementById("authModal");
const authForm = document.getElementById("authForm");
const authMessage = document.getElementById("authMessage");
const authName = document.getElementById("authName");
const authNameLabel = document.getElementById("authNameLabel");
const authPassword = document.getElementById("authPassword");
const authSubmit = document.getElementById("authSubmit");
const accountButton = document.getElementById("accountButton");
let authMode = "signin";

function setAuthMode(mode) {
  authMode = mode;
  const signingUp = mode === "signup";
  authName.hidden = !signingUp;
  authNameLabel.hidden = !signingUp;
  authName.required = signingUp;
  authPassword.autocomplete = signingUp ? "new-password" : "current-password";
  authPassword.minLength = signingUp ? 8 : 1;
  authSubmit.textContent = signingUp ? "Create account" : "Sign in";
  document.getElementById("authTitle").textContent = signingUp ? "Join Ghostline." : "Welcome back.";
  document.querySelectorAll("[data-auth-mode]").forEach(button => button.classList.toggle("active", button.dataset.authMode === mode));
  authMessage.textContent = "";
}
let authReturnFocus = null;
function openAuth(mode = "signin") {
  authReturnFocus = document.activeElement;
  setAuthMode(mode);
  authModal.classList.add("open");
  authModal.setAttribute("aria-hidden", "false");
  authForm.elements.email?.focus();
}
if (new URLSearchParams(window.location.search).get("signin") === "1") openAuth("signin");
function closeAuth() {
  authModal.classList.remove("open");
  authModal.setAttribute("aria-hidden", "true");
  if (authReturnFocus?.isConnected) authReturnFocus.focus();
  authReturnFocus = null;
}
accountButton.addEventListener("click", async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) { openAuth("signin"); return; }
  const { data: isAdmin, error: roleError } = await supabase.rpc("is_admin");
  if (!roleError && isAdmin === true) {
    window.location.href = "admin.html";
    return;
  }
  window.location.href = "customer-orders.html";
});
document.getElementById("closeAuth").addEventListener("click", closeAuth);
authModal.addEventListener("click", event => { if (event.target === authModal) closeAuth(); });
document.querySelectorAll("[data-auth-mode]").forEach(button => button.addEventListener("click", () => setAuthMode(button.dataset.authMode)));
authForm.addEventListener("submit", async event => {
  event.preventDefault();
  authSubmit.disabled = true;
  authMessage.textContent = authMode === "signup" ? "Creating your account…" : "Signing you in…";
  const email = authForm.elements.email.value.trim();
  const password = authForm.elements.password.value;
  let result;
  if (authMode === "signup") {
    result = await supabase.auth.signUp({
      email, password,
      options: {
        data: { full_name: authForm.elements.full_name.value.trim() },
        emailRedirectTo: window.location.origin + window.location.pathname
      }
    });
  } else {
    result = await supabase.auth.signInWithPassword({ email, password });
  }
  authSubmit.disabled = false;
  if (result.error) {
    authMessage.textContent = result.error.message;
    return;
  }
  if (authMode === "signup" && !result.data.session) {
    authMessage.textContent = "Your account has been created. Please check your email and confirm your address before signing in.";
    authForm.reset();
    return;
  }
  authMessage.textContent = "You're signed in. Welcome to Ghostline Fashions.";
  accountButton.textContent = "My account · " + (result.data.user?.email || "Signed in");
  setTimeout(closeAuth, 1100);
});
supabase.auth.onAuthStateChange((_event, session) => {
  accountButton.textContent = session?.user?.email ? "My account · " + session.user.email : "My account";
});

const sampleImages = {
  "Men's Jalabia": "https://www.habeebat.com/wp-content/uploads/2022/12/Bayan-1.jpg",
  "Women's Jalabia": "https://images.boksha.com/uploads/products/73368/images/cropped/1710506437_846.jpg"
};
let products = [];
let categories = [];
let activeCategory = "All";
let searchTerm = "";
let productSort = "featured";
let savedOnly = false;
let savedProducts = new Set(JSON.parse(localStorage.getItem("ghostline-saved-products") || "[]").map(String));
let productDetailReturnFocus = null;

let cart = JSON.parse(localStorage.getItem("ghostline-cart") || "[]");
const money = value => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format(value);
const grid = document.getElementById("productGrid");
const usdApprox = ngn => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(ngn * 0.00072);
function renderFilters(){
  const filters = document.getElementById("filters");
  filters.innerHTML = `<button class="filter active" data-category="All" aria-pressed="true">All pieces</button>` + categories.map(c => `<button class="filter" data-category="${c.id}" aria-pressed="false">${c.name}</button>`).join("");
}
function optionPrice(product, option){const match=(product.variant_prices||[]).find(v=>v.label===option);return match?Number(match.price_ngn):Number(product.price_ngn)}
function colourImage(product,colour){if(!product||!colour)return product?.image_url||"";const mapped=product.colour_images?.[colour];if(mapped)return mapped;const index=(product.colours||[]).indexOf(colour);if(index<=0)return product.image_url||"";return (product.gallery_urls||[])[index-1]||product.image_url||""}
function showPrice(target,price){target.innerHTML=`${money(price)} <small>Approx. ${usdApprox(price)} USD</small>`}
function openProductDetails(productId){
  productDetailReturnFocus=document.activeElement;
  const p=products.find(item=>String(item.id)===String(productId));if(!p)return;
  const category=categories.find(c=>c.id===p.category_id)?.name||"Ghostline collection";const image=p.image_url||sampleImages[p.name]||"";const content=document.getElementById("productDetailContent");
  const sizes=p.sizes||[],colours=p.colours||[],gallery=p.gallery_urls||[];
  const detailImages=[...new Set([image,...gallery,...Object.values(p.colour_images||{})].filter(Boolean))];
  const relatedProducts=products.filter(item=>String(item.id)!==String(p.id)&&item.category_id===p.category_id&&Number(item.stock_quantity)>0).slice(0,3);
  const relatedMarkup=relatedProducts.length?`<section class="related-products" aria-label="You may also like"><p class="eyebrow">COMPLETE THE EDIT</p><h3>You may also like</h3><div class="related-product-grid">${relatedProducts.map(item=>`<button type="button" class="related-product" data-related-product="${item.id}"><img src="${item.image_url||sampleImages[item.name]||""}" alt="" loading="lazy"><span>${item.name}</span><strong>${money(item.price_ngn)}</strong></button>`).join("")}</div></section>`:"";
  content.innerHTML=`<div class="detail-layout"><div class="detail-gallery"><div class="detail-image"><img id="detailProductImage" src="${image}" alt="${p.name}"></div>${detailImages.length>1?`<div class="detail-thumbnails" aria-label="More product photos">${detailImages.map((src,index)=>`<button type="button" class="detail-thumbnail ${index===0?"active":""}" data-detail-image="${src}" aria-label="View product photo ${index+1}" aria-pressed="${index===0}"><img src="${src}" alt=""></button>`).join("")}</div>`:""}</div><div class="detail-copy"><p class="eyebrow">${category}</p><h2 id="detailName">${p.name}</h2><p class="detail-price" id="detailPrice">${money(p.price_ngn)} <small>Approx. ${usdApprox(p.price_ngn)} USD</small></p><p class="detail-description">${p.description||"A considered piece from Ghostline Fashions. Thoughtfully selected to bring timeless style to your wardrobe."}</p>${sizes.length?`<div class="detail-choice"><label for="detailSize">Choose size / option</label><select id="detailSize"><option value="">Select an option</option>${sizes.map(v=>`<option value="${v}">${v}</option>`).join("")}</select></div>`:""}${colours.length?`<div class="detail-choice"><label for="detailColour">Choose colour</label><select id="detailColour"><option value="">Select a colour</option>${colours.map(v=>`<option value="${v}">${v}</option>`).join("")}</select></div>`:""}<p class="detail-stock">${Number(p.stock_quantity)<=0?"Currently out of stock":Number(p.stock_quantity)<=3?`Only ${Number(p.stock_quantity)} left in stock`:"In stock"}</p><button class="button button-dark detail-add" id="detailAddToBag" data-detail-add="${p.id}" ${Number(p.stock_quantity)<=0?"disabled":""}>Add to bag +</button></div></div>${relatedMarkup}`;
  const modal = document.getElementById("productDetailModal");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden","false");
  document.getElementById("closeProductDetail")?.focus();
}
function closeProductDetails(){
  const modal=document.getElementById("productDetailModal");
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden","true");
  if(productDetailReturnFocus?.isConnected)productDetailReturnFocus.focus();
  productDetailReturnFocus=null;
}
function addProductToBag(product,size,colour){
  if((product.sizes||[]).length&&!size){window.alert("Please choose an option first.");return false;}
  if((product.colours||[]).length&&!colour){window.alert("Please choose a colour first.");return false;}
  const selectedPrice=optionPrice(product,size);const key=[String(product.id),size||"",colour||""].join("|");
  const found=cart.find(item=>item.cartKey===key);
  const currentQuantity=cart.filter(item=>String(item.id)===String(product.id)).reduce((total,item)=>total+Number(item.quantity||0),0);
  if(currentQuantity>=Number(product.stock_quantity)){window.alert("Sorry, the available stock for this product is already in your bag.");return false;}
  if(found)found.quantity++;
  else cart.push({...product,size:size||null,colour:colour||null,price:selectedPrice,cartKey:key,quantity:1});
  saveCart();
  closeProductDetails();
  openCart();
  return true;
}
function renderProducts(){
  const term = searchTerm.trim().toLocaleLowerCase();
  const shown = products.filter(p => {
    const category = categories.find(c => c.id === p.category_id);
    const matchesCategory = activeCategory === "All" || p.category_id === activeCategory;
    const searchable = [p.name, p.description, category?.name, ...(p.colours||[]), ...(p.sizes||[])].filter(Boolean).join(" ").toLocaleLowerCase();
    return matchesCategory && (!term || searchable.includes(term)) && (!savedOnly || savedProducts.has(String(p.id)));
  });
  if(productSort==="price-low")shown.sort((a,b)=>Number(a.price_ngn)-Number(b.price_ngn));
  else if(productSort==="price-high")shown.sort((a,b)=>Number(b.price_ngn)-Number(a.price_ngn));
  else if(productSort==="name")shown.sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  const count=document.getElementById("resultsCount");
  if(count)count.textContent=savedOnly?`Showing ${shown.length} saved ${shown.length===1?"piece":"pieces"}`:shown.length===products.length?`Showing all ${shown.length} ${shown.length===1?"piece":"pieces"}`:`Showing ${shown.length} of ${products.length} ${products.length===1?"piece":"pieces"}`;
  const clearButton=document.getElementById("clearAllProductFilters");
  if(clearButton)clearButton.hidden=!(activeCategory!=="All"||Boolean(term)||savedOnly||productSort!=="featured");
  const savedButton=document.getElementById("savedOnlyButton");if(savedButton){savedButton.textContent=`${savedOnly?"♥":"♡"} Saved pieces (${savedProducts.size})`;savedButton.setAttribute("aria-pressed",String(savedOnly));}
  grid.innerHTML=shown.map(p=>`<article class="product-card"><div class="product-image" data-details="${p.id}" role="button" tabindex="0" aria-label="View ${p.name} details"><img data-product-image="${p.id}" src="${p.image_url||sampleImages[p.name]||""}" alt="${p.name}" loading="lazy"></div><div class="product-info"><div><h3>${p.name}</h3><button class="detail-link" type="button" data-details="${p.id}">View details</button><p data-price-for="${p.id}">${money(p.price_ngn)} <small style="display:block;color:#777">Approx. ${usdApprox(p.price_ngn)} USD</small></p><p class="product-variant-summary">${(p.sizes||[]).length?`${p.sizes.length} sizes`:""}${(p.sizes||[]).length&&(p.colours||[]).length?" · ":""}${(p.colours||[]).length?`${p.colours.length} colours`:""}</p></div><p class="product-stock">${Number(p.stock_quantity)<=0?"Currently out of stock":Number(p.stock_quantity)<=3?`Only ${Number(p.stock_quantity)} left`:"Available now"}</p></div><button type="button" class="save-product" data-save="${p.id}" aria-pressed="${savedProducts.has(String(p.id))}" aria-label="${savedProducts.has(String(p.id))?"Remove":"Save"} ${p.name}">${savedProducts.has(String(p.id))?"♥ Saved":"♡ Save"}</button><div class="product-options">${(p.sizes||[]).length?`<label>Size / option<select data-size-for="${p.id}"><option value="">Choose option</option>${p.sizes.map(v=>`<option value="${v}">${v}</option>`).join("")}</select></label>`:""}${(p.colours||[]).length?`<label>Colour<select data-colour-for="${p.id}"><option value="">Choose colour</option>${p.colours.map(v=>`<option value="${v}">${v}</option>`).join("")}</select></label>`:""}</div><button class="add-button product-add" data-add="${p.id}" ${Number(p.stock_quantity)<=0?"disabled":""}>${Number(p.stock_quantity)<=0?"Currently out of stock":"Add to bag +"}</button></article>`).join("")||`<div class="empty-results"><p>No pieces found for that search.</p><button type="button" class="button button-dark" id="clearProductFilters">Clear search and filters</button></div>`;
}
async function loadStoreProducts(){
  grid.setAttribute("aria-busy","true");
  grid.innerHTML='<p class="collection-status" role="status">Curating the collection for you…</p>';
  const [{data:categoryData,error:categoryError},{data,error}]=await Promise.all([
    supabase.from("categories").select("id,name,slug").order("name"),
    supabase.from("products").select("id,name,description,price_ngn,image_url,gallery_urls,colour_images,category_id,stock_quantity,is_active,sizes,colours,variant_prices").eq("is_active",true).order("created_at",{ascending:false})
  ]);
  if(categoryError){console.error("Could not load store categories:",categoryError.message)}
  categories=categoryData||[];
  renderFilters();
  if(error){console.error("Could not load store products:",error.message);grid.removeAttribute("aria-busy");grid.innerHTML='<p class="collection-status" role="status">Our collection is temporarily unavailable. Please refresh shortly.</p>';return}
  products=(data||[]).map(p=>({...p,price_ngn:Number(p.price_ngn),price:Number(p.price_ngn),image:p.image_url||sampleImages[p.name]}));
  renderProducts();
  grid.removeAttribute("aria-busy");
}
const deliveryFeesByState = {
  Kaduna:3000, Kano:5000, Katsina:6000, Zamfara:6000, Sokoto:7000, Kebbi:7000,
  Jigawa:6000, Bauchi:6000, Gombe:7000, Yobe:8000, Borno:9000, Plateau:5000,
  Nasarawa:5000, Niger:5000, "FCT":5000, Adamawa:9000, Taraba:9000, Benue:7000,
  Kogi:7000, Kwara:8000, Oyo:9000, Osun:9000, Ekiti:10000, Ondo:10000,
  Ogun:11000, Lagos:12000, Edo:11000, Delta:12000, Anambra:12000, Enugu:12000,
  Ebonyi:12000, Abia:13000, Imo:13000, Rivers:14000, "Akwa Ibom":14000,
  "Cross River":14000, Bayelsa:14000
};
function getDeliveryFee(state){
  const key=String(state||"").trim().toLowerCase().replace(/[^a-z]/g,"").replace(/state$/,"");
  const match=Object.entries(deliveryFeesByState).find(([name])=>name.toLowerCase().replace(/[^a-z]/g,"")===key || (name==="FCT"&&["abuja","fctabuja","federalcapitalterritory"].includes(key)));
  return match ? match[1] : null;
}
function normalizeDeliveryState(state){
  const raw=String(state||"").trim();
  const key=raw.toLowerCase().replace(/[^a-z]/g,"");
  if(["abuja","fct","fctabuja","federalcapitalterritory"].includes(key)) return "FCT";
  return raw.replace(/\s+state$/i,"").trim();
}
function renderCheckoutSummary(stateValue=""){
  const summary=document.getElementById("checkoutSummary");
  const subtotal=cart.reduce((sum,item)=>sum+Number(item.price||0)*Number(item.quantity||0),0);
  const country=document.getElementById("checkoutForm").elements.country.value.trim().toLowerCase();
  const hasChargeableProduct=cart.some(item=>item.slug!=="stylish-fashion-hair-scrunchie-1798040241702" && item.name!=="Stylish Fashion Hair Scrunchie");
  const standardFee=country==="nigeria" ? getDeliveryFee(stateValue) : null;
  const fee=standardFee===null ? null : (hasChargeableProduct ? standardFee : 0);
  const deliveryText=fee===null ? "Enter a valid Nigerian state or FCT" : (fee===0 ? "Free" : money(fee));
  const totalText=fee===null ? "Calculated after state" : money(subtotal+fee);
  const deliveryNote=fee===0 ? "Free delivery applies to the Stylish Fashion Hair Scrunchie." : "The scrunchie itself is delivery-free; other products in the bag retain normal state-based delivery charges.";
  summary.innerHTML=`<div class="checkout-summary-heading"><h3>Order summary</h3><span>${cart.reduce((n,item)=>n+Number(item.quantity||0),0)} ${cart.reduce((n,item)=>n+Number(item.quantity||0),0)===1?"item":"items"}</span></div><div class="checkout-items">${cart.map(item=>`<div class="checkout-line"><div class="checkout-item-copy"><strong>${item.name}</strong><span>${[item.size,item.colour].filter(Boolean).join(" · ")||"Standard option"} · Qty ${item.quantity}</span></div><strong class="checkout-item-price">${money(Number(item.price||0)*Number(item.quantity||0))}</strong></div>`).join("")}</div><div class="checkout-total"><span>Items subtotal</span><strong>${money(subtotal)}</strong></div><div class="checkout-total"><span>Delivery${fee===null?"":" · "+String(stateValue).trim()}</span><strong>${deliveryText}</strong></div><div class="checkout-total checkout-grand-total"><span>Total to pay</span><strong>${totalText}</strong></div><small class="checkout-delivery-note">${deliveryNote}</small>`;
}
let checkoutReturnFocus = null;
async function openCheckout(){
  if(!cart.length){window.alert("Your shopping bag is empty.");return;}
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user){closeCart();openAuth("signin");authMessage.textContent="Please sign in to continue to checkout. Your bag will be saved.";return;}
  closeCart();
  checkoutReturnFocus = document.getElementById("cartButton");
  const checkoutForm = document.getElementById("checkoutForm");
  const savedAddress = user.user_metadata?.shipping_address || {};
  const checkoutValues = {
    full_name: user.user_metadata?.full_name || "",
    phone: user.user_metadata?.phone || "",
    address_line1: savedAddress.address_line1 || "",
    address_line2: savedAddress.address_line2 || "",
    city: savedAddress.city || "",
    state: savedAddress.state || "",
    postal_code: savedAddress.postal_code || "",
    country: savedAddress.country || "Nigeria"
  };
  Object.entries(checkoutValues).forEach(([name, value]) => {
    if (checkoutForm.elements[name]) checkoutForm.elements[name].value = value;
  });
  renderCheckoutSummary(checkoutForm.elements.state.value);
  document.getElementById("checkoutFormWrap").hidden=false;
  document.getElementById("checkoutSuccess").hidden=true;
  document.getElementById("checkoutMessage").textContent="";
  const modal=document.getElementById("checkoutModal");
  modal.classList.add("open");modal.setAttribute("aria-hidden","false");
  checkoutForm.elements.full_name?.focus();
}
function closeCheckout(){
  const modal=document.getElementById("checkoutModal");
  modal.classList.remove("open");modal.setAttribute("aria-hidden","true");
  if (checkoutReturnFocus?.isConnected) checkoutReturnFocus.focus();
  checkoutReturnFocus = null;
}
document.getElementById("closeCheckout").addEventListener("click",closeCheckout);
document.getElementById("finishCheckout").addEventListener("click",closeCheckout);
document.getElementById("checkoutModal").addEventListener("click",e=>{if(e.target.id==="checkoutModal")closeCheckout();});
document.getElementById("checkoutForm").elements.state.addEventListener("input",e=>renderCheckoutSummary(e.currentTarget.value));
document.getElementById("checkoutForm").elements.country.addEventListener("input",()=>renderCheckoutSummary(document.getElementById("checkoutForm").elements.state.value));
async function startCheckoutPayment(orderId,provider){
  window.ghostlinePendingOrderId=orderId;
  const status=document.getElementById("checkoutPaymentStatus");
  const actions=document.getElementById("checkoutPaymentActions");
  const buttons=[...actions.querySelectorAll("button")];
  buttons.forEach(button=>button.disabled=true);
  status.textContent="Connecting securely to "+(provider==="paystack"?"Paystack":"Flutterwave")+"…";
  actions.hidden=true;
  const functionName=provider==="paystack"?"paystack-initialize":"flutterwave-initialize";
  const {data:payment,error}=await supabase.functions.invoke(functionName,{body:{order_id:orderId}});
  const paymentUrl=provider==="paystack"?payment?.authorization_url:payment?.link;
  if(error||!paymentUrl){
    status.textContent="Your order is saved, but "+(provider==="paystack"?"Paystack":"Flutterwave")+" could not start payment. Your order remains unpaid. If no payment page opened, you can try the other provider below. Please do not pay twice.";
    actions.hidden=false;
    buttons.forEach(button=>button.disabled=false);
    return;
  }
  status.textContent="Opening secure payment…";
  cart=[];saveCart();
  window.location.assign(paymentUrl);
}
document.getElementById("checkoutForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget, submit=document.getElementById("checkoutSubmit"), message=document.getElementById("checkoutMessage");
  if(!cart.length){message.textContent="Your bag is empty. Add an available item before checking out.";return;}
  submit.disabled=true;submit.textContent="Submitting order…";message.textContent="Checking product availability and saving your order…";
  const data=new FormData(form);
  const shipping={full_name:String(data.get("full_name")||"").trim(),phone:String(data.get("phone")||"").trim(),address_line1:String(data.get("address_line1")||"").trim(),address_line2:String(data.get("address_line2")||"").trim(),city:String(data.get("city")||"").trim(),state:normalizeDeliveryState(data.get("state")),postal_code:String(data.get("postal_code")||"").trim(),country:String(data.get("country")||"Nigeria").trim()};
  const items=cart.map(item=>({product_id:String(item.id),size:item.size||null,colour:item.colour||null,quantity:Number(item.quantity)}));
  const {data:order,error}=await supabase.rpc("create_customer_order",{p_payload:{shipping,items}});
  submit.disabled=false;submit.textContent="Continue to payment";
  if(error){message.textContent=error.message||"We could not submit your order. Please review your bag and try again.";return;}
  document.getElementById("checkoutFormWrap").hidden=true;
  document.getElementById("checkoutSuccessText").textContent="Your order reference is "+order.order_number+". Total: "+money(Number(order.total_ngn))+".";
  document.getElementById("checkoutSuccess").hidden=false;
  message.textContent="";
  await startCheckoutPayment(order.order_id,form.elements.payment_provider.value||"flutterwave");
});
document.getElementById("retryFlutterwavePayment").addEventListener("click",()=>startCheckoutPayment(window.ghostlinePendingOrderId,"flutterwave"));
document.getElementById("retryPaystackPayment").addEventListener("click",()=>startCheckoutPayment(window.ghostlinePendingOrderId,"paystack"));
function saveCart(){localStorage.setItem("ghostline-cart",JSON.stringify(cart));renderCart()}
function renderCart(){
  const count=cart.reduce((n,i)=>n+Number(i.quantity||0),0);
  const subtotal=cart.reduce((n,i)=>n+Number(i.price||0)*Number(i.quantity||0),0);
  document.getElementById("cartCount").textContent=count;
  document.getElementById("cartSubtotal").textContent=money(subtotal);
  document.getElementById("cartItems").innerHTML=cart.length?cart.map(i=>`<article class="cart-row"><div class="cart-row-main"><strong>${i.name}</strong><p>${[i.size,i.colour].filter(Boolean).join(" · ")||"Standard option"}</p><p class="cart-unit-price">${money(i.price)} each</p><div class="cart-quantity" aria-label="Quantity controls"><button type="button" data-quantity="-1" data-cart-key="${i.cartKey||i.id}" aria-label="Decrease quantity">−</button><span>${i.quantity}</span><button type="button" data-quantity="1" data-cart-key="${i.cartKey||i.id}" aria-label="Increase quantity" ${Number(i.quantity)>=Number(i.stock_quantity)?"disabled":""}>+</button></div></div><div class="cart-row-side"><strong>${money(Number(i.price)*Number(i.quantity))}</strong><button class="cart-remove" type="button" data-remove="${i.cartKey||i.id}">Remove</button></div></article>`).join(""):`<div class="cart-empty"><p>Your bag is waiting for something special.</p><span>Explore the collection and add a piece you love.</span><button type="button" class="cart-empty-shop" data-cart-shop>Explore the collection <span>↗</span></button></div>`;
}
grid.addEventListener("change",e=>{const colourId=e.target.dataset.colourFor;if(colourId){const product=products.find(x=>String(x.id)===colourId);const next=colourImage(product,e.target.value);const img=grid.querySelector(`[data-product-image="${colourId}"]`);if(img&&next)img.src=next;}const id=e.target.dataset.sizeFor;if(!id)return;const p=products.find(x=>String(x.id)===id);const display=grid.querySelector(`[data-price-for="${id}"]`);if(p&&display)showPrice(display,optionPrice(p,e.target.value))});
grid.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches(".product-image[data-details]")){e.preventDefault();openProductDetails(e.target.dataset.details);}});
grid.addEventListener("click",e=>{
  const saveButton=e.target.closest("[data-save]");
  if(saveButton){const id=String(saveButton.dataset.save);if(savedProducts.has(id))savedProducts.delete(id);else savedProducts.add(id);localStorage.setItem("ghostline-saved-products",JSON.stringify([...savedProducts]));renderProducts();return;}
  if(e.target.id==="clearProductFilters"||e.target.id==="clearAllProductFilters"){clearProductFilters();return;}
  const detailId=e.target.closest("[data-details]")?.dataset.details;
  if(detailId){openProductDetails(detailId);return;}
  const id=e.target.dataset.add;
  if(!id)return;
  const p=products.find(x=>String(x.id)===id);
  if(!p||Number(p.stock_quantity)<=0)return;
  const size=grid.querySelector(`[data-size-for="${id}"]`)?.value;
  const colour=grid.querySelector(`[data-colour-for="${id}"]`)?.value;
  addProductToBag(p,size,colour);
});
document.getElementById("productDetailContent").addEventListener("change",e=>{if(e.target.id==="detailColour"){const id=document.querySelector("[data-detail-add]")?.dataset.detailAdd;const p=products.find(x=>String(x.id)===String(id));if(p){const next=colourImage(p,e.target.value);const img=document.getElementById("detailProductImage");if(img&&next){img.src=next;img.alt=p.name+" - "+e.target.value;}document.querySelectorAll(".detail-thumbnail").forEach(button=>{const active=button.dataset.detailImage===next;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});}return;}if(e.target.id!=="detailSize")return;const id=document.querySelector("[data-detail-add]")?.dataset.detailAdd;const p=products.find(x=>String(x.id)===id);const display=document.getElementById("detailPrice");if(p&&display)showPrice(display,optionPrice(p,e.target.value))});
document.getElementById("closeProductDetail").addEventListener("click",closeProductDetails);
document.getElementById("productDetailModal").addEventListener("click",e=>{if(e.target.id==="productDetailModal")closeProductDetails();});
document.getElementById("productDetailContent").addEventListener("click",e=>{
  const related=e.target.closest("[data-related-product]");if(related){openProductDetails(related.dataset.relatedProduct);return;}
  const thumbnail=e.target.closest("[data-detail-image]");if(thumbnail){const img=document.getElementById("detailProductImage");if(img){img.src=thumbnail.dataset.detailImage;img.alt=(document.getElementById("detailName")?.textContent||"Product")+" photo";}document.querySelectorAll(".detail-thumbnail").forEach(button=>{const active=button===thumbnail;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});return;}
  const id=e.target.dataset.detailAdd;
  if(!id)return;
  const p=products.find(item=>String(item.id)===id);
  if(!p||Number(p.stock_quantity)<=0)return;
  addProductToBag(p,document.getElementById("detailSize")?.value||null,document.getElementById("detailColour")?.value||null);
});
document.getElementById("cartItems").addEventListener("click",e=>{
  if(e.target.closest("[data-cart-shop]")){closeCart();document.getElementById("new-arrivals")?.scrollIntoView({behavior:"smooth"});return;}
  const key=e.target.dataset.cartKey||e.target.dataset.remove;
  if(!key)return;
  const item=cart.find(i=>(i.cartKey||String(i.id))===key);
  if(!item)return;
  if(e.target.dataset.quantity){
    const change=Number(e.target.dataset.quantity);
    const next=Number(item.quantity)+change;
    const productQuantity=cart.filter(i=>String(i.id)===String(item.id)).reduce((total,i)=>total+Number(i.quantity||0),0);
    if(change>0&&productQuantity>=Number(item.stock_quantity)){window.alert("Sorry, the available stock for this product is already in your bag.");return;}
    if(next<=0)cart=cart.filter(i=>(i.cartKey||String(i.id))!==key);
    else item.quantity=next;
  }else if(e.target.dataset.remove){
    cart=cart.filter(i=>(i.cartKey||String(i.id))!==key);
  }else return;
  saveCart();
});
function clearProductFilters(){
  activeCategory="All";
  searchTerm="";
  savedOnly=false;
  productSort="featured";
  document.getElementById("productSearch").value="";
  document.getElementById("productSort").value="featured";
  document.querySelectorAll("#filters .filter").forEach(button=>{
    const active=button.dataset.category==="All";
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",String(active));
  });
  renderProducts();
}
document.getElementById("filters").addEventListener("click",e=>{
  if(!e.target.dataset.category)return;
  activeCategory = e.target.dataset.category;
  document.querySelectorAll(".filter").forEach(b=>{const active=b===e.target;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});
  renderProducts();
});
document.getElementById("productSearch").addEventListener("input",e=>{
  searchTerm = e.target.value;
  renderProducts();
});
document.getElementById("productSort").addEventListener("change",e=>{
  productSort=e.target.value;
  renderProducts();
});
document.getElementById("savedOnlyButton").addEventListener("click",()=>{savedOnly=!savedOnly;renderProducts();});
const drawer=document.getElementById("cartDrawer"),overlay=document.getElementById("overlay");
function openCart(){drawer.classList.add("open");overlay.classList.add("show");drawer.setAttribute("aria-hidden","false");document.getElementById("closeCart")?.focus()}
function closeCart(){if(!drawer.classList.contains("open"))return;drawer.classList.remove("open");overlay.classList.remove("show");drawer.setAttribute("aria-hidden","true");document.getElementById("cartButton")?.focus()}
document.getElementById("cartButton").addEventListener("click",openCart);
document.getElementById("closeCart").addEventListener("click",closeCart);
overlay.addEventListener("click",closeCart);
document.getElementById("checkoutButton").addEventListener("click",openCheckout);
document.getElementById("newsletterForm").addEventListener("submit",e=>{e.preventDefault();const email=document.getElementById("newsletterEmail").value.trim();if(!email)return;const subject=encodeURIComponent("Request to join Ghostline updates");const body=encodeURIComponent("Please add this email address to the Ghostline Fashions updates list:\n\n"+email);document.getElementById("newsletterMessage").textContent="Your email app should open so you can send your request.";window.location.href="mailto:ghostlinefashions@gmail.com?subject="+subject+"&body="+body;});
const menuToggle=document.getElementById("menuToggle"),mainNav=document.getElementById("mainNav");
function setMenuOpen(open){mainNav.classList.toggle("open",open);menuToggle.setAttribute("aria-expanded",String(open));menuToggle.setAttribute("aria-label",open?"Close menu":"Open menu");menuToggle.textContent=open?"×":"☰";}
menuToggle.addEventListener("click",()=>setMenuOpen(!mainNav.classList.contains("open")));
document.querySelectorAll("#mainNav a").forEach(a=>a.addEventListener("click",()=>setMenuOpen(false)));
document.addEventListener("pointerdown",event=>{if(mainNav.classList.contains("open")&&!mainNav.contains(event.target)&&!menuToggle.contains(event.target))setMenuOpen(false);});
document.addEventListener("keydown",event=>{
  const detail=document.getElementById("productDetailModal");
  const checkout=document.getElementById("checkoutModal");
  if(event.key==="Escape"){
    setMenuOpen(false);
    if(checkout?.classList.contains("open"))closeCheckout();
    else if(authModal.classList.contains("open"))closeAuth();
    else if(detail?.classList.contains("open"))closeProductDetails();
    else if(drawer.classList.contains("open"))closeCart();
    return;
  }
  if(event.key!=="Tab")return;
  const activeDialog=checkout?.classList.contains("open")?checkout:
    authModal.classList.contains("open")?authModal:
    detail?.classList.contains("open")?detail:
    drawer.classList.contains("open")?drawer:null;
  if(!activeDialog)return;
  const focusable=[...activeDialog.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.getClientRects().length);
  if(!focusable.length){event.preventDefault();return;}
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&(document.activeElement===first||!activeDialog.contains(document.activeElement))){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&(document.activeElement===last||!activeDialog.contains(document.activeElement))){event.preventDefault();first.focus();}
});
document.getElementById("year").textContent=new Date().getFullYear();
loadStoreProducts();renderCart();