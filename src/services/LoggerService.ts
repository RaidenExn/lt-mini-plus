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

class LoggerService {
  private logs: LogEntry[] = [];
  private pendingBuffer: LogEntry[] = [];
  private listeners = new Set<LogListener>();
  private maxLogs = 200;
  private initialized = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  async init() {
    if (this.initialized) return;
    this.initialized = true;

    try {
      const restored = await logDbService.getAllLogs();
      if (restored && restored.length > 0) {
        this.logs = restored.reverse().slice(0, this.maxLogs);
      }
    } catch (e) {
      console.warn("LoggerService: Failed to restore log history", e);
    }

    this.log("INFO", "Logger initialized.");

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
    const allLogs = [...this.logs].reverse();
    const exportTime = new Date()
      .toISOString()
      .replace("T", " ")
      .substring(0, 19);
    const appVersion =
      typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "2.0.0";

    const header = [
      "================================================================================",
      "LT-MINI-PLUS CLINICAL PORTAL SYSTEM LOG EXPORT",
      `App Name    : lt-mini-plus`,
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
    a.download = `lt-mini-plus-logs-${dateSlug}.log`;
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
}

export const loggerService = new LoggerService();
