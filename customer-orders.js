import { supabase } from "./supabase.js";

const money = value => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(value || 0));
const message = document.getElementById("ordersMessage");
const list = document.getElementById("ordersList");
const notificationsSection = document.getElementById("notificationsSection");
const notificationsList = document.getElementById("notificationsList");
let allOrders = [];
let allOrderItems = [];
let orderFilter = "all";
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
const dateLabel = value => new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const statusLabel = value => String(value || "pending").replace(/_/g, " ");
const progressIndex = status => ({ pending:0, paid:0, processing:1, shipped:2, delivered:3, cancelled:-1 })[String(status || "pending").toLowerCase()] ?? 0;

function renderNotifications(notifications) {
  if (!notificationsSection || !notificationsList) return;
  if (!notifications.length) {
    notificationsSection.hidden = true;
    return;
  }
  notificationsSection.hidden = false;
  notificationsList.innerHTML = notifications.map(item =>
    '<article class="order-notification"><div class="notification-mark">G</div><div class="notification-copy"><strong>' +
    escapeHtml(item.title) + '</strong><p>' + escapeHtml(item.message) +
    '</p><time>' + escapeHtml(dateLabel(item.created_at)) + '</time></div></article>'
  ).join("");
}

function stepIsCurrent(index, progress) { return index === progress; }

function renderOrders(orders, items) {
  const visibleOrders = orders.filter(order => {
    const status = String(order.status || "pending").toLowerCase();
    if (orderFilter === "delivered") return status === "delivered";
    if (orderFilter === "cancelled") return status === "cancelled";
    if (orderFilter === "progress") return status !== "delivered" && status !== "cancelled";
    return true;
  });
  document.querySelectorAll("[data-order-filter]").forEach(button => {
    const active = button.dataset.orderFilter === orderFilter;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (!orders.length) {
    message.hidden = true;
    list.innerHTML = '<div class="orders-empty"><h2>Your story with Ghostline starts here.</h2><p>You have not placed an order yet. Explore the collection and find something you love.</p><a href="index.html#new-arrivals">Explore the collection ↗</a></div>';
    return;
  }
  const grouped = items.reduce((all, item) => { (all[item.order_id] ||= []).push(item); return all; }, {});
  list.innerHTML = visibleOrders.length ? visibleOrders.map(order => {
    const status = String(order.status || "pending").toLowerCase();
    const payment = String(order.payment_status || "unpaid").toLowerCase();
    const progress = progressIndex(status);
    const lines = (grouped[order.id] || []).map(item => {
      const choices = [item.selected_size, item.selected_colour].filter(Boolean).join(" · ");
      return '<div class="customer-order-item"><div><strong>' + escapeHtml(item.product_name) + '</strong><br><span>' + escapeHtml(choices || "Standard") + ' × ' + Number(item.quantity) + '</span></div><strong>' + money(Number(item.unit_price_ngn) * Number(item.quantity)) + '</strong></div>';
    }).join("");
    const progressLabels = ["Order placed", "Processing", "Shipped", "Delivered"];
    const progressHtml = status === "cancelled"
      ? '<p class="order-cancelled-note">This order was cancelled. If you believe this is a mistake, please contact Ghostline Fashions.</p>'
      : '<div class="order-progress" role="img" aria-label="Order progress: ' + escapeHtml(progressLabels.map((label,index)=>index<=progress?label+" complete":label).join(", ")) + '">' + [0,1,2,3].map(step => '<span class="' + (step <= progress ? "done" : "") + '"></span>').join("") + '</div><div class="order-progress-labels">' + progressLabels.map((label,index)=>'<span class="' + (stepIsCurrent(index,progress) ? "current" : "") + '">' + label + '</span>').join("") + '</div>';
    const paymentNote = payment === "paid" ? "Payment confirmed." : payment === "failed" ? "Payment was not completed. Please contact us for help." : "Payment is not yet confirmed.";
    const paymentAction = payment !== "paid" && status !== "cancelled" ? '<div class="customer-payment-retry"><button type="button" class="customer-pay-button" data-pay-order="' + escapeHtml(order.id) + '">Continue to payment</button><p class="payment-retry-feedback" aria-live="polite"></p></div>' : "";
    const costBreakdown = order.subtotal_ngn != null
      ? '<div class="customer-order-costs"><div><span>Items subtotal</span><strong>' + money(order.subtotal_ngn) + '</strong></div><div><span>Delivery</span><strong>' + money(order.shipping_ngn || 0) + '</strong></div></div>'
      : "";
    const supportSubject = encodeURIComponent("Order support - " + order.order_number);
    const supportBody = encodeURIComponent("Hello Ghostline Fashions,\n\nI need help with order " + order.order_number + ".\n\nPlease let me know how you can assist.\n\nThank you.");
    const supportLink = 'mailto:ghostlinefashions@gmail.com?subject=' + supportSubject + '&body=' + supportBody;
    return '<article class="customer-order"><div class="customer-order-top"><div><div class="customer-order-reference"><div class="customer-order-number">' + escapeHtml(order.order_number) + '</div><button type="button" class="copy-order-reference" data-copy-order="' + escapeHtml(order.order_number) + '">Copy reference</button></div><div class="customer-order-date">Placed ' + escapeHtml(dateLabel(order.created_at)) + '</div><div class="order-tags"><span class="order-tag ' + (payment === "paid" ? "paid" : "unpaid") + '">Payment: ' + escapeHtml(statusLabel(payment)) + '</span><span class="order-tag ' + (status === "pending" ? "pending" : "") + '">Order: ' + escapeHtml(statusLabel(status)) + '</span></div></div><div class="order-total">' + money(order.total_ngn) + '<small>Order total</small></div></div><div class="customer-order-items">' + (lines || '<span>No item details available.</span>') + '</div>' + costBreakdown + '<div class="customer-order-bottom"><span>Delivery progress</span><strong>' + escapeHtml(statusLabel(status)) + '</strong></div><p class="order-payment-note">' + escapeHtml(paymentNote) + '</p>' + paymentAction + progressHtml + '<div class="order-support-action"><a href="' + supportLink + '">Report a damaged, defective or incorrect item</a><p class="order-support-note">Please contact us within 24 hours of receiving your order and include clear photos.</p></div></article>';
  }).join("") : '<div class="orders-filter-empty"><p>No orders in this section yet.</p><button type="button" data-order-filter="all">View all orders</button></div>';
  message.hidden = true;
}

async function loadOrders() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    message.textContent = "Please sign in to view your orders.";
    list.innerHTML = '<div class="orders-empty"><h2>Your orders are waiting.</h2><p>Sign in to your Ghostline account to see your purchases and delivery updates.</p><a href="index.html?signin=1">Return to sign in ↗</a></div>';
    return;
  }
  const fullName = String(user.user_metadata?.full_name || "").trim();
  const displayName = fullName || (user.email ? user.email.split("@")[0] : "there");
  const firstName = displayName.split(/\s+/)[0];
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0,2).map(part => part[0]).join("").toUpperCase() || "G";
  document.getElementById("accountGreeting").textContent = "Welcome, " + firstName + ".";
  document.getElementById("accountEmail").textContent = user.email || "Your Ghostline account";
  document.getElementById("accountInitials").textContent = initials;
  const profileName = document.getElementById("profileFullName");
  const profilePhone = document.getElementById("profilePhone");
  if (profileName) profileName.value = fullName;
  if (profilePhone) profilePhone.value = String(user.user_metadata?.phone || "");
  const savedAddress = user.user_metadata?.shipping_address || {};
  const addressFields = { profileAddress1: "address_line1", profileAddress2: "address_line2", profileCity: "city", profileState: "state", profilePostalCode: "postal_code", profileCountry: "country" };
  Object.entries(addressFields).forEach(([id, key]) => {
    const field = document.getElementById(id);
    if (field) field.value = savedAddress[key] || (key === "country" ? "Nigeria" : "");
  });
  const { data: orders, error } = await supabase.from("orders")
    .select("id,order_number,status,payment_status,subtotal_ngn,shipping_ngn,total_ngn,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) {
    message.textContent = "We could not load your orders right now. Please refresh the page.";
    console.error("Customer orders could not be loaded:", error.message);
    return;
  }
  const { data: notifications, error: notificationsError } = await supabase.from("customer_notifications")
    .select("id,title,message,event_type,created_at,order_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (!notificationsError) renderNotifications(notifications || []);
  else console.error("Order notifications could not be loaded:", notificationsError.message);

  const orderIds = (orders || []).map(order => order.id);
  let items = [];
  if (orderIds.length) {
    const result = await supabase.from("order_items")
      .select("order_id,product_name,selected_size,selected_colour,quantity,unit_price_ngn")
      .in("order_id", orderIds);
    if (result.error) {
      message.textContent = "Your orders loaded, but item details could not be displayed. Please refresh shortly.";
      console.error("Order item details could not be loaded:", result.error.message);
      return;
    }
    items = result.data || [];
  }
  allOrders = orders || [];
  allOrderItems = items;
  renderOrders(allOrders, allOrderItems);
}

document.getElementById("orderFilters").addEventListener("click", event => {
  const button = event.target.closest("[data-order-filter]");
  if (!button) return;
  orderFilter = button.dataset.orderFilter;
  renderOrders(allOrders, allOrderItems);
});

list.addEventListener("click", async event => {
  const payButton = event.target.closest("[data-pay-order]");
  if (payButton) {
    const orderId = payButton.dataset.payOrder;
    const feedback = payButton.parentElement.querySelector(".payment-retry-feedback");
    payButton.disabled = true;
    payButton.textContent = "Connecting to Flutterwave…";
    if (feedback) feedback.textContent = "";
    const { data: payment, error } = await supabase.functions.invoke("flutterwave-initialize", { body: { order_id: orderId } });
    if (error || !payment?.link) {
      payButton.disabled = false;
      payButton.textContent = "Try payment again";
      if (feedback) feedback.textContent = payment?.error || error?.message || "Flutterwave could not start payment. Your order remains saved.";
      return;
    }
    window.location.assign(payment.link);
    return;
  }
  const button = event.target.closest("[data-copy-order]");
  if (!button) return;
  const reference = button.dataset.copyOrder;
  try {
    await navigator.clipboard.writeText(reference);
    button.textContent = "Copied ✓";
    button.disabled = true;
    setTimeout(() => { button.textContent = "Copy reference"; button.disabled = false; }, 1800);
  } catch {
    button.textContent = "Copy unavailable";
  }
});

document.getElementById("signOutButton").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) { message.hidden = false; message.textContent = error.message; return; }
  window.location.href = "index.html";
});
const profileForm = document.getElementById("profileDetailsForm");
if (profileForm) {
  profileForm.addEventListener("submit", async event => {
    event.preventDefault();
    const saveButton = document.getElementById("saveProfileButton");
    const status = document.getElementById("profileSaveMessage");
    const fullName = document.getElementById("profileFullName").value.trim();
    const phone = document.getElementById("profilePhone").value.trim();
    const shippingAddress = {
      address_line1: document.getElementById("profileAddress1").value.trim(),
      address_line2: document.getElementById("profileAddress2").value.trim(),
      city: document.getElementById("profileCity").value.trim(),
      state: document.getElementById("profileState").value.trim(),
      postal_code: document.getElementById("profilePostalCode").value.trim(),
      country: document.getElementById("profileCountry").value.trim() || "Nigeria"
    };
    if (!fullName) {
      status.textContent = "Please enter your full name.";
      return;
    }
    saveButton.disabled = true;
    saveButton.textContent = "Saving…";
    status.textContent = "";
    const { data, error } = await supabase.auth.updateUser({
      data: { full_name: fullName, phone, shipping_address: shippingAddress }
    });
    saveButton.disabled = false;
    saveButton.textContent = "Save details";
    if (error) {
      status.textContent = "We could not save your details. Please try again.";
      console.error("Profile details could not be saved:", error.message);
      return;
    }
    const savedName = String(data.user?.user_metadata?.full_name || fullName).trim();
    const first = savedName.split(/\s+/)[0];
    const savedInitials = savedName.split(/\s+/).filter(Boolean).slice(0,2).map(part => part[0]).join("").toUpperCase() || "G";
    document.getElementById("accountGreeting").textContent = "Welcome, " + first + ".";
    document.getElementById("accountInitials").textContent = savedInitials;
    status.textContent = "Your details have been saved.";
  });
}

document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("refreshOrders").addEventListener("click", async () => {
  const button = document.getElementById("refreshOrders");
  button.disabled = true;
  button.textContent = "Refreshing…";
  await loadOrders();
  button.disabled = false;
  button.textContent = "Refresh order updates ↻";
});
loadOrders();