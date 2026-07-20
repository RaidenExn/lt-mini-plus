import { create } from "zustand";
import { dbService, CacheMetadata } from "../services/BrowserDbService";

interface AppState {
  searchQuery: string;
  popoverOpened: boolean;
  showSettings: boolean;
  cachedList: CacheMetadata[];
  setSearchQuery: (query: string) => void;
  setPopoverOpened: (opened: boolean) => void;
  setShowSettings: (opened: boolean) => void;
  loadCachedList: () => Promise<void>;
  removeCachedItem: (encounterNo: string) => Promise<void>;
  clearAllCache: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  searchQuery: "",
  popoverOpened: false,
  showSettings: false,
  cachedList: [],

  setSearchQuery: (query) => set({ searchQuery: query }),
  setPopoverOpened: (opened) => set({ popoverOpened: opened }),
  setShowSettings: (opened) => set({ showSettings: opened }),

  loadCachedList: async () => {
    try {
      const list = await dbService.listCached();
      set({ cachedList: list });
    } catch (err: any) {
      console.error("[useAppStore] Error loading cached list:", err.message);
    }
  },

  removeCachedItem: async (encounterNo) => {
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
