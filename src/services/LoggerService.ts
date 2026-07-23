export type LogCategory = "HTTP" | "UI" | "DB" | "INFO" | "WARN" | "ERROR";

export interface LogEntry {
  id: string;
  timestamp: string;
  category: LogCategory;
  message: string;
  details?: string;
}

type LogListener = (logs: LogEntry[]) => void;

class LoggerService {
  private logs: LogEntry[] = [];
  private listeners: Set<LogListener> = new Set();
  private maxLogs = 200; // Strict safe memory limit
  private initialized = false;

  init() {
    if (this.initialized) return;
    this.initialized = true;

    this.setupFetchInterceptor();
    this.setupClickInterceptor();
    this.setupConsoleInterceptor();

    this.log("INFO", "Logger initialized. Live tracing active.");
  }

  getLogs(): LogEntry[] {
    return [...this.logs];
  }

  subscribe(listener: LogListener): () => void {
    this.listeners.add(listener);
    listener(this.getLogs());
    return () => this.listeners.delete(listener);
  }

  clear() {
    this.logs = [];
    this.notify();
  }

  log(category: LogCategory, message: string, details?: string) {
    const entry: LogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString("en-US", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        fractionalSecondDigits: 3,
      }),
      category,
      message,
      details,
    };

    this.logs.unshift(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs.length = this.maxLogs; // Safe memory truncation
    }

    this.notify();
  }

  private notify() {
    const current = this.getLogs();
    this.listeners.forEach((listener) => listener(current));
  }

  private setupFetchInterceptor() {
    if (typeof window === "undefined" || !window.fetch) return;
    const originalFetch = window.fetch;
    const self = this;

    window.fetch = async function (...args) {
      const startTime = performance.now();
      let url = "";
      let method = "GET";

      try {
        if (typeof args[0] === "string") url = args[0];
        else if (args[0] instanceof URL) url = args[0].toString();
        else if (args[0] && typeof args[0] === "object" && "url" in args[0]) url = (args[0] as Request).url;

        if (args[1]?.method) method = args[1].method.toUpperCase();
      } catch {
        url = "unknown";
      }

      let displayUrl = url;
      try {
        const parsed = new URL(url, window.location.origin);
        displayUrl = parsed.pathname + parsed.search;
      } catch {
        // Keep raw
      }

      try {
        const response = await originalFetch.apply(this, args);
        const durationMs = Math.round(performance.now() - startTime);
        const status = response.status;
        const category: LogCategory = status >= 400 ? "ERROR" : "HTTP";

        self.log(category, `${method} ${displayUrl}`, `${status} (${durationMs}ms)`);
        return response;
      } catch (err: any) {
        const durationMs = Math.round(performance.now() - startTime);
        self.log("ERROR", `Failed ${method} ${displayUrl}`, err.message || "Network Error");
        throw err;
      }
    };
  }

  private setupClickInterceptor() {
    if (typeof window === "undefined") return;

    window.addEventListener(
      "click",
      (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;

        const clickable = target.closest(
          "button, a, input, [role='button'], [data-tab], .mantine-Tabs-tab, .mantine-ActionIcon-root, .mantine-Button-root",
        );
        if (!clickable) return;

        let label =
          clickable.getAttribute("aria-label") ||
          clickable.getAttribute("title") ||
          clickable.getAttribute("data-tab") ||
          clickable.textContent?.trim() ||
          clickable.tagName.toLowerCase();

        if (label.length > 35) label = label.substring(0, 32) + "...";
        this.log("UI", `Clicked: "${label}"`, `<${clickable.tagName.toLowerCase()}>`);
      },
      { passive: true, capture: true },
    );
  }

  private setupConsoleInterceptor() {
    if (typeof window === "undefined") return;

    const originalWarn = console.warn;
    const originalError = console.error;

    console.warn = (...args: any[]) => {
      originalWarn.apply(console, args);
      this.log("WARN", args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
    };

    console.error = (...args: any[]) => {
      originalError.apply(console, args);
      this.log("ERROR", args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
    };
  }
}

export const loggerService = new LoggerService();
