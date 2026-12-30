import { useEffect, useMemo, useRef, useState, type SubmitEvent } from "react";
import type { Product } from "../data/products";
import { STORE, formatUGX } from "../config/store";
import { categoryUrl, productUrl } from "../data/products";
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

  const visibleProducts = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return products.filter((product) => {
      const matchesCategory = category === "All" || product.category === category;
      const matchesSearch = !needle || `${product.name} ${product.localName} ${product.category}`.toLocaleLowerCase().includes(needle);
      return product.available && matchesCategory && matchesSearch;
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
  const hasUnpricedItems = selectedProducts.some((product) => priceFor(product) === null);
  const remaining = Math.max(0, STORE.freeDeliveryThreshold - subtotal);
  const progress = Math.min(100, (subtotal / STORE.freeDeliveryThreshold) * 100);

  return (
    <div>
      <header className="storefront-header border-b border-[#e7d8c5] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <a href="/" className="min-w-0 text-inherit no-underline">
              <span className="storefront-wordmark block text-lg font-extrabold tracking-tight text-[#59283d] sm:text-xl">{STORE.name}</span>
              <span className="storefront-tagline text-xs sm:text-sm">{STORE.tagline}</span>
            </a>
            <button
              type="button"
              onClick={() => setView(view === "card" ? "list" : "card")}
              className="min-h-11 shrink-0 rounded-xl border border-[#792f43] px-3 text-sm font-semibold text-[#59283d] hover:bg-[#f4e4d5]"
              aria-label={`Switch to ${view === "card" ? "list" : "card"} view`}
            >
              {view === "card" ? "List view" : "Card view"}
            </button>
          </div>
          <label className="sr-only" htmlFor="catalog-search">Search spices</label>
          <input
            id="catalog-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search spices"
            className="mt-4 min-h-11 w-full rounded-xl border border-[#d1b99d] bg-[#fffaf2] px-4 text-base text-[#302421] placeholder:text-[#837365]"
          />
          <nav aria-label="Product categories" className="mt-3 flex gap-2 overflow-x-auto pb-2">
            {["All", ...categories].map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => setCategory(item)}
                aria-pressed={category === item}
                className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium ${
                  category === item ? "border-[#792f43] bg-[#792f43] text-white" : "border-[#d1b99d] bg-white text-[#59283d] hover:bg-[#f4e4d5]"
                }`}
              >
                {item}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main id="catalogue" className="mx-auto max-w-6xl px-4 pb-48 pt-5 sm:px-6">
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
        {visibleProducts.length === 0 ? (
          <p className="rounded-2xl bg-white p-8 text-center text-[#746257]">No spices matched your search. Try another name or category.</p>
        ) : (
          <div className={view === "card" ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" : "flex flex-col gap-2"}>
            {visibleProducts.map((product) => {
              const quantity = quantities[product.id] ?? 0;
              return (
                <article key={product.id} className={`catalog-card min-w-0 rounded-2xl border border-[#e7d8c5] bg-white p-3 ${view === "list" ? "flex items-center gap-3 sm:gap-5" : "flex flex-col"}`}>
                  {view === "card" && (
                    product.photo ? (
                      <img src={product.photo} alt="" loading="lazy" className="mb-2 h-24 w-full rounded-xl object-cover sm:h-32" />
                    ) : (
                      <div aria-hidden="true" className="spice-placeholder mb-2 flex h-24 items-center justify-center rounded-xl text-3xl text-[#a34a34] sm:h-32">✳</div>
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

      <aside className="checkout-bar fixed inset-x-0 bottom-0 z-10 border-t border-[#e7d8c5] bg-white/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs text-[#746257] sm:text-sm">
            <span aria-live="polite">
              {subtotal >= STORE.freeDeliveryThreshold
                ? "You unlocked free delivery"
                : `Add UGX ${formatUGX(remaining)} more for free delivery`}
            </span>
            <span>{itemCount} {itemCount === 1 ? "item" : "items"} · UGX {formatUGX(subtotal)}</span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[#edddc7]" role="progressbar" aria-label="Free delivery progress" aria-valuemin={0} aria-valuemax={STORE.freeDeliveryThreshold} aria-valuenow={subtotal}>
            <div className="h-full rounded-full bg-[#b94f32] transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          <button type="button" onClick={() => setCheckoutOpen(true)} disabled={itemCount === 0} className="min-h-12 w-full rounded-xl bg-[#59283d] px-4 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45">
            Checkout · {itemCount} · UGX {formatUGX(subtotal)}
          </button>
        </div>
      </aside>
      {checkoutOpen && (
        <CheckoutDialog
          products={selectedProducts}
          quantities={quantities}
          priceFor={priceFor}
          subtotal={subtotal}
          hasUnpricedItems={hasUnpricedItems}
          onClose={() => setCheckoutOpen(false)}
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
  hasUnpricedItems: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function CheckoutDialog({ products, quantities, priceFor, subtotal, hasUnpricedItems, onClose, onSuccess }: CheckoutProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idempotencyKey = useRef(getOrderKey());
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [orderSummary] = useState(() => ({
    items: products.map((product) => ({
      product,
      quantity: quantities[product.id] ?? 0,
      unitPrice: priceFor(product),
    })),
    subtotal,
    deliveryFee: subtotal >= STORE.freeDeliveryThreshold ? 0 : STORE.deliveryFee,
  }));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || hasUnpricedItems) return;
    setBusy(true);
    setStatus("");
    const form = new FormData(event.currentTarget);
    const items = Object.fromEntries(products.map((product) => [product.id, quantities[product.id] ?? 0]));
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
          note: form.get("note"),
          website: form.get("website"),
          items,
        }),
      });
      const result = await response.json() as { error?: string; reference?: string };
      if (!response.ok) throw new Error(result.error ?? "Order could not be submitted.");
      setStatus(`Order received. Reference: ${result.reference}. Pay on delivery by cash or mobile money.`);
      setCompleted(true);
      idempotencyKey.current = crypto.randomUUID();
      localStorage.setItem("pic-order-idempotency", idempotencyKey.current);
      onSuccess();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Order could not be submitted. Your list is still saved.");
    } finally {
      setBusy(false);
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
          {orderSummary.items.map(({ product, quantity, unitPrice }) => (
            <div key={product.id} className="flex justify-between gap-3 py-1">
              <span>{quantity} × {product.name}</span>
              <span>{unitPrice === null ? "Price on request" : `UGX ${formatUGX(unitPrice * quantity)}`}</span>
            </div>
          ))}
          <div className="mt-2 border-t border-[#e7d8c5] pt-2">
            <div className="flex justify-between"><span>Subtotal</span><span>UGX {formatUGX(orderSummary.subtotal)}</span></div>
            <div className="mt-1 flex justify-between"><span>Delivery</span><span>{orderSummary.deliveryFee ? `UGX ${formatUGX(orderSummary.deliveryFee)}` : "Free"}</span></div>
            <div className="mt-1 flex justify-between font-bold"><span>Total</span><span>UGX {formatUGX(orderSummary.subtotal + orderSummary.deliveryFee)}</span></div>
          </div>
        </div>
        {hasUnpricedItems && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Remove items marked “Price on request” to place an order. Their prices need to be confirmed first.</p>}
        {status && <p role="status" className="mt-3 rounded-xl bg-[#f4e4d5] p-3 text-sm text-[#59283d]">{status}</p>}
        {!completed && <form className="mt-4 space-y-3" onSubmit={submit}>
          <label className="block text-sm font-medium">Name<input required name="name" autoComplete="name" maxLength={100} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Ugandan phone number<input required name="phone" type="tel" autoComplete="tel" placeholder="07… or +256…" pattern="(?:(?:\+?256)|0)7[0-9]{8}" title="Enter a Ugandan mobile number, such as 07XXXXXXXX or +2567XXXXXXXX" className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Delivery area<input required name="area" autoComplete="address-level2" maxLength={100} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Landmark<input required name="landmark" maxLength={200} placeholder="Nearby landmark or directions" className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
          <label className="block text-sm font-medium">Note (optional)<textarea name="note" maxLength={200} rows={2} className="mt-1 w-full rounded-xl border border-[#d1b99d] px-3 py-2" /></label>
          <label aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">Leave blank<input tabIndex={-1} autoComplete="off" name="website" /></label>
          <p className="text-xs text-[#746257]">Areas outside our zone are quoted by phone.</p>
          <button type="submit" disabled={busy || hasUnpricedItems} className="min-h-12 w-full rounded-xl bg-[#59283d] px-4 font-semibold text-white disabled:opacity-45">{busy ? "Sending…" : "Place order"}</button>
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
