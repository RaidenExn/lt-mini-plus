import { create } from "zustand";
import { dbService, CacheMetadata } from "../services/BrowserDbService";

interface AppState {
  searchQuery: string;
  popoverOpened: boolean;
  showSettings: boolean;
  activeTab: string;
  cachedList: CacheMetadata[];
  setSearchQuery: (query: string) => void;
  setPopoverOpened: (opened: boolean) => void;
  setShowSettings: (opened: boolean) => void;
  setActiveTab: (tab: string) => void;
  loadCachedList: () => Promise<void>;
  removeCachedItem: (encounterNo: string) => Promise<void>;
  clearAllCache: () => Promise<void>;
}

export const useAppStore = create<AppState>((set: any, get: any) => ({
  searchQuery: "",
  popoverOpened: false,
  showSettings: false,
  activeTab: "overview",
  cachedList: [],

  setSearchQuery: (query: string) => set({ searchQuery: query }),
  setPopoverOpened: (opened: boolean) => set({ popoverOpened: opened }),
  setShowSettings: (opened: boolean) => set({ showSettings: opened }),
  setActiveTab: (tab: string) => set({ activeTab: tab }),

  loadCachedList: async () => {
    try {
      const list = await dbService.listCached();
      set({ cachedList: list });
    } catch (err: any) {
      console.error("[useAppStore] Error loading cached list:", err.message);
    }
  },

  removeCachedItem: async (encounterNo: string) => {
    try {
      await dbService.removeEncounter(encounterNo);
      await get().loadCachedList();
    } catch (err: any) {
      console.error("[useAppStore] Error removing cached item:", err.message);
    }
  },

  clearAllCache: async () => {
    try {
      await dbService.clearAll();
      await get().loadCachedList();
    } catch (err: any) {
      console.error("[useAppStore] Error clearing all cache:", err.message);
    }
  },
}));
