import { useEffect, useMemo, useState, type SubmitEvent } from "react";
import { STORE } from "../config/store";
import { getProductPhoto } from "../data/product-photos";

type AdminTab = "products" | "promotions" | "orders" | "complaints" | "reviews" | "analytics";
type DataRow = Record<string, unknown>;

const TABS: { id: AdminTab; label: string }[] = [
  { id: "products", label: "Products" },
  { id: "promotions", label: "Promotions" },
  { id: "orders", label: "Orders" },
  { id: "complaints", label: "Complaints" },
  { id: "reviews", label: "Reviews" },
  { id: "analytics", label: "Analytics" },
];

const inputClass = "mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] bg-white px-3 text-[#302421]";
const buttonClass = "min-h-11 rounded-xl bg-[#59283d] px-4 font-semibold text-white disabled:opacity-50";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers } });
  const body = await response.json() as { error?: string } & T;
  if (!response.ok) throw new Error(body.error ?? "The request failed.");
  return body;
}

async function photoToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/") || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot process the image.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Could not process this image.")), "image/webp", 0.82);
  });
  if (blob.size > 1_500_000) throw new Error("Image is still too large. Choose a smaller image.");
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the image."));
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.readAsDataURL(blob);
  });
}

export default function AdminPanel() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [tab, setTab] = useState<AdminTab>("products");
  const [data, setData] = useState<DataRow[]>([]);
  const [productOptions, setProductOptions] = useState<DataRow[]>([]);
  const [analytics, setAnalytics] = useState<DataRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<DataRow | null>(null);
  const [photoData, setPhotoData] = useState("");
  const [complaintNotes, setComplaintNotes] = useState<Record<string, string>>({});
  const [deliveryFeeInputs, setDeliveryFeeInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    requestJson<{ authenticated: boolean }>("/api/admin/session")
      .then((result) => setAuthenticated(result.authenticated))
      .catch((cause: unknown) => {
        setAuthenticated(false);
        setError(cause instanceof Error ? cause.message : "Admin status unavailable.");
      });
  }, []);

  async function load(resource: AdminTab = tab) {
    setLoading(true);
    setError("");
    try {
      if (resource === "analytics") {
        const result = await requestJson<{ analytics: DataRow }>("/api/admin/analytics");
        setAnalytics(result.analytics);
      } else {
        const result = await requestJson<Record<string, DataRow[]>>(`/api/admin/${resource}`);
        setData(result[resource] ?? []);
        if (resource === "promotions") {
          const products = await requestJson<{ products: DataRow[] }>("/api/admin/products");
          setProductOptions(products.products);
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this section.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (authenticated) void load(tab);
  }, [authenticated, tab]);

  const categories = useMemo(() => [...new Set(data.map((row) => String(row.category ?? "")))].filter(Boolean), [data]);

  async function signIn(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      await requestJson("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) });
      setAuthenticated(true);
      setPassword("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    }
  }

  async function signOut() {
    try {
      await requestJson("/api/admin/logout", { method: "POST", body: "{}" });
      setAuthenticated(false);
      setData([]);
      setNotice("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
    }
  }

  async function saveProduct(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const id = String(form.get("id") ?? "");
    setError("");
    setNotice("");
    try {
      const file = form.get("photo");
      const uploaded = file instanceof File && file.size ? await photoToDataUrl(file) : photoData;
      await requestJson(`/api/admin/products`, {
        method: selectedProduct ? "PUT" : "POST",
        body: JSON.stringify({
          id,
          name: form.get("name"),
          localName: form.get("localName"),
          category: form.get("category"),
          packSize: form.get("packSize"),
          price: form.get("price"),
          available: selectedProduct ? form.get("available") === "on" : true,
          photoData: uploaded || undefined,
          photoUrl: uploaded ? "" : form.get("photoUrl"),
        }),
      });
      setSelectedProduct(null);
      setPhotoData("");
      setNotice("Product saved.");
      await load("products");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Product could not be saved.");
    }
  }

  async function submitPromotion(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await requestJson("/api/admin/promotions", {
        method: "POST",
        body: JSON.stringify({
          title: form.get("title"),
          description: form.get("description"),
          discountPercent: form.get("discountPercent"),
          productId: form.get("productId") || null,
          startsAt: form.get("startsAt") || null,
          endsAt: form.get("endsAt") || null,
        }),
      });
      formElement.reset();
      setNotice("Promotion added.");
      await load("promotions");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Promotion could not be saved.");
    }
  }

  async function update(resource: AdminTab, payload: DataRow, message: string) {
    setError("");
    try {
      await requestJson(`/api/admin/${resource}`, { method: "PUT", body: JSON.stringify(payload) });
      setNotice(message);
      await load(resource);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Update failed.");
    }
  }

  if (authenticated === null) return <p role="status" className="p-6">Checking admin session…</p>;

  if (!authenticated) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <a href="/" className="text-sm font-semibold text-[#59283d] underline">← Storefront</a>
        <form onSubmit={signIn} className="mt-5 rounded-3xl bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-[#59283d]">Store admin</h1>
          <p className="mt-2 text-sm text-[#746257]">Sign in with the admin password configured in the hosting environment.</p>
          <label className="mt-5 block text-sm font-medium" htmlFor="admin-password">Admin password</label>
          <div className="mt-1 flex gap-2">
            <input
              id="admin-password"
              required
              autoComplete="current-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${inputClass} mt-0`}
            />
            <button
              type="button"
              aria-pressed={showPassword}
              onClick={() => setShowPassword((shown) => !shown)}
              className="min-h-11 shrink-0 rounded-xl border border-[#d1b99d] px-3 text-sm font-semibold text-[#59283d] hover:bg-[#f4e4d5]"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
          <button type="submit" className={`${buttonClass} mt-4 w-full`}>Sign in</button>
        </form>
      </main>
    );
  }

  return (
    <main className="admin-dashboard mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="admin-dashboard-header flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-4 sm:px-5">
        <div>
          <a href="/" className="admin-storefront-link text-sm font-semibold underline">← Storefront</a>
          <h1 className="admin-dashboard-title mt-2 text-2xl font-bold">Store admin</h1>
        </div>
        <button type="button" onClick={signOut} className="admin-signout min-h-11 rounded-xl border px-4 font-semibold">Sign out</button>
      </div>
      <nav aria-label="Admin sections" className="mt-5 flex gap-2 overflow-x-auto pb-2">
        {TABS.map((item) => (
          <button key={item.id} type="button" onClick={() => { setTab(item.id); setNotice(""); }} aria-pressed={tab === item.id}
            className={`min-h-11 shrink-0 rounded-xl px-4 font-medium ${tab === item.id ? "bg-[#792f43] text-white" : "bg-white text-[#59283d]"}`}>{item.label}</button>
        ))}
      </nav>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-[#f4e4d5] p-3 text-sm text-[#59283d]">{notice}</p>}
      {loading && <p role="status" className="mt-4 text-sm text-[#746257]">Loading…</p>}

      {tab === "products" && (
        <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
          <div className="space-y-2">
            {data.map((product) => {
              const productId = String(product.id);
              const storedPhoto = String(product.photo_url || (product.has_photo ? `/api/media/${encodeURIComponent(productId)}` : ""));
              const photo = getProductPhoto(productId, storedPhoto);
              return (
                <article key={productId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4">
                  {photo && <img src={photo} alt="" loading="lazy" className="h-14 w-14 rounded-lg object-cover" />}
                  <div>
                    <p className="font-semibold">{String(product.name)} <span className="text-sm font-normal text-[#746257]">· {String(product.category)}</span></p>
                    <p className="mt-1 text-sm text-[#746257]">
                      {product.price === null ? "Price on request" : `UGX ${Number(product.price).toLocaleString("en-UG")}`}
                      {" · "}{String(product.pack_size || "Pack size not set")}
                      {" · "}{product.available ? "Available" : "Hidden"}
                    </p>
                  </div>
                  <button type="button" onClick={() => { setSelectedProduct(product); setPhotoData(""); }} className="min-h-11 rounded-xl border border-[#d1b99d] px-4 font-semibold text-[#59283d]">Edit</button>
                </article>
              );
            })}
            {!data.length && !loading && <p className="rounded-2xl bg-white p-5 text-sm text-[#746257]">No products were found. Apply the database migration and seed the catalogue.</p>}
          </div>
          <form key={String(selectedProduct?.id ?? "new")} onSubmit={saveProduct} className="h-fit space-y-3 rounded-2xl bg-white p-5">
            <h2 className="text-lg font-bold text-[#59283d]">{selectedProduct ? "Edit product" : "Add a product"}</h2>
            <label className="block text-sm font-medium">Product ID
              <input required name="id" readOnly={Boolean(selectedProduct)} defaultValue={String(selectedProduct?.id ?? "")} pattern="[a-z0-9][a-z0-9-]{0,79}" title="Use lowercase letters, numbers, and hyphens." placeholder="e.g. nutmeg" className={inputClass} />
            </label>
            <label className="block text-sm font-medium">Name<input required name="name" maxLength={100} defaultValue={String(selectedProduct?.name ?? "")} className={inputClass} /></label>
            <label className="block text-sm font-medium">Local name<input name="localName" maxLength={100} defaultValue={String(selectedProduct?.local_name ?? "")} className={inputClass} /></label>
            <label className="block text-sm font-medium">Category<input required list="product-categories" name="category" maxLength={80} defaultValue={String(selectedProduct?.category ?? "")} className={inputClass} /><datalist id="product-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></label>
            <label className="block text-sm font-medium">Pack size<input name="packSize" maxLength={80} defaultValue={String(selectedProduct?.pack_size ?? "")} className={inputClass} /></label>
            <label className="block text-sm font-medium">Price (UGX, blank means ask)<input name="price" type="number" min="0" step="1" defaultValue={selectedProduct?.price === null || selectedProduct?.price === undefined ? "" : String(selectedProduct.price)} className={inputClass} /></label>
            <label className="block text-sm font-medium">Product photo (JPEG, PNG or WebP)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className={`${inputClass} py-2`} /></label>
            <label className="block text-sm font-medium">Photo URL (HTTPS, optional)<input name="photoUrl" type="url" pattern="https://.+" defaultValue={String(selectedProduct?.photo_url ?? "")} className={inputClass} /></label>
            {selectedProduct && <label className="flex min-h-11 items-center gap-2 text-sm"><input name="available" type="checkbox" defaultChecked={selectedProduct.available === true} className="h-5 w-5 accent-[#59283d]" />Available in storefront</label>}
            <div className="flex gap-2">
              <button type="submit" className={buttonClass}>Save product</button>
              {selectedProduct && <button type="button" onClick={() => setSelectedProduct(null)} className="min-h-11 rounded-xl border px-4">Cancel</button>}
            </div>
            {selectedProduct && <p className="text-xs text-[#746257]">Leave the photo field empty to keep the current photo.</p>}
          </form>
        </section>
      )}

      {tab === "promotions" && (
        <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
          <div className="space-y-3">
            {data.map((promotion) => (
              <article key={String(promotion.id)} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-4">
                <div><p className="font-semibold">{String(promotion.title)} {Number(promotion.discount_percent) > 0 && `· ${String(promotion.discount_percent)}% off`}</p>
                  <p className="mt-1 text-sm text-[#746257]">{String(promotion.description || "Storewide promotion")}</p>
                  <p className="mt-1 text-xs text-[#746257]">{promotion.active ? "Active" : "Paused"}{promotion.product_id ? ` · Product ${String(promotion.product_id)}` : " · Storewide"}</p></div>
                <button type="button" onClick={() => void update("promotions", { id: promotion.id, active: !promotion.active }, promotion.active ? "Promotion paused." : "Promotion activated.")} className="min-h-11 rounded-xl border px-4 font-semibold text-[#59283d]">{promotion.active ? "Pause" : "Activate"}</button>
              </article>
            ))}
          </div>
          <form onSubmit={submitPromotion} className="h-fit space-y-3 rounded-2xl bg-white p-5">
            <h2 className="text-lg font-bold text-[#59283d]">Add a promotion</h2>
            <label className="block text-sm font-medium">Title<input required name="title" maxLength={120} className={inputClass} /></label>
            <label className="block text-sm font-medium">Message<textarea name="description" rows={3} maxLength={500} className={`${inputClass} py-2`} /></label>
            <label className="block text-sm font-medium">Discount percent (0 for a banner only)<input name="discountPercent" type="number" min="0" max="90" step="1" defaultValue="0" className={inputClass} /></label>
            <label className="block text-sm font-medium">Product ID (blank for storewide)<select name="productId" className={inputClass}><option value="">All products</option>{dataProducts(productOptions).map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
            <label className="block text-sm font-medium">Starts at (optional)<input name="startsAt" type="datetime-local" className={inputClass} /></label>
            <label className="block text-sm font-medium">Ends at (optional)<input name="endsAt" type="datetime-local" className={inputClass} /></label>
            <button type="submit" className={buttonClass}>Add promotion</button>
          </form>
        </section>
      )}

      {tab === "orders" && <div className="mt-5 space-y-3">{data.map((order) => (
        <article key={String(order.reference)} className="rounded-2xl bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div>
            <h2 className="font-bold text-[#59283d]">{String(order.reference)} · {order.delivery_fee_pending
              ? `Subtotal UGX ${Number(order.subtotal).toLocaleString("en-UG")} · Delivery fee pending`
              : `UGX ${Number(order.total).toLocaleString("en-UG")}`}</h2>
            <p className="mt-1 text-sm">{String(order.customer_name)} · {String(order.phone)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {getUgandanPhoneDigits(order.phone) ? (
                <>
                  <a href={`tel:+${getUgandanPhoneDigits(order.phone)}`} className="inline-flex min-h-10 items-center rounded-xl border border-[#d1b99d] px-3 text-sm font-semibold text-[#59283d] hover:bg-[#f4e4d5]">
                    Call customer
                  </a>
                  <a
                    href={`https://wa.me/${getUgandanPhoneDigits(order.phone)}?text=${encodeURIComponent(`Hello ${String(order.customer_name)}, this is ${STORE.name} regarding your order ${String(order.reference)}.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center rounded-xl border border-[#d1b99d] px-3 text-sm font-semibold text-[#59283d] hover:bg-[#f4e4d5]"
                  >
                    WhatsApp customer
                  </a>
                </>
              ) : (
                <p className="text-sm text-amber-900">Customer phone number is invalid; contact options are unavailable.</p>
              )}
            </div>
            <p className="mt-1 text-sm text-[#746257]">{String(order.delivery_area)}, {String(order.landmark)} · {new Date(String(order.created_at)).toLocaleString()}</p>
            <p className="mt-2 text-sm">{formatOrderItems(order.items)}</p>
            {typeof order.note === "string" && order.note && <p className="mt-1 text-sm text-[#746257]">Note: {order.note}</p>}
            {Boolean(order.delivery_fee_pending) && <div className="mt-3 rounded-xl bg-amber-50 p-3">
              <p className="text-sm font-semibold text-amber-900">Confirm delivery fee with customer before dispatch.</p>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <label className="text-sm">Confirmed fee (UGX)<input type="number" min="0" max="1000000" step="1" value={deliveryFeeInputs[String(order.reference)] ?? ""} onChange={(event) => setDeliveryFeeInputs((values) => ({ ...values, [String(order.reference)]: event.target.value }))} className="mt-1 min-h-11 w-40 rounded-xl border border-[#d1b99d] px-3" /></label>
                <button type="button" disabled={deliveryFeeInputs[String(order.reference)] === undefined || deliveryFeeInputs[String(order.reference)] === ""} onClick={() => void update("orders", { id: order.reference, deliveryFee: Number(deliveryFeeInputs[String(order.reference)]) }, "Confirmed delivery fee saved.")} className={buttonClass}>Save confirmed fee</button>
              </div>
              {Number(order.subtotal) >= STORE.freeDeliveryThreshold && <p className="mt-2 text-xs text-[#746257]">This order meets the free-delivery threshold, so its confirmed delivery fee will remain free.</p>}
            </div>}
          </div>
          <label className="text-sm">Status<select value={String(order.status)} onChange={(event) => void update("orders", { id: order.reference, status: event.target.value }, "Order status updated.")} className="mt-1 min-h-11 rounded-xl border px-3">{["new", "confirmed", "delivered", "paid", "cancelled"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label></div>
        </article>
      ))}{!data.length && !loading && <p className="rounded-2xl bg-white p-5 text-sm text-[#746257]">No orders yet.</p>}</div>}

      {tab === "complaints" && <div className="mt-5 space-y-3">{data.map((complaint) => (
        <article key={String(complaint.id)} className="rounded-2xl bg-white p-4">
          <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-bold">{String(complaint.customer_name)} · {String(complaint.phone)}</h2><p className="mt-1 whitespace-pre-wrap text-sm">{String(complaint.message)}</p><p className="mt-1 text-xs text-[#746257]">{new Date(String(complaint.created_at)).toLocaleString()}</p></div>
            <select aria-label="Complaint status" value={String(complaint.status)} onChange={(event) => setData((rows) => rows.map((row) => row.id === complaint.id ? { ...row, status: event.target.value } : row))} className="min-h-11 rounded-xl border px-3">{["new", "in_progress", "resolved", "closed"].map((status) => <option key={status} value={status}>{status}</option>)}</select></div>
          <label className="mt-3 block text-sm">Internal handling note<textarea value={complaintNotes[String(complaint.id)] ?? String(complaint.admin_note ?? "")} onChange={(event) => setComplaintNotes((notes) => ({ ...notes, [String(complaint.id)]: event.target.value }))} rows={2} maxLength={1000} className={`${inputClass} py-2`} /></label>
          <button type="button" onClick={() => void update("complaints", { id: complaint.id, status: complaint.status, adminNote: complaintNotes[String(complaint.id)] ?? complaint.admin_note ?? "" }, "Complaint update saved.")} className="mt-2 min-h-11 rounded-xl border border-[#d1b99d] px-4 font-semibold text-[#59283d]">Save handling update</button>
        </article>
      ))}{!data.length && !loading && <p className="rounded-2xl bg-white p-5 text-sm text-[#746257]">No complaints received.</p>}</div>}

      {tab === "reviews" && <div className="mt-5 space-y-3">{data.map((review) => (
        <article key={String(review.id)} className="rounded-2xl bg-white p-4">
          <div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{String(review.product_name)} · {String(review.rating)}/5</p><p className="mt-1 text-sm">{String(review.body)}</p><p className="mt-1 text-xs text-[#746257]">By {String(review.customer_name)} · {String(review.status)} · {new Date(String(review.created_at)).toLocaleString()}</p></div>
            <div className="flex gap-2">{["approved", "rejected"].map((status) => <button key={status} type="button" onClick={() => void update("reviews", { id: review.id, status }, `Review ${status}.`)} className="min-h-11 rounded-xl border px-3 font-semibold text-[#59283d]">{status === "approved" ? "Approve" : "Reject"}</button>)}</div></div>
        </article>
      ))}{!data.length && !loading && <p className="rounded-2xl bg-white p-5 text-sm text-[#746257]">No reviews submitted.</p>}</div>}

      {tab === "analytics" && analytics && <section className="mt-5">
        <p className="text-sm text-[#746257]">Visits are anonymous, deduplicated per browser session and page for 30 minutes. Sales are totals for paid or delivered orders from the last 30 days.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Visits, last 24h", analytics.visits_24h],
            ["Visits, 30 days", analytics.visits_30d],
            ["Unique sessions", analytics.unique_visitors],
            ["Orders, 30 days", analytics.order_count],
            ["New orders", analytics.new_orders],
            ["Realized sales", `UGX ${Number(analytics.realized_sales ?? 0).toLocaleString("en-UG")}`],
            ["Open complaints", analytics.openComplaints],
            ["Reviews pending", analytics.pendingReviews],
          ].map(([label, value]) => <article key={String(label)} className="rounded-2xl bg-white p-5"><p className="text-sm text-[#746257]">{String(label)}</p><p className="mt-2 text-2xl font-bold text-[#59283d]">{String(value ?? 0)}</p></article>)}
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <VisitTrendChart rows={Array.isArray(analytics.dailyVisits) ? analytics.dailyVisits as DataRow[] : []} />
          <OrderStatusChart rows={Array.isArray(analytics.orderStatuses) ? analytics.orderStatuses as DataRow[] : []} />
        </div>
        <div className="mt-5 rounded-2xl bg-white p-5">
          <h2 className="font-bold text-[#59283d]">Best sellers · last 30 days</h2>
          <TopProductsChart rows={Array.isArray(analytics.topProducts) ? analytics.topProducts as DataRow[] : []} />
        </div>
      </section>}
    </main>
  );
}

function dataProducts(rows: DataRow[]) {
  return rows.map((row) => ({ id: String(row.id), name: String(row.name) }));
}

function formatOrderItems(value: unknown): string {
  if (!Array.isArray(value)) return "Order items unavailable.";
  return value.map((item) => {
    if (typeof item !== "object" || item === null) return "";
    const line = item as Record<string, unknown>;
    return `${String(line.quantity)} × ${String(line.name)} (UGX ${Number(line.lineTotal).toLocaleString("en-UG")})`;
  }).filter(Boolean).join(" · ");
}

function getUgandanPhoneDigits(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const digits = value.replace(/\D/g, "");
  if (/^0[0-9]{9}$/.test(digits)) return `256${digits.slice(1)}`;
  if (/^256[0-9]{9}$/.test(digits)) return digits;
  return null;
}

function VisitTrendChart({ rows }: { rows: DataRow[] }) {
  const values = rows.map((row) => Number(row.visits) || 0);
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => ({
    x: values.length < 2 ? 350 : 45 + index * (610 / (values.length - 1)),
    y: 180 - (value / max) * 145,
  }));
  const dateLabels = rows.map((row) => typeof row.day === "string"
    ? new Date(`${row.day}T00:00:00`).toLocaleDateString("en-UG", { weekday: "short" })
    : "");
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");

  return (
    <article className="rounded-2xl bg-white p-5">
      <h2 className="font-bold text-[#59283d]">Visits · last 7 days</h2>
      {rows.length ? (
        <svg viewBox="0 0 700 235" role="img" aria-label="Line chart of daily site visits over the last seven days" className="mt-4 w-full overflow-visible">
          {[35, 83, 132, 180].map((y) => <line key={y} x1="45" x2="655" y1={y} y2={y} stroke="#eadfce" strokeWidth="1" />)}
          <path d={`${path} L ${points.at(-1)?.x ?? 655} 180 L ${points[0]?.x ?? 45} 180 Z`} fill="#f4e4d5" opacity="0.8" />
          <path d={path} fill="none" stroke="#792f43" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          {points.map((point, index) => (
            <g key={`${rows[index]?.day ?? index}`}>
              <circle cx={point.x} cy={point.y} r="5" fill="#792f43" />
              <text x={point.x} y={point.y - 12} textAnchor="middle" className="fill-[#59283d] text-[12px]">{values[index]}</text>
              <text x={point.x} y="210" textAnchor="middle" className="fill-[#746257] text-[12px]">{dateLabels[index]}</text>
            </g>
          ))}
        </svg>
      ) : <p className="mt-4 text-sm text-[#746257]">No visit data available yet.</p>}
    </article>
  );
}

const ORDER_STATUS_COLORS: Record<string, string> = {
  new: "#a34a34",
  confirmed: "#d68d36",
  delivered: "#42745a",
  paid: "#59283d",
  cancelled: "#9b9690",
};

function OrderStatusChart({ rows }: { rows: DataRow[] }) {
  const segments = rows
    .map((row) => ({ status: String(row.status), count: Math.max(0, Number(row.count) || 0) }))
    .filter((row) => row.count > 0);
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  let running = 0;
  const stops = segments.map((segment) => {
    const start = (running / total) * 100;
    running += segment.count;
    const end = (running / total) * 100;
    return `${ORDER_STATUS_COLORS[segment.status] ?? "#837365"} ${start}% ${end}%`;
  });

  return (
    <article className="rounded-2xl bg-white p-5">
      <h2 className="font-bold text-[#59283d]">Order status · last 30 days</h2>
      {total ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-6">
          <div
            role="img"
            aria-label={`Pie chart of order statuses: ${segments.map((segment) => `${segment.status} ${segment.count}`).join(", ")}`}
            className="h-44 w-44 shrink-0 rounded-full"
            style={{ background: `conic-gradient(${stops.join(", ")})` }}
          />
          <ul className="space-y-2 text-sm">
            {segments.map((segment) => (
              <li key={segment.status} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: ORDER_STATUS_COLORS[segment.status] ?? "#837365" }} />
                <span className="capitalize">{segment.status}</span>
                <span className="text-[#746257]">{segment.count} ({Math.round(segment.count / total * 100)}%)</span>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="mt-4 text-sm text-[#746257]">No orders in the last 30 days.</p>}
    </article>
  );
}

function TopProductsChart({ rows }: { rows: DataRow[] }) {
  const products = rows.map((row) => ({ name: String(row.name), units: Math.max(0, Number(row.units) || 0) }));
  const max = Math.max(1, ...products.map((product) => product.units));
  if (!products.length) return <p className="mt-3 text-sm text-[#746257]">No product sales in the last 30 days.</p>;

  return (
    <ul className="mt-4 space-y-3">
      {products.map((product) => (
        <li key={product.name} className="grid grid-cols-[minmax(7rem,1fr)_3fr_auto] items-center gap-3 text-sm">
          <span className="truncate">{product.name}</span>
          <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-[#f4e4d5]">
            <span className="block h-full rounded-full bg-[#792f43]" style={{ width: `${(product.units / max) * 100}%` }} />
          </span>
          <span className="text-[#746257]">{product.units} units</span>
        </li>
      ))}
    </ul>
  );
}
