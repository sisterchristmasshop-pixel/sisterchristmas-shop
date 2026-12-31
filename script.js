
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// SUPABASE CONNECTION
const SUPABASE_URL = "https://etynrewenjuzknhaocya.supabase.co";

const SUPABASE_KEY = "sb_publishable_SU_8WK_zwfLauxJ7kEen5A_MU3wRpXD";

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

// ADMIN LOGIN
let isAdmin = false;

async function resetAdminPassword() {
  const email = document.getElementById("admin-email").value.trim();

  if (!email) {
    alert("Enter your admin email first.");
    return;
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: "https://sisterchristmasshop-pixel.github.io/sisterchristmas-shop/"
  });

  if (error) {
    alert(error.message);
  } else {
    alert("Password reset link sent. Check your email.");
  }
}

async function adminLogin() {
  const email = document.getElementById("admin-email").value.trim();
  const password = document.getElementById("admin-password").value;
  const status = document.getElementById("admin-status");

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    status.textContent = "Login failed: " + error.message;
    return;
  }

  isAdmin = data.user.id === "7bf977d8-eb4a-4dd9-9674-6ad18a90dc7c";

  if (!isAdmin) {
    await supabase.auth.signOut();
    status.textContent = "Access denied.";
    return;
  }

  status.textContent = "Admin logged in ✅";
  document.getElementById("add-product").hidden = false;
  document.getElementById("admin-password").value = "";
  await renderProducts();
}

async function adminLogout() {
  await supabase.auth.signOut();
  isAdmin = false;
  document.getElementById("add-product").hidden = true;
  document.getElementById("admin-status").textContent = "Logged out";
  await renderProducts();
}

// CHECK EXISTING SESSION
async function checkAdminSession() {
  const { data } = await supabase.auth.getSession();

  if (data.session?.user?.id === "7bf977d8-eb4a-4dd9-9674-6ad18a90dc7c") {
    isAdmin = true;
    document.getElementById("add-product").hidden = false;
    document.getElementById("admin-status").textContent = "Admin logged in ✅";
  }
}

// PRODUCTS
let products = [];

async function renderProducts() {
  const container = document.getElementById("products");
  if (!container) return;

  container.innerHTML = "<p>Loading products...</p>";

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    container.textContent = "Could not load products: " + error.message;
    return;
  }

  products = data || [];
  container.innerHTML = "";

  if (products.length === 0) {
    container.textContent = "No products available yet.";
    return;
  }

  products.forEach((product, index) => {
    const card = document.createElement("div");
    card.className = "product-card";

    const img = document.createElement("img");
    img.src = product.image_url;
    img.alt = product.name;

    const heading = document.createElement("h3");
    heading.textContent = product.name;

    const price = document.createElement("p");
    price.textContent = product.price + " ETB";

    const cartButton = document.createElement("button");
    cartButton.textContent = "Add to Cart 🛒";
    cartButton.addEventListener("click", () => addToCart(index));

    card.append(img, heading, price, cartButton);

    if (isAdmin) {
      const deleteButton = document.createElement("button");
      deleteButton.textContent = "Delete 🗑️";
      deleteButton.addEventListener("click", () => deleteProduct(product.id));
      card.append(deleteButton);
    }

    container.append(card);
  });
}

// ADD PRODUCT
async function addProduct() {
  if (!isAdmin) {
    alert("Admin login required.");
    return;
  }

  const name = document.getElementById("product-name").value.trim();
  const price = Number(document.getElementById("product-price").value);
  const file = document.getElementById("product-image").files[0];

  if (!name || !Number.isFinite(price) || price <= 0 || !file) {
    alert("Enter product name, valid price and image.");
    return;
  }

  if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
    alert("Choose an image smaller than 2 MB.");
    return;
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const imagePath = Date.now() + "-" + safeName;

  const { error: uploadError } = await supabase.storage
    .from("product-images")
    .upload(imagePath, file, { upsert: false });

  if (uploadError) {
    alert("Image upload failed: " + uploadError.message);
    return;
  }

  const { data: imageData } = supabase.storage
    .from("product-images")
    .getPublicUrl(imagePath);

  const { error: insertError } = await supabase
    .from("products")
    .insert({
      name,
      price,
      image_url: imageData.publicUrl
    });

  if (insertError) {
    await supabase.storage.from("product-images").remove([imagePath]);
    alert("Product save failed: " + insertError.message);
    return;
  }

  document.getElementById("product-name").value = "";
  document.getElementById("product-price").value = "";
  document.getElementById("product-image").value = "";

  alert("Product published successfully! 🎄");
  await renderProducts();
}

// DELETE PRODUCT
async function deleteProduct(id) {
  if (!isAdmin || !confirm("Delete this product?")) return;

  const product = products.find(item => item.id === id);
  if (!product) return;

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", id);

  if (error) {
    alert("Delete failed: " + error.message);
    return;
  }

  // Remove image from storage when its URL belongs to our bucket.
  const marker = "/product-images/";
  const position = product.image_url.indexOf(marker);

  if (position !== -1) {
    const imagePath = decodeURIComponent(product.image_url.slice(position + marker.length));
    await supabase.storage.from("product-images").remove([imagePath]);
  }

  await renderProducts();
}

// SHOPPING CART
let cart = [];

function addToCart(index) {
  if (!products[index]) return;
  cart.push(products[index]);
  showCart();
}

function removeFromCart(index) {
  cart.splice(index, 1);
  showCart();
}

function showCart() {
  const container = document.getElementById("cart-items");
  const totalElement = document.getElementById("total");

  if (!container || !totalElement) return;

  container.innerHTML = "";
  let total = 0;

  cart.forEach((item, index) => {
    total += Number(item.price);

    const row = document.createElement("div");
    row.className = "cart-item";

    const text = document.createElement("p");
    text.textContent = item.name + " - " + item.price + " ETB";

    const button = document.createElement("button");
    button.textContent = "Remove ❌";
    button.addEventListener("click", () => removeFromCart(index));

    row.append(text, button);
    container.append(row);
  });

  totalElement.textContent = total;
}

function checkout() {
  if (cart.length === 0) {
    alert("Your cart is empty!");
    return;
  }

  const total = cart.reduce((sum, item) => sum + Number(item.price), 0);
  alert("Your total is " + total + " ETB. Demo checkout only; no payment was made.");
}

// POSTS - LOCAL STORAGE FOR NOW
let posts = [];

try {
  posts = JSON.parse(localStorage.getItem("shopPosts") || "[]");
} catch {
  posts = [];
}

function createPost() {
  const input = document.getElementById("post-text");
  if (!input) return;

  const text = input.value.trim();
  if (!text) {
    alert("Write something first!");
    return;
  }

  posts.unshift(text);
  localStorage.setItem("shopPosts", JSON.stringify(posts));
  input.value = "";
  renderPosts();
}

function renderPosts() {
  const container = document.getElementById("posts-container");
  if (!container) return;

  container.innerHTML = "";

  posts.forEach((post, index) => {
    const card = document.createElement("div");
    card.className = "post-card";

    const paragraph = document.createElement("p");
    paragraph.textContent = post;

    const button = document.createElement("button");
    button.textContent = "Delete 🗑️";
    button.addEventListener("click", () => deletePost(index));

    card.append(paragraph, button);
    container.append(card);
  });
}

function deletePost(index) {
  if (!confirm("Delete this post?")) return;
  posts.splice(index, 1);
  localStorage.setItem("shopPosts", JSON.stringify(posts));
  renderPosts();
}

// MAKE FUNCTIONS AVAILABLE TO HTML onclick ATTRIBUTES
Object.assign(window, {
  adminLogin,
  adminLogout,
  addProduct,
  deleteProduct,
  addToCart,
  removeFromCart,
  checkout,
  createPost,
  deletePost
});

// START
checkAdminSession().then(renderProducts);
renderPosts();
showCart();
