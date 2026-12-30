import { useEffect, useState, type SubmitEvent } from "react";

interface Review {
  customer_name: string;
  rating: number;
  body: string;
  created_at: string;
}

export default function ProductReviews({ productId }: { productId: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch(`/api/reviews?productId=${encodeURIComponent(productId)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Reviews are temporarily unavailable.");
        const result = await response.json() as { reviews: Review[] };
        setReviews(result.reviews);
      })
      .catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Reviews are temporarily unavailable."));
  }, [productId]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setMessage("");
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId,
          name: form.get("name"),
          rating: form.get("rating"),
          body: form.get("body"),
          website: form.get("website"),
        }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Review could not be submitted.");
      setMessage(result.message ?? "Review submitted for moderation.");
      formElement.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review could not be submitted.");
    }
  }

  return (
    <section className="mt-10 border-t border-[#e7d8c5] pt-6">
      <h2 className="text-xl font-bold text-[#59283d]">Customer reviews</h2>
      {reviews.length ? <ul className="mt-4 space-y-3">{reviews.map((review, index) => (
        <li key={`${review.created_at}-${index}`} className="rounded-xl bg-[#fbf3e8] p-4">
          <p aria-label={`${review.rating} out of 5 stars`} className="font-semibold text-[#59283d]">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm">{review.body}</p>
          <p className="mt-2 text-xs text-[#746257]">{review.customer_name}</p>
        </li>
      ))}</ul> : <p className="mt-2 text-sm text-[#746257]">No approved reviews yet.</p>}
      <form onSubmit={submit} className="mt-5 space-y-3">
        <h3 className="font-semibold">Leave a review</h3>
        <label className="block text-sm">Your name<input required name="name" maxLength={80} className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
        <label className="block text-sm">Rating<select name="rating" required className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3">{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} out of 5</option>)}</select></label>
        <label className="block text-sm">Review<textarea required name="body" maxLength={1000} rows={3} className="mt-1 w-full rounded-xl border border-[#d1b99d] px-3 py-2" /></label>
        <label aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">Leave blank<input tabIndex={-1} autoComplete="off" name="website" /></label>
        {message && <p role="status" className="text-sm text-[#59283d]">{message}</p>}
        <button type="submit" className="min-h-11 rounded-xl bg-[#59283d] px-4 font-semibold text-white">Submit for review</button>
      </form>
    </section>
  );
}
