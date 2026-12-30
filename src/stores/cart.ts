import { create } from "zustand";
import { persist } from "zustand/middleware";

interface CartState {
  quantities: Record<string, number>;
  view: "card" | "list";
  setQuantity: (id: string, quantity: number) => void;
  setView: (view: "card" | "list") => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      quantities: {},
      view: "card",
      setQuantity: (id, quantity) =>
        set((state) => {
          const next = { ...state.quantities };
          if (quantity <= 0) delete next[id];
          else next[id] = Math.min(99, Math.floor(quantity));
          return { quantities: next };
        }),
      setView: (view) => set({ view }),
    }),
    { name: "pic-a-spice-hub-store" },
  ),
);
