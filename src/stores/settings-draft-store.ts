"use client";

import { create } from "zustand";
import type { WatchlistItem } from "@/types/portfolio";

interface SettingsDraftState {
  drawerOpen: boolean;
  editing: WatchlistItem | null;
  originalCode: string | null;
  openCreate: (kind?: WatchlistItem["kind"]) => void;
  openEdit: (item: WatchlistItem) => void;
  closeDrawer: () => void;
}

const emptyFund = (): WatchlistItem => ({
  code: "",
  name: "",
  shares: 0,
  cost_nav: 1,
});

const emptyBank = (): WatchlistItem => ({
  code: "",
  name: "",
  shares: 0,
  cost_nav: 1,
  fixed_nav: 1,
  kind: "bank_wm",
});

export const useSettingsDraftStore = create<SettingsDraftState>((set) => ({
  drawerOpen: false,
  editing: null,
  originalCode: null,
  openCreate: (kind) =>
    set({
      drawerOpen: true,
      originalCode: null,
      editing: kind === "bank_wm" ? emptyBank() : emptyFund(),
    }),
  openEdit: (item) => set({ drawerOpen: true, editing: { ...item }, originalCode: item.code }),
  closeDrawer: () => set({ drawerOpen: false, editing: null, originalCode: null }),
}));