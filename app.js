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
function openAuth(mode = "signin") {
  setAuthMode(mode);
  authModal.classList.add("open");
  authModal.setAttribute("aria-hidden", "false");
}
function closeAuth() {
  authModal.classList.remove("open");
  authModal.setAttribute("aria-hidden", "true");
}
accountButton.addEventListener("click", async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) { openAuth("signin"); return; }
  const { data: isAdmin, error: roleError } = await supabase.rpc("is_admin");
  if (!roleError && isAdmin === true) {
    window.location.href = "admin.html";
    return;
  }
  const choice = window.confirm("You are signed in as " + user.email + ". Choose OK to sign out, or Cancel to continue shopping.");
  if (choice) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) window.alert(signOutError.message);
  }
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

const products = [
  {id:1,name:"The Form Shirt",category:"Clothing",price:28500,image:"https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=700&q=80"},
  {id:2,name:"Everyday Structure",category:"Clothing",price:42000,image:"https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=700&q=80"},
  {id:3,name:"The Essential Tote",category:"Accessories",price:19500,image:"https://images.unsplash.com/photo-1590870488-2ee3c3d5c1a3?auto=format&fit=crop&w=700&q=80"},
  {id:4,name:"Quiet Statement",category:"Accessories",price:16000,image:"https://images.unsplash.com/photo-1509695507497-903c140c43b0?auto=format&fit=crop&w=700&q=80"}
];
let cart = JSON.parse(localStorage.getItem("ghostline-cart") || "[]");
const money = value => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format(value);
const grid = document.getElementById("productGrid");
function renderProducts(category="All"){
  grid.innerHTML = products.filter(p=>category==="All"||p.category===category).map(p=>`<article class="product-card"><div class="product-image"><img src="${p.image}" alt="${p.name}" loading="lazy"></div><div class="product-info"><div><h3>${p.name}</h3><p>${money(p.price)}</p></div><button class="add-button" data-add="${p.id}">Add to bag +</button></div></article>`).join("");
}
function saveCart(){localStorage.setItem("ghostline-cart",JSON.stringify(cart));renderCart()}
function renderCart(){
  document.getElementById("cartCount").textContent=cart.reduce((n,i)=>n+i.quantity,0);
  document.getElementById("cartSubtotal").textContent=money(cart.reduce((n,i)=>n+i.price*i.quantity,0));
  document.getElementById("cartItems").innerHTML=cart.length?cart.map(i=>`<div class="cart-row"><div><strong>${i.name}</strong><p>${money(i.price)} × ${i.quantity}</p></div><button data-remove="${i.id}">Remove</button></div>`).join(""):"<p>Your bag is waiting for something special.</p>";
}
grid.addEventListener("click",e=>{const id=Number(e.target.dataset.add);if(!id)return;const p=products.find(x=>x.id===id);const found=cart.find(x=>x.id===id);found?found.quantity++:cart.push({...p,quantity:1});saveCart();openCart()});
document.getElementById("cartItems").addEventListener("click",e=>{const id=Number(e.target.dataset.remove);if(!id)return;cart=cart.filter(i=>i.id!==id);saveCart()});
document.getElementById("filters").addEventListener("click",e=>{if(!e.target.dataset.category)return;document.querySelectorAll(".filter").forEach(b=>b.classList.toggle("active",b===e.target));renderProducts(e.target.dataset.category)});
const drawer=document.getElementById("cartDrawer"),overlay=document.getElementById("overlay");
function openCart(){drawer.classList.add("open");overlay.classList.add("show");drawer.setAttribute("aria-hidden","false")}
function closeCart(){drawer.classList.remove("open");overlay.classList.remove("show");drawer.setAttribute("aria-hidden","true")}
document.getElementById("cartButton").addEventListener("click",openCart);
document.getElementById("closeCart").addEventListener("click",closeCart);
overlay.addEventListener("click",closeCart);
document.getElementById("checkoutButton").addEventListener("click",()=>alert("Checkout will be connected when we set up the secure store backend."));
document.getElementById("newsletterForm").addEventListener("submit",e=>{e.preventDefault();document.getElementById("newsletterMessage").textContent="Thank you for joining the Ghostline list.";e.target.reset()});
document.getElementById("menuToggle").addEventListener("click",()=>document.getElementById("mainNav").classList.toggle("open"));
document.querySelectorAll("#mainNav a").forEach(a=>a.addEventListener("click",()=>document.getElementById("mainNav").classList.remove("open")));
document.getElementById("year").textContent=new Date().getFullYear();
renderProducts();renderCart();