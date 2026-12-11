const el = (id) => document.getElementById(id);
const show = (msg) => {
  el("status").textContent = msg;
};
let db,
  key,
  vault,
  cart = new Map(),
  busy = false;
const enc = new TextEncoder(),
  dec = new TextDecoder();
function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function read(key) {
  return request(db.transaction("vault").objectStore("vault").get(key));
}
function write(id, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("vault", "readwrite");
    tx.objectStore("vault").put(value, id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
async function persist(next) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(JSON.stringify(next)),
  );
  await write("data", { iv, data });
  vault = next;
}
async function catalogue() {
  const r = await fetch("/api/business/terminal", {
    cache: "no-store",
    redirect: "error",
  });
  if (!r.ok) throw Error("Sign in to the business workspace online.");
  return r.json();
}
async function unlock(e) {
  e.preventDefault();
  const password = el("password").value;
  el("password").value = "";
  let salt = await read("salt");
  if (!salt) {
    salt = crypto.getRandomValues(new Uint8Array(16));
    await write("salt", salt);
  }
  const material = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const saved = await read("data");
  if (saved)
    vault = JSON.parse(
      dec.decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: saved.iv },
          key,
          saved.data,
        ),
      ),
    );
  else await persist({ catalogue: await catalogue(), sales: [] });
  if (navigator.onLine) {
    const live = await catalogue();
    if (
      live.actor !== vault.catalogue.actor ||
      live.org !== vault.catalogue.org
    )
      throw Error("Use the account that enrolled this device.");
    await persist({ ...vault, catalogue: live });
  }
  el("unlock").hidden = true;
  el("till").hidden = false;
  el("company").textContent = vault.catalogue.name;
  el("branches").replaceChildren(
    ...vault.catalogue.branches.map((b) => new Option(b.name, b.id)),
  );
  render();
}
function button(label, action) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = action;
  return b;
}
function row(parent, label) {
  const p = document.createElement("p");
  p.textContent = label;
  parent.append(p);
  return p;
}
function add(p) {
  cart.set(p.id, (cart.get(p.id) || 0) + 1);
  render();
}
function render() {
  const query = el("search").value.toLowerCase();
  el("products").replaceChildren(
    ...vault.catalogue.products
      .filter((p) =>
        [p.name, p.sku, p.barcode].some((s) =>
          s?.toLowerCase().includes(query),
        ),
      )
      .slice(0, 100)
      .map((p) => button(p.name + " · ₦" + p.price, () => add(p))),
  );
  el("cart").replaceChildren();
  let cents = 0;
  for (const [id, n] of cart) {
    const p = vault.catalogue.products.find((p) => p.id === id);
    cents += Math.round(p.price * 100) * n;
    row(el("cart"), p.name + " × " + n).append(
      button("−", () => {
        if (n === 1) cart.delete(id);
        else cart.set(id, n - 1);
        render();
      }),
    );
  }
  el("sell").textContent = "Record cash sale · ₦" + (cents / 100).toFixed(2);
  el("sell").disabled =
    !cart.size ||
    busy ||
    !el("branches").value ||
    Date.now() >= vault.catalogue.expires;
  el("branches").disabled = !!cart.size;
  el("queue").replaceChildren();
  for (const s of vault.sales) {
    row(
      el("queue"),
      s.id + " · ₦" + s.amount + " · " + (s.error || s.status),
    ).append(button("Receipt", () => receipt(s)));
  }
  show(
    (navigator.onLine ? "Online" : "Offline") +
      " · " +
      vault.sales.filter((s) => s.status !== "Synced").length +
      " pending" +
      (Date.now() >= vault.catalogue.expires
        ? " · Reconnect to renew till access."
        : ""),
  );
}
function receipt(s) {
  const box = el("receipt");
  box.hidden = false;
  box.replaceChildren();
  row(box, vault.catalogue.name);
  row(box, s.status === "Synced" ? "Cash receipt" : "Provisional cash receipt");
  row(box, s.id);
  row(box, s.date);
  for (const item of s.items)
    row(box, item.name + " × " + item.quantity + " @ ₦" + item.price);
  row(box, "Paid ₦" + s.amount);
  box.append(button("Print", () => window.print()));
}
async function record() {
  if (Date.now() >= vault.catalogue.expires)
    throw Error("Reconnect to renew till access.");
  const c = vault.catalogue;
  const items = Array.from(cart, ([id, quantity]) => {
    const p = c.products.find((p) => p.id === id);
    return { id, quantity, price: p.price, name: p.name };
  });
  const amount = (
    items.reduce((n, p) => n + Math.round(p.price * 100) * p.quantity, 0) / 100
  ).toFixed(2);
  const s = {
    id: crypto.randomUUID(),
    org: c.org,
    actor: c.actor,
    branch: el("branches").value,
    items,
    amount,
    date: new Date().toISOString(),
    status: "Pending",
  };
  await persist({ ...vault, sales: [...vault.sales, s] });
  cart.clear();
  render();
  receipt(s);
  if (navigator.onLine) await sync();
}
async function sync() {
  show("Synchronising…");
  const c = await catalogue();
  if (c.org !== vault.catalogue.org || c.actor !== vault.catalogue.actor)
    throw Error("Sign in with the original till account.");
  for (const s of vault.sales.filter((s) => s.status !== "Synced")) {
    const r = await fetch("/api/business/terminal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    });
    const result = await r.json();
    await persist({
      ...vault,
      sales: vault.sales.map((v) =>
        v.id !== s.id
          ? v
          : {
              ...v,
              status: r.ok ? "Synced" : "Failed",
              error: r.ok ? "" : result.error,
            },
      ),
    });
  }
  await persist({ ...vault, catalogue: c });
  render();
}
async function guarded(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    show(
      e.name === "OperationError" ? "Unable to unlock the till." : e.message,
    );
  } finally {
    busy = false;
    if (vault && !el("till").hidden)
      el("sell").disabled =
        !cart.size ||
        !el("branches").value ||
        Date.now() >= vault.catalogue.expires;
  }
}
async function start() {
  const reg = await navigator.serviceWorker.register("./sw.js");
  await navigator.serviceWorker.ready;
  const open = indexedDB.open("coovanta-business-till", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("vault");
  db = await request(open);
  el("unlock").onsubmit = (e) => {
    e.preventDefault();
    guarded(() => unlock(e));
  };
  el("search").oninput = render;
  el("search").onkeydown = (e) => {
    if (e.key === "Enter") {
      const p = vault.catalogue.products.find(
        (p) => p.barcode === e.target.value || p.sku === e.target.value,
      );
      if (p) {
        e.target.value = "";
        add(p);
      }
    }
  };
  el("sell").onclick = () => guarded(record);
  el("sync").onclick = () => guarded(sync);
  el("lock").onclick = () => location.reload();
  window.addEventListener("online", () => {
    if (vault && !el("till").hidden) guarded(sync);
  });
  window.addEventListener("offline", () => {
    if (vault && !el("till").hidden) render();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !busy && vault && !cart.size) location.reload();
  });
  show("Ready to unlock");
}
if (!navigator.locks) {
  show("This browser does not support a single active offline till.");
} else
  navigator.locks.request(
    "coovanta-cash-till",
    { ifAvailable: true },
    async (lock) => {
      if (!lock) {
        show("Close the other till tab and reload.");
        return;
      }
      try {
        await start();
        await new Promise(() => {});
      } catch (e) {
        show("Offline till setup failed. " + e.message);
      }
    },
  );
