import { useEffect, useMemo, useRef, useState, type SubmitEvent } from "react";
import type { Product } from "../data/products";
import { STORE, formatUGX } from "../config/store";
import { categoryUrl, productUrl } from "../data/products";
import { getProductPhoto } from "../data/product-photos";
import { matchesProductSearch } from "../lib/catalog";
import { getDeliveryFee, YELLOWBIRD_ZONE_2_BANDS, type DeliverySelectionBand, type DeliveryZone } from "../lib/delivery";
import { useCart } from "../stores/cart";
import type { PublicPromotion } from "../lib/db";

interface Props {
  products: Product[];
  categories: string[];
  initialCategory?: string;
  promotions?: PublicPromotion[];
}

export default function CatalogApp({ products: initialProducts, categories: initialCategories, initialCategory = "All", promotions: initialPromotions = [] }: Props) {
  const quantities = useCart((state) => state.quantities);
  const view = useCart((state) => state.view);
  const setQuantity = useCart((state) => state.setQuantity);
  const setView = useCart((state) => state.setView);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const [promotions, setPromotions] = useState(initialPromotions);
  const [catalogError, setCatalogError] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [compactHeader, setCompactHeader] = useState(false);

  useEffect(() => {
    setHydrated(true);
    fetch("/api/catalog")
      .then(async (response) => {
        if (!response.ok) throw new Error("Live prices could not be loaded.");
        return response.json() as Promise<{ products: Product[]; promotions: PublicPromotion[] }>;
      })
      .then((catalog) => {
        setProducts(catalog.products);
        setCategories([...new Set(catalog.products.map((product) => product.category))]);
        setPromotions(catalog.promotions);
        setCatalogError("");
      })
      .catch((error: unknown) => {
        console.error("Could not load live catalogue:", error);
        setCatalogError("Showing saved catalogue prices. Live prices could not be refreshed.");
      });
  }, []);

  useEffect(() => {
    const updateHeader = () => {
      const shouldCompact = window.scrollY > 120;
      setCompactHeader((current) => current === shouldCompact ? current : shouldCompact);
    };
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
    return () => window.removeEventListener("scroll", updateHeader);
  }, []);

  const visibleProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory = category === "All" || product.category === category;
      return product.available && matchesCategory && matchesProductSearch(product, query);
    });
  }, [category, products, query]);

  const selectedProducts = products.filter((product) => (quantities[product.id] ?? 0) > 0);
  const itemCount = selectedProducts.reduce((total, product) => total + (quantities[product.id] ?? 0), 0);
  const priceFor = (product: Product) => {
    if (product.price === null) return null;
    const discount = Math.max(0, ...promotions
      .filter((promotion) => !promotion.product_id || promotion.product_id === product.id)
      .map((promotion) => promotion.discount_percent));
    return Math.floor(product.price * (100 - discount) / 100);
  };
  const subtotal = selectedProducts.reduce((total, product) => total + (priceFor(product) ?? 0) * (quantities[product.id] ?? 0), 0);
  const remaining = Math.max(0, STORE.freeDeliveryThreshold - subtotal);
  const progress = Math.min(100, (subtotal / STORE.freeDeliveryThreshold) * 100);

  return (
    <div>
      <header className={`storefront-header market-header ${compactHeader ? "is-compact" : ""}`}>
        <div className="market-header-topbar">
          <div className="market-header-inner mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <a href="/" className="market-header-brand flex min-w-0 items-center gap-3 text-inherit no-underline">
              <span aria-hidden="true" className="market-brand-mark h-10 w-10 sm:h-12 sm:w-12">PS</span>
              <span className="min-w-0">
                <span className="storefront-wordmark block text-sm font-extrabold sm:text-xl">{STORE.name}</span>
                <span className="storefront-tagline mt-1 hidden text-xs sm:block">{STORE.tagline}</span>
              </span>
            </a>
            <div className="market-header-actions flex shrink-0 items-center gap-1 sm:gap-2">
              <a href="/admin/" className="market-admin-link inline-flex min-h-10 items-center rounded-lg px-2 text-xs font-semibold underline underline-offset-4 sm:px-3 sm:text-sm">
                <span className="sm:hidden">Admin</span>
                <span className="hidden sm:inline">Store admin</span>
              </a>
              <button
                type="button"
                onClick={() => setView(view === "card" ? "list" : "card")}
                className="min-h-10 shrink-0 rounded-xl border border-[#792f43] px-2 text-xs font-semibold text-[#59283d] hover:bg-[#f4e4d5] sm:px-3 sm:text-sm"
                aria-label={`Switch to ${view === "card" ? "list" : "card"} view`}
              >
                {view === "card" ? "List view" : "Card view"}
              </button>
            </div>
          </div>
        </div>
        <div className="market-header-controls mx-auto max-w-6xl px-4 py-2 sm:px-6">
          <label className="sr-only" htmlFor="catalog-search">Search spices</label>
          <input
            id="catalog-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search spices"
            className="min-h-10 w-full rounded-xl border border-[#d1b99d] bg-[#fffaf2] px-4 text-base text-[#302421] placeholder:text-[#837365]"
          />
          <nav aria-label="Product categories" className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {["All", ...categories].map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => setCategory(item)}
                aria-pressed={category === item}
                className={`min-h-9 shrink-0 rounded-full border px-3 text-xs font-medium sm:text-sm ${
                  category === item ? "border-[#792f43] bg-[#792f43] text-white" : "border-[#d1b99d] bg-white text-[#59283d] hover:bg-[#f4e4d5]"
                }`}
              >
                {item}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main id="catalogue" className="market-catalogue px-4 pb-48 pt-5 sm:px-6 sm:pt-7">
        <section className="market-hero mb-7">
          <div aria-hidden="true" className="market-hero-art">
            <span className="market-spice-orb market-spice-orb-one" />
            <span className="market-spice-orb market-spice-orb-two" />
            <span className="market-spice-orb market-spice-orb-three" />
          </div>
          <div className="market-hero-content">
            <span className="market-hero-label"><span aria-hidden="true">✦</span> Spice up every day</span>
            <h1 className="market-hero-title">A little more <span>flavour.</span><br />A lot more heart.</h1>
            <p className="market-hero-copy mt-3 text-sm sm:text-base">
              Explore everyday spices, herbs, seeds and blends, carefully brought together for your kitchen.
            </p>
            <a href="#spice-selection" className="market-hero-cta mt-5">Explore the collection <span aria-hidden="true" className="ml-2">↓</span></a>
          </div>
        </section>
        {catalogError && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{catalogError}</p>}
        {promotions.filter((promotion) => !promotion.product_id).map((promotion) => (
          <aside key={promotion.id} className="mb-4 rounded-2xl bg-[#f3dfb8] p-4 text-[#59283d]">
            <p className="font-bold">{promotion.title}{promotion.discount_percent > 0 ? ` · ${promotion.discount_percent}% off` : ""}</p>
            {promotion.description && <p className="mt-1 text-sm">{promotion.description}</p>}
          </aside>
        ))}
        {category !== "All" && (
          <div className="mb-4 text-sm text-[#746257]">
            Browse <a className="font-semibold text-[#59283d] underline" href={categoryUrl(category)}>{category}</a>
          </div>
        )}
        <div id="spice-selection" className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#b94f32]">From our spice shelf</p>
            <h2 className="market-section-heading mt-1">{category === "All" ? "Shop the collection" : category}</h2>
          </div>
          <p className="text-xs text-[#746257]">{visibleProducts.length} {visibleProducts.length === 1 ? "product" : "products"}</p>
        </div>
        {visibleProducts.length === 0 ? (
          <p className="rounded-2xl bg-white p-8 text-center text-[#746257]">No spices matched your search. Try another name or category.</p>
        ) : (
          <div className={view === "card" ? "catalog-product-grid grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-4" : "flex flex-col gap-3"}>
            {visibleProducts.map((product) => {
              const quantity = quantities[product.id] ?? 0;
              const photo = getProductPhoto(product.id, product.photo);
              return (
                <article key={product.id} className={`catalog-card min-w-0 rounded-2xl border border-[#e7d8c5] bg-white p-4 ${view === "list" ? "flex items-center gap-4 sm:gap-5" : "flex flex-col"}`}>
                  {view === "card" && (
                    photo ? (
                      <img src={photo} alt="" loading="lazy" className="mb-3 h-32 w-full rounded-xl object-cover sm:h-40" />
                    ) : (
                      <div className="spice-placeholder mb-3 flex h-32 flex-col items-center justify-center rounded-xl text-[#a34a34] sm:h-40">
                        <span aria-hidden="true" className="text-3xl">✳</span>
                        <span className="text-xs font-medium text-[#746257]">Photo coming soon</span>
                      </div>
                    )
                  )}
                  <div className="min-w-0 flex-1">
                    <a href={productUrl(product)} className="font-semibold leading-snug text-[#302421] underline-offset-2 hover:text-[#59283d] hover:underline">{product.name}</a>
                    {product.localName && <p className="mt-0.5 text-xs text-[#746257]">{product.localName}</p>}
                    <p className="mt-1 text-xs text-[#746257]">{product.packSize || STORE.packSizePlaceholder}</p>
                    <p className="mt-1 text-sm font-bold text-[#59283d]">
                      {product.price === null
                        ? "Price on request"
                        : priceFor(product) !== product.price
                          ? <><span className="mr-1 text-xs font-normal text-[#968375] line-through">UGX {formatUGX(product.price)}</span>UGX {formatUGX(priceFor(product) ?? 0)}</>
                          : `UGX ${formatUGX(product.price)}`}
                    </p>
                    {promotions.filter((promotion) => promotion.product_id === product.id).map((promotion) => (
                      <p key={promotion.id} className="mt-1 text-xs font-semibold text-[#9a4c26]">
                        {promotion.title}{promotion.discount_percent > 0 ? ` · ${promotion.discount_percent}% off` : ""}
                        {promotion.description && <span className="block font-normal">{promotion.description}</span>}
                      </p>
                    ))}
                  </div>
                  <div className={`mt-3 flex min-h-11 items-center justify-between gap-2 ${view === "list" ? "mt-0 shrink-0" : ""}`}>
                    <button
                      type="button"
                      onClick={() => setQuantity(product.id, quantity - 1)}
                      disabled={quantity === 0}
                      aria-label={`Remove one ${product.name}`}
                      className="min-h-11 min-w-11 rounded-xl bg-[#f4e4d5] text-xl font-semibold text-[#59283d] disabled:cursor-not-allowed disabled:opacity-40"
                    >−</button>
                    <span aria-live="polite" aria-label={`${quantity} in list`} className="min-w-5 text-center font-semibold">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity(product.id, quantity + 1)}
                      disabled={quantity >= 99}
                      aria-label={`Add one ${product.name}`}
                      className="min-h-11 min-w-11 rounded-xl bg-[#f4e4d5] text-xl font-semibold text-[#59283d] disabled:cursor-not-allowed disabled:opacity-40"
                    >+</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <aside className="checkout-bar fixed inset-x-0 bottom-0 z-10 border-t pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="checkout-bar-content">
            <div className="checkout-summary text-xs sm:text-sm">
              <span aria-live="polite">
                {subtotal >= STORE.freeDeliveryThreshold
                  ? "You unlocked free delivery"
                  : `Add UGX ${formatUGX(remaining)} more for free delivery`}
              </span>
              <span>{itemCount} {itemCount === 1 ? "item" : "items"} · UGX {formatUGX(subtotal)}</span>
            </div>
            <div className="checkout-progress market-checkout-progress h-1.5 overflow-hidden rounded-full" role="progressbar" aria-label="Free delivery progress" aria-valuemin={0} aria-valuemax={STORE.freeDeliveryThreshold} aria-valuenow={subtotal}>
              <div className="h-full rounded-full bg-[#b94f32] transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <button type="button" onClick={() => setCheckoutOpen(true)} disabled={itemCount === 0} className="checkout-action market-checkout-button min-h-11 rounded-xl px-4 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45">
              Checkout · {itemCount} · UGX {formatUGX(subtotal)}
            </button>
          </div>
        </div>
      </aside>
      {checkoutOpen && (
        <CheckoutDialog
          products={selectedProducts}
          quantities={quantities}
          priceFor={priceFor}
          subtotal={subtotal}
          onClose={() => setCheckoutOpen(false)}
          onRemoveUnpriced={(id) => setQuantity(id, 0)}
          onSuccess={() => {
            for (const product of selectedProducts) setQuantity(product.id, 0);
          }}
        />
      )}
      {!hydrated && <span className="sr-only">Loading your saved list…</span>}
    </div>
  );
}

interface CheckoutProps {
  products: Product[];
  quantities: Record<string, number>;
  priceFor: (product: Product) => number | null;
  subtotal: number;
  onClose: () => void;
  onRemoveUnpriced: (id: string) => void;
  onSuccess: () => void;
}

function CheckoutDialog({ products, quantities, priceFor, subtotal, onClose, onRemoveUnpriced, onSuccess }: CheckoutProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idempotencyKey = useRef(getOrderKey());
  const [status, setStatus] = useState("");
  const [retryHint, setRetryHint] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [ambiguous, setAmbiguous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [area, setArea] = useState("");
  const [landmark, setLandmark] = useState("");
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone | "">("");
  const [deliveryBand, setDeliveryBand] = useState<DeliverySelectionBand | "">("");
  const orderItems = products.map((product) => ({
    product,
    quantity: quantities[product.id] ?? 0,
    unitPrice: priceFor(product),
  }));
  const unpricedItems = orderItems.filter((item) => item.unitPrice === null);
  const hasUnpricedItems = unpricedItems.length > 0;
  const selectedFee = deliveryZone
    ? getDeliveryFee(deliveryZone, deliveryBand || null)
    : null;
  const freeDelivery = subtotal >= STORE.freeDeliveryThreshold;
  const deliveryFeePending = deliveryZone === "outside" && deliveryBand === "pending" && !freeDelivery;
  const deliveryFee = freeDelivery ? 0 : selectedFee;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || hasUnpricedItems || (deliveryFee === null && !deliveryFeePending)) return;
    setBusy(true);
    setStatus("");
    setRetryHint("");
    setAmbiguous(false);
    const form = new FormData(event.currentTarget);
    const items = Object.fromEntries(products.map((product) => [product.id, quantities[product.id] ?? 0]));
    let acceptedOrder: { reference: string; deliveryFeePending: boolean } | null = null;
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: idempotencyKey.current,
          name: form.get("name"),
          phone: form.get("phone"),
          area: form.get("area"),
          landmark: form.get("landmark"),
          deliveryZone: form.get("deliveryZone"),
          deliveryBand: form.get("deliveryBand"),
          note: form.get("note"),
          website: form.get("website"),
          items,
        }),
      });
      const result = await response.json() as { error?: unknown; reference?: unknown; deliveryFeePending?: unknown };
      if (!response.ok) {
        setStatus(typeof result.error === "string" ? result.error : "Order could not be submitted.");
        if (response.status >= 500) {
          setAmbiguous(true);
          setRetryHint("Tap Place order again to check safely. If the order was saved, we’ll return the same reference instead of creating a duplicate.");
        }
        return;
      }
      if (typeof result.reference !== "string" || !result.reference.trim()) {
        setAmbiguous(true);
        setStatus("The shop responded, but did not return an order reference.");
        setRetryHint("Tap Place order again to check safely. If the order was saved, we’ll return the same reference instead of creating a duplicate.");
        return;
      }
      acceptedOrder = {
        reference: result.reference,
        deliveryFeePending: result.deliveryFeePending === true,
      };
    } catch (error) {
      console.error("Could not confirm order submission:", error);
      setAmbiguous(true);
      setStatus("We couldn’t confirm whether your order reached the shop.");
      setRetryHint("Tap Place order again to check safely. If the order was saved, we’ll return the same reference instead of creating a duplicate.");
    } finally {
      setBusy(false);
    }
    if (!acceptedOrder) return;

    setOrderReference(acceptedOrder.reference);
    setStatus(acceptedOrder.deliveryFeePending
      ? "We’ll call you to confirm the delivery fee before dispatch."
      : "Pay on delivery by cash or mobile money.");
    setCompleted(true);
    idempotencyKey.current = crypto.randomUUID();
    try {
      localStorage.setItem("pic-order-idempotency", idempotencyKey.current);
    } catch (error) {
      console.error("Order was received, but the checkout key could not be refreshed:", error);
    }
    try {
      onSuccess();
    } catch (error) {
      console.error("Order was received, but the basket could not be cleared:", error);
    }
  }

  return (
    <dialog ref={dialogRef} onCancel={onClose} aria-labelledby="checkout-title" className="max-h-[92dvh] w-[min(94vw,34rem)] rounded-3xl border-0 p-0 text-[#302421] shadow-2xl backdrop:bg-[#102016]/50">
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="checkout-title" className="text-xl font-bold text-[#59283d]">Delivery details</h2>
            <p className="mt-1 text-sm text-[#746257]">Pay on delivery: cash or mobile money.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close checkout" className="min-h-11 min-w-11 rounded-xl bg-[#f4e4d5] text-xl">×</button>
        </div>
        <div className="mt-4 max-h-32 overflow-y-auto rounded-xl bg-[#fbf3e8] p-3 text-sm">
          {orderItems.map(({ product, quantity, unitPrice }) => (
            <div key={product.id} className="flex items-center justify-between gap-3 py-1">
              <span>{quantity} × {product.name}</span>
              {unitPrice === null ? (
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-amber-900">Price on request</span>
                  <button type="button" onClick={() => onRemoveUnpriced(product.id)} aria-label={`Remove ${product.name} from order`} className="min-h-8 rounded-lg border border-[#792f43] px-2 text-xs font-semibold text-[#59283d] hover:bg-[#f4e4d5]">Remove</button>
                </span>
              ) : (
                <span>UGX {formatUGX(unitPrice * quantity)}</span>
              )}
            </div>
          ))}
          <div className="mt-2 border-t border-[#e7d8c5] pt-2">
            <div className="flex justify-between"><span>Subtotal</span><span>UGX {formatUGX(subtotal)}</span></div>
            <div className="mt-1 flex justify-between"><span>Delivery</span><span>{deliveryFeePending ? "Fee to confirm" : deliveryFee === null ? "Choose delivery zone" : deliveryFee ? `UGX ${formatUGX(deliveryFee)}` : "Free"}</span></div>
            <div className="mt-1 flex justify-between font-bold"><span>Total</span><span>{deliveryFeePending ? `UGX ${formatUGX(subtotal)} + delivery to confirm` : deliveryFee === null ? "—" : `UGX ${formatUGX(subtotal + deliveryFee)}`}</span></div>
          </div>
        </div>
        {hasUnpricedItems && (
          <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            These items need prices confirmed before ordering: {unpricedItems.map(({ product }) => product.name).join(", ")}. Remove them above to continue.
          </p>
        )}
        {status && (
          <div
            role={completed ? "status" : "alert"}
            className={`mt-3 rounded-xl border p-4 ${completed ? "border-green-300 bg-green-50 text-green-950" : "border-red-300 bg-red-50 text-red-950"}`}
          >
            <p className="font-bold">{completed ? "Order placed successfully" : ambiguous ? "Order receipt not confirmed" : "Order not placed"}</p>
            {completed && <p className="mt-1 font-semibold">Reference: {orderReference}</p>}
            <p className="mt-1 text-sm">{status}</p>
            {retryHint && <p className="mt-2 text-sm">{retryHint}</p>}
          </div>
        )}
        {!completed && <form className="mt-4 space-y-3" onSubmit={submit}>
          <label className="block text-sm font-medium">Name<input required name="name" autoComplete="name" maxLength={100} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Ugandan phone number<input required name="phone" type="tel" autoComplete="tel" placeholder="07… or +256…" pattern="(?:(?:\+?256)|0)7[0-9]{8}" title="Enter a Ugandan mobile number, such as 07XXXXXXXX or +2567XXXXXXXX" className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Delivery area<input required name="area" autoComplete="address-level2" maxLength={100} value={area} onChange={(event) => setArea(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Landmark<input required name="landmark" maxLength={200} placeholder="Nearby landmark or directions" value={landmark} onChange={(event) => setLandmark(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Delivery zone
            <select required name="deliveryZone" value={deliveryZone} onChange={(event) => {
              const nextZone = event.target.value as DeliveryZone | "";
              setDeliveryZone(nextZone);
              setDeliveryBand(nextZone === "outside" ? "pending" : "");
            }} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] bg-white px-3">
              <option value="">Choose your delivery zone</option>
              <option value="local">Mukono / Seeta (around 10 km from Mukono Town Centre)</option>
              <option value="outside">Outside Mukono / Seeta or not sure</option>
            </select>
          </label>
          {!deliveryZone && (
            <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Choose a delivery zone to enable order placement. If you’re unsure of the distance, choose “Outside Mukono / Seeta or not sure.”
            </p>
          )}
          {deliveryZone === "outside" && (
            <label className="block text-sm font-medium">Approximate route distance from Mukono
              <select required name="deliveryBand" value={deliveryBand} onChange={(event) => setDeliveryBand(event.target.value as DeliverySelectionBand | "")} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] bg-white px-3">
                <option value="pending">I don’t know — please confirm the fee with me</option>
                {YELLOWBIRD_ZONE_2_BANDS.filter((band) => band.maxKm > STORE.localDeliveryMaxKm).map((band) => (
                  <option key={band.id} value={band.id}>{band.label} — UGX {formatUGX(band.fee)}</option>
                ))}
              </select>
            </label>
          )}
          {deliveryZone === "local" && (
            <p className="rounded-xl bg-[#fbf3e8] p-3 text-sm text-[#59283d]">Local Mukono/Seeta delivery: UGX {formatUGX(STORE.deliveryFee)}. Choose this only for locations within about {STORE.localDeliveryMaxKm} km of Mukono Town Centre.</p>
          )}
          {deliveryZone === "outside" && (
            <p className="rounded-xl bg-[#fbf3e8] p-3 text-sm text-[#59283d]">
              {freeDelivery
                ? "Your order meets the free-delivery threshold. We’ll confirm your area is covered."
                : deliveryBand === "pending"
                ? "No need to guess the distance. Submit your order and we’ll call to confirm the delivery fee before dispatch."
                : deliveryBand
                ? `Selected YellowBIRD Zone 2 benchmark rate: UGX ${formatUGX(selectedFee ?? 0)}. Please choose the closest distance band; we may confirm the fee before dispatch.`
                : "If you know the approximate distance, choose a band. Otherwise select “I don’t know” and we’ll confirm the fee with you."}
            </p>
          )}
          <label className="block text-sm font-medium">Note (optional)<textarea name="note" maxLength={200} rows={2} className="mt-1 w-full rounded-xl border border-[#d1b99d] px-3 py-2" /></label>
          <label aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">Leave blank<input tabIndex={-1} autoComplete="off" name="website" /></label>
          <p className="text-xs text-[#746257]">Free delivery applies from UGX {formatUGX(STORE.freeDeliveryThreshold)} in covered areas.</p>
          {(hasUnpricedItems || (deliveryFee === null && !deliveryFeePending)) && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              {hasUnpricedItems
                ? "Remove all items with prices on request above to enable order placement."
                : "Choose a delivery zone above to enable order placement."}
            </p>
          )}
          <button type="submit" disabled={busy || hasUnpricedItems || (deliveryFee === null && !deliveryFeePending)} className="min-h-12 w-full rounded-xl bg-[#59283d] px-4 font-semibold text-white disabled:opacity-45">
            {busy ? "Sending…" : hasUnpricedItems ? "Remove unpriced items to order" : deliveryFee === null && !deliveryFeePending ? "Choose delivery zone to order" : "Place order"}
          </button>
        </form>}
        {completed && <button type="button" onClick={onClose} className="mt-4 min-h-12 w-full rounded-xl bg-[#59283d] px-4 font-semibold text-white">Continue shopping</button>}
      </div>
    </dialog>
  );
}

function getOrderKey(): string {
  const keyName = "pic-order-idempotency";
  const existing = localStorage.getItem(keyName);
  if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) return existing;
  const next = crypto.randomUUID();
  localStorage.setItem(keyName, next);
  return next;
}
