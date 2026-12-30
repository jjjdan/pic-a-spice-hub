import { useState, type SubmitEvent } from "react";

export default function ComplaintForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          phone: form.get("phone"),
          message: form.get("message"),
          website: form.get("website"),
        }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Your message could not be submitted.");
      setMessage(result.message ?? "Thanks. Your message has been received.");
      formElement.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your message could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-3 border-t border-[#e7d8c5] pt-6">
      <h2 className="text-xl font-bold text-[#59283d]">Send a complaint or question</h2>
      <label className="block text-sm font-medium">Name<input required name="name" maxLength={100} autoComplete="name" className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
      <label className="block text-sm font-medium">Ugandan phone number<input required name="phone" type="tel" autoComplete="tel" pattern="(?:(?:\+?256)|0)7[0-9]{8}" title="Enter a Ugandan mobile number, such as 07XXXXXXXX or +2567XXXXXXXX" className="mt-1 min-h-11 w-full rounded-xl border border-[#d1b99d] px-3" /></label>
      <label className="block text-sm font-medium">Message<textarea required name="message" maxLength={2000} rows={4} className="mt-1 w-full rounded-xl border border-[#d1b99d] px-3 py-2" /></label>
      <p className="text-xs text-[#746257]">We use your contact details only to respond to this message. Do not include payment details.</p>
      <label aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">Leave blank<input tabIndex={-1} autoComplete="off" name="website" /></label>
      {message && <p role="status" className="text-sm text-[#59283d]">{message}</p>}
      <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#59283d] px-4 font-semibold text-white disabled:opacity-50">{busy ? "Sending…" : "Send message"}</button>
    </form>
  );
}
