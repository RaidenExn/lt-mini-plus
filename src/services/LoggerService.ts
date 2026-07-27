import pino from "pino";
import { logDbService } from "./LogDbService";

export type LogCategory = "HTTP" | "UI" | "DB" | "INFO" | "WARN" | "ERROR";

export interface LogEntry {
  id: string;
  timestamp: string;
  category: LogCategory;
  message: string;
  details?: string;
}

type LogListener = (logs: LogEntry[]) => void;

const NATIVE_TAGS = new Set([
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "label",
  "tr",
]);

class LoggerService {
  private logs: LogEntry[] = [];
  private pendingBuffer: LogEntry[] = [];
  private listeners = new Set<LogListener>();
  private maxLogs = 200;
  private initialized = false;
  private flushTimer: any = null;
  private reqSequence = 100;

  private formatDisplayUrl(fullUrl: string): string {
    if (!fullUrl) return "";
    try {
      const parsed = new URL(fullUrl);
      const path = parsed.pathname;
      const appPhpIdx = path.indexOf("/app.php");
      if (appPhpIdx !== -1) {
        return `...${path.substring(appPhpIdx + 8)}`;
      }
      if (path.length > 40) {
        return `...${path.substring(path.length - 40)}`;
      }
      return path;
    } catch {
      return fullUrl;
    }
  }

  async init() {
    if (this.initialized) return;
    this.initialized = true;

    this.setupFetchInterceptor();
    this.setupEventInterceptor();
    this.setupConsoleInterceptor();

    // Restore persistent log entries from IndexedDB chunks on app startup
    try {
      const restored = await logDbService.getAllLogs();
      if (restored && restored.length > 0) {
        // Keep logs in chronological order (newest first in memory array)
        this.logs = restored.reverse().slice(0, this.maxLogs);
      }
    } catch (e) {
      console.warn("LoggerService: Failed to restore log history", e);
    }

    this.log("INFO", "Logger initialized. Live tracing active.");

    // Setup unload handler to flush pending logs before page unload
    if (typeof window !== "undefined") {
      window.addEventListener("beforeunload", () => this.flushPendingSync());
    }
  }

  getLogs(): LogEntry[] {
    return [...this.logs];
  }

  async getStorageBytes(): Promise<number> {
    return await logDbService.getStorageSize();
  }

  subscribe(listener: LogListener): () => void {
    this.listeners.add(listener);
    listener(this.getLogs());
    return () => this.listeners.delete(listener);
  }

  async clear() {
    this.logs = [];
    this.pendingBuffer = [];
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    await logDbService.clearAll();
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
    if (this.logs.length > this.maxLogs) this.logs.length = this.maxLogs;

    this.pendingBuffer.push(entry);
    this.scheduleFlush();
    this.notify();
  }

  // Pino-compatible logger interface helpers
  info(objOrMsg: any, msg?: string) {
    this.pinoLog("INFO", objOrMsg, msg);
  }

  warn(objOrMsg: any, msg?: string) {
    this.pinoLog("WARN", objOrMsg, msg);
  }

  error(objOrMsg: any, msg?: string) {
    this.pinoLog("ERROR", objOrMsg, msg);
  }

  debug(objOrMsg: any, msg?: string) {
    this.pinoLog("INFO", objOrMsg, msg);
  }

  http(objOrMsg: any, msg?: string) {
    this.pinoLog("HTTP", objOrMsg, msg);
  }

  child(bindings: Record<string, any>) {
    const self = this;
    const prefix = bindings?.module ? `[${bindings.module}] ` : "";
    return {
      info(objOrMsg: any, msg?: string) {
        self.pinoLog("INFO", objOrMsg, msg, prefix);
      },
      warn(objOrMsg: any, msg?: string) {
        self.pinoLog("WARN", objOrMsg, msg, prefix);
      },
      error(objOrMsg: any, msg?: string) {
        self.pinoLog("ERROR", objOrMsg, msg, prefix);
      },
      debug(objOrMsg: any, msg?: string) {
        self.pinoLog("INFO", objOrMsg, msg, prefix);
      },
      http(objOrMsg: any, msg?: string) {
        self.pinoLog("HTTP", objOrMsg, msg, prefix);
      },
    };
  }

  private pinoLog(
    category: LogCategory,
    objOrMsg: any,
    msg?: string,
    prefix = "",
  ) {
    if (typeof objOrMsg === "string") {
      this.log(category, `${prefix}${objOrMsg}`);
    } else if (objOrMsg && typeof objOrMsg === "object") {
      const mainMsg = `${prefix}${msg || ""}`.trim() || "Log Entry";
      let details: string | undefined = undefined;
      try {
        details = JSON.stringify(objOrMsg);
      } catch {
        details = String(objOrMsg);
      }
      this.log(category, mainMsg, details);
    } else {
      this.log(category, `${prefix}${String(objOrMsg)}`);
    }
  }

  private scheduleFlush() {
    if (this.pendingBuffer.length >= 15) {
      this.flushPending();
      return;
    }

    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushPending();
      }, 2000);
    }
  }

  private async flushPending() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    if (this.pendingBuffer.length === 0) return;

    const chunkToSave = [...this.pendingBuffer];
    this.pendingBuffer = [];

    await logDbService.saveChunk(chunkToSave);
  }

  private flushPendingSync() {
    if (this.pendingBuffer.length === 0) return;
    const chunkToSave = [...this.pendingBuffer];
    this.pendingBuffer = [];
    logDbService.saveChunk(chunkToSave);
  }

  exportLogs() {
    const allLogs = [...this.logs].reverse(); // Chronological order for export
    const exportTime = new Date()
      .toISOString()
      .replace("T", " ")
      .substring(0, 19);
    const appVersion =
      typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "1.1.0";

    const header = [
      "================================================================================",
      "LT-MINI CLINICAL PORTAL SYSTEM LOG EXPORT",
      `App Name    : lt-mini (Lifetrenz Local Portal)`,
      `App Version : v${appVersion}`,
      `User Agent  : ${navigator.userAgent}`,
      `Export Time : ${exportTime}`,
      `Total Logs  : ${allLogs.length} entries`,
      "================================================================================",
      "",
    ].join("\n");

    const lines = allLogs.map((log) => {
      const detailStr = log.details ? ` (${log.details})` : "";
      return `[${log.timestamp}] [${log.category.padEnd(5)}] ${log.message}${detailStr}`;
    });

    const fileContent = header + "\n" + lines.join("\n");
    const blob = new Blob([fileContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const dateSlug = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[-:]/g, "")
      .replace("T", "-");
    const a = document.createElement("a");
    a.href = url;
    a.download = `lt-mini-logs-${dateSlug}.log`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  private notify() {
    if (this.listeners.size === 0) return;
    const current = this.getLogs();
    this.listeners.forEach((l) => l(current));
  }

  // ───────── Capture-phase window listeners ─────────

  private isInsideLogViewer(target: Element | null): boolean {
    while (target && target !== document.body) {
      if (
        target.getAttribute("data-log-stream") === "true" ||
        target.getAttribute("data-log-viewer") === "true"
      ) {
        return true;
      }
      target = target.parentElement;
    }
    return false;
  }

  private isInteractive(el: Element): boolean {
    const tag = el.tagName.toLowerCase();
    if (NATIVE_TAGS.has(tag)) return true;

    const role = el.getAttribute("role");
    if (
      role === "button" ||
      role === "tab" ||
      role === "menuitem" ||
      role === "checkbox" ||
      role === "switch" ||
      role === "option"
    ) {
      return true;
    }

    if (el.hasAttribute("data-tab") || el.hasAttribute("onclick")) return true;

    for (const c of el.classList) {
      if (
        c.includes("Button") ||
        c.includes("ActionIcon") ||
        c.includes("Tabs-tab") ||
        c.includes("NavLink") ||
        c.includes("UnstyledButton") ||
        c.includes("MenuItem") ||
        c.includes("SegmentedControl")
      ) {
        return true;
      }
    }

    return false;
  }

  private setupEventInterceptor() {
    if (typeof window === "undefined") return;
    const self = this;

    const handlers: Record<string, (e: Event) => void> = {
      click(e) {
        const target = e.target as Element | null;
        if (self.isInsideLogViewer(target)) return;

        const found = self.findInteractive(target);
        if (!found) return;
        self.log(
          "UI",
          `Clicked: "${self.resolveLabel(found)}"`,
          `<${found.tagName.toLowerCase()}>`,
        );
      },
      change(e) {
        const target = e.target as Element | null;
        if (self.isInsideLogViewer(target)) return;

        const el = self.findInteractive(target);
        if (!el) return;
        self.log(
          "UI",
          `Changed: "${self.resolveLabel(el)}"`,
          self.changeDetail(el),
        );
      },
      keydown(e) {
        if ((e as KeyboardEvent).key !== "Enter") return;
        const target = e.target as Element | null;
        if (self.isInsideLogViewer(target)) return;

        const el = self.findInteractive(target);
        if (!el) return;
        self.log("UI", `Submit: "${self.resolveLabel(el)}"`);
      },
    };

    for (const [type, fn] of Object.entries(handlers)) {
      window.addEventListener(type, fn as EventListener, {
        capture: true,
        passive: true,
      });
    }
  }

  private findInteractive(el: Element | null): Element | null {
    while (el && el !== document.body) {
      if (this.isInteractive(el)) return el;
      el = el.parentElement;
    }
    return null;
  }

  private changeDetail(el: Element): string {
    const t = el.tagName.toLowerCase();
    if (t !== "input" && t !== "select") return "";
    if (t === "input") {
      const inp = el as HTMLInputElement;
      return inp.type === "checkbox"
        ? `checked=${inp.checked}`
        : `value="${inp.value}"`;
    }
    return `value="${(el as HTMLSelectElement).value}"`;
  }

  private resolveLabel(el: Element): string {
    const pick = (
      ...vals: (string | null | undefined | false)[]
    ): string | null => {
      for (const v of vals) {
        if (v && typeof v === "string") {
          const trimmed = v.replace(/\s+/g, " ").trim();
          if (trimmed) return trimmed;
        }
      }
      return null;
    };

    const label = pick(
      el.getAttribute("aria-label"),
      el.getAttribute("title"),
      el.getAttribute("data-tab"),
      el.getAttribute("placeholder"),
      el.childElementCount <= 3 ? el.textContent : null,
    );

    if (label && label.length <= 120) return label;

    for (
      let p = el.parentElement;
      p && p !== document.body;
      p = p.parentElement
    ) {
      const a = p.getAttribute("aria-label") || p.getAttribute("title");
      if (a) return a;
    }

    return el.tagName.toLowerCase();
  }

  private formatSize(bytes?: number | string | null): string {
    if (!bytes) return "";
    const num = typeof bytes === "string" ? parseInt(bytes, 10) : bytes;
    if (isNaN(num) || num <= 0) return "";
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  }

  private formatPayloadData(body: any): string {
    if (!body) return "";
    try {
      if (typeof body === "string") {
        const trimmed = body.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
          const parsed = JSON.parse(trimmed);
          return JSON.stringify(parsed);
        }
        return trimmed;
      }
      if (typeof body === "object") {
        return JSON.stringify(body);
      }
    } catch {
      if (typeof body === "string") return body;
    }
    return "";
  }

  private setupFetchInterceptor() {
    if (typeof window === "undefined" || !window.fetch) return;
    const originalFetch = window.fetch;
    const self = this;

    window.fetch = async function (...args) {
      const startTime = performance.now();
      let url = "";
      let method = "GET";
      let requestBody: any = null;

      try {
        if (typeof args[0] === "string") {
          url = args[0];
          if (args[1]?.method) method = args[1].method.toUpperCase();
          if (args[1]?.body) requestBody = args[1].body;
        } else if (args[0] instanceof URL) {
          url = args[0].toString();
          if (args[1]?.method) method = args[1].method.toUpperCase();
          if (args[1]?.body) requestBody = args[1].body;
        } else if (args[0] && typeof args[0] === "object") {
          const reqObj = args[0] as Request;
          if (reqObj.url) url = reqObj.url;
          if (reqObj.method) method = reqObj.method.toUpperCase();

          if (args[1]?.body) {
            requestBody = args[1].body;
          } else if (typeof reqObj.clone === "function") {
            try {
              const clonedReq = reqObj.clone();
              requestBody = await clonedReq.text();
            } catch {
              /* ignore clone error */
            }
          }
        }
      } catch {
        url = "unknown";
      }

      let fullUrl = url;
      try {
        if (url.startsWith("http://") || url.startsWith("https://")) {
          fullUrl = url;
        } else if (typeof window !== "undefined") {
          fullUrl = new URL(url, window.location.origin).href;
        }
      } catch {
        fullUrl = url;
      }

      const seq = ++self.reqSequence;
      const displayUrl = self.formatDisplayUrl(fullUrl);

      // Log outgoing request dispatch
      self.log(
        "HTTP",
        `REQ #${seq} → ${method} ${displayUrl}`,
        `FULL: ${fullUrl}`,
      );

      // Log raw JSON payload data sent to EHR servers right below the request
      const rawPayloadJson = self.formatPayloadData(requestBody);
      if (rawPayloadJson) {
        self.log("HTTP", ` └ #${seq} RAW DATA: ${rawPayloadJson}`);
      }

      try {
        const response = await originalFetch.apply(this, args);
        const duration = Math.round(performance.now() - startTime);
        const encoding =
          response.headers.get("content-encoding") || "uncompressed";
        const rawContentLength = response.headers.get("content-length");

        let sizeInfo = "";
        try {
          const clonedRes = response.clone();
          const text = await clonedRes.text();
          const rawBytes = new TextEncoder().encode(text).byteLength;
          const rawFormatted = self.formatSize(rawBytes);

          let gzipBytes = 0;
          let gzipSizeStr = "";
          if (typeof CompressionStream !== "undefined" && rawBytes > 0) {
            try {
              const cs = new CompressionStream("gzip");
              const writer = cs.writable.getWriter();
              writer.write(new TextEncoder().encode(text));
              writer.close();
              const gzipBuf = await new Response(cs.readable).arrayBuffer();
              gzipBytes = gzipBuf.byteLength;
              gzipSizeStr = self.formatSize(gzipBytes);
            } catch {
              /* ignore compression stream error */
            }
          }

          if (gzipSizeStr) {
            const savedPct =
              rawBytes > 0 ? Math.round((1 - gzipBytes / rawBytes) * 100) : 0;
            const savedTag = savedPct > 0 ? ` (-${savedPct}%)` : "";
            sizeInfo = ` | Raw: ${rawFormatted} | GZIP: ${gzipSizeStr}${savedTag}`;
          } else if (rawFormatted) {
            sizeInfo = ` | ${rawFormatted}`;
          }
        } catch {
          if (rawContentLength) {
            sizeInfo = ` | ${self.formatSize(rawContentLength)}`;
          }
        }

        const compressionTag =
          encoding !== "uncompressed" ? ` [${encoding.toUpperCase()}]` : "";
        const statusText = `${response.status} ${response.statusText}`.trim();

        self.log(
          response.status >= 400 ? "ERROR" : "HTTP",
          `RES #${seq} ← ${method} ${displayUrl}`,
          `${statusText} (${duration}ms)${compressionTag}${sizeInfo}`,
        );
        return response;
      } catch (err: any) {
        const duration = Math.round(performance.now() - startTime);
        self.log(
          "ERROR",
          `RES #${seq} ✖ ${method} ${displayUrl}`,
          `Failed (${duration}ms): ${err.message || "Network Error"}`,
        );
        throw err;
      }
    };
  }

  private setupConsoleInterceptor() {
    if (typeof window === "undefined") return;
    const originalWarn = console.warn;
    const originalError = console.error;
    console.warn = (...args: any[]) => {
      originalWarn.apply(console, args);
      this.log(
        "WARN",
        args
          .map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a)))
          .join(" "),
      );
    };
    console.error = (...args: any[]) => {
      originalError.apply(console, args);
      this.log(
        "ERROR",
        args
          .map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a)))
          .join(" "),
      );
    };
  }
}

export const loggerService = new LoggerService();

export const logger = pino({
  browser: {
    asObject: true,
    write: (o: any) => {
      const levelNum = typeof o.level === "number" ? o.level : 30;
      let category: LogCategory = "INFO";
      if (levelNum >= 50) category = "ERROR";
      else if (levelNum >= 40) category = "WARN";

      const msg = o.msg || "Log";
      delete o.level;
      delete o.time;
      delete o.msg;

      const keys = Object.keys(o);
      const hasDetails = keys.length > 0;
      loggerService.log(
        category,
        msg,
        hasDetails ? JSON.stringify(o) : undefined,
      );
    },
  },
});
