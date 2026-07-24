import { logDbService } from './LogDbService'

export type LogCategory = 'HTTP' | 'UI' | 'DB' | 'INFO' | 'WARN' | 'ERROR'

export interface LogEntry {
  id: string
  timestamp: string
  category: LogCategory
  message: string
  details?: string
}

type LogListener = (logs: LogEntry[]) => void

const NATIVE_TAGS = new Set(['button', 'a', 'input', 'select', 'textarea', 'label', 'tr'])

class LoggerService {
  private logs: LogEntry[] = []
  private pendingBuffer: LogEntry[] = []
  private listeners = new Set<LogListener>()
  private maxLogs = 500
  private initialized = false
  private flushTimer: any = null

  async init() {
    if (this.initialized) return
    this.initialized = true

    this.setupFetchInterceptor()
    this.setupEventInterceptor()
    this.setupConsoleInterceptor()

    // Restore persistent log entries from IndexedDB chunks on app startup
    try {
      const restored = await logDbService.getAllLogs()
      if (restored && restored.length > 0) {
        // Keep logs in chronological order (newest first in memory array)
        this.logs = restored.reverse().slice(0, this.maxLogs)
      }
    } catch (e) {
      console.warn('LoggerService: Failed to restore log history', e)
    }

    this.log('INFO', 'Logger initialized. Live tracing active.')

    // Setup unload handler to flush pending logs before page unload
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => this.flushPendingSync())
    }
  }

  getLogs(): LogEntry[] {
    return [...this.logs]
  }

  async getStorageBytes(): Promise<number> {
    return await logDbService.getStorageSize()
  }

  subscribe(listener: LogListener): () => void {
    this.listeners.add(listener)
    listener(this.getLogs())
    return () => this.listeners.delete(listener)
  }

  async clear() {
    this.logs = []
    this.pendingBuffer = []
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    await logDbService.clearAll()
    this.notify()
  }

  log(category: LogCategory, message: string, details?: string) {
    const entry: LogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3
      }),
      category,
      message,
      details
    }

    this.logs.unshift(entry)
    if (this.logs.length > this.maxLogs) this.logs.length = this.maxLogs

    this.pendingBuffer.push(entry)
    this.scheduleFlush()
    this.notify()
  }

  private scheduleFlush() {
    if (this.pendingBuffer.length >= 15) {
      this.flushPending()
      return
    }

    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushPending()
      }, 2000)
    }
  }

  private async flushPending() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }

    if (this.pendingBuffer.length === 0) return

    const chunkToSave = [...this.pendingBuffer]
    this.pendingBuffer = []

    await logDbService.saveChunk(chunkToSave)
  }

  private flushPendingSync() {
    if (this.pendingBuffer.length === 0) return
    const chunkToSave = [...this.pendingBuffer]
    this.pendingBuffer = []
    logDbService.saveChunk(chunkToSave)
  }

  exportLogs() {
    const allLogs = [...this.logs].reverse() // Chronological order for export
    const exportTime = new Date().toISOString().replace('T', ' ').substring(0, 19)
    const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.0'

    const header = [
      '================================================================================',
      'LT-MINI CLINICAL PORTAL SYSTEM LOG EXPORT',
      `App Name    : lt-mini (Lifetrenz Local Portal)`,
      `App Version : v${appVersion}`,
      `User Agent  : ${navigator.userAgent}`,
      `Export Time : ${exportTime}`,
      `Total Logs  : ${allLogs.length} entries`,
      '================================================================================',
      ''
    ].join('\n')

    const lines = allLogs.map((log) => {
      const detailStr = log.details ? ` (${log.details})` : ''
      return `[${log.timestamp}] [${log.category.padEnd(5)}] ${log.message}${detailStr}`
    })

    const fileContent = header + '\n' + lines.join('\n')
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)

    const dateSlug = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
    const a = document.createElement('a')
    a.href = url
    a.download = `lt-mini-logs-${dateSlug}.log`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  private notify() {
    const current = this.getLogs()
    this.listeners.forEach((l) => l(current))
  }

  // ───────── Capture-phase window listeners ─────────

  private setupEventInterceptor() {
    if (typeof window === 'undefined') return
    const self = this

    const handlers: Record<string, (e: Event) => void> = {
      click(e) {
        const found = self.findInteractive(e.target as Element | null)
        if (!found) return
        self.log('UI', `Clicked: "${self.resolveLabel(found)}"`, `<${found.tagName.toLowerCase()}>`)
      },
      change(e) {
        const el = e.target as Element | null
        if (!el || !self.findInteractive(el)) return
        self.log('UI', `Changed: "${self.resolveLabel(el)}"`, self.changeDetail(el))
      },
      keydown(e) {
        if ((e as KeyboardEvent).key !== 'Enter') return
        const el = e.target as Element | null
        if (!el || !self.findInteractive(el)) return
        self.log('UI', `Submit: "${self.resolveLabel(el)}"`)
      }
    }

    for (const [type, fn] of Object.entries(handlers)) {
      window.addEventListener(type, fn as EventListener, { capture: true, passive: true })
    }
  }

  private findInteractive(el: Element | null): Element | null {
    while (el) {
      if (NATIVE_TAGS.has(el.tagName.toLowerCase())) return el
      for (const c of el.classList) if (c.startsWith('mantine-')) return el
      el = el.parentElement
    }
    return null
  }

  private changeDetail(el: Element): string {
    const t = el.tagName.toLowerCase()
    if (t !== 'input' && t !== 'select') return ''
    if (t === 'input') {
      const inp = el as HTMLInputElement
      return inp.type === 'checkbox' ? `checked=${inp.checked}` : `value="${inp.value.substring(0, 30)}"`
    }
    return `value="${(el as HTMLSelectElement).value}"`
  }

  private resolveLabel(el: Element): string {
    const pick = (...vals: (string | null | undefined | false)[]): string | null => {
      for (const v of vals) if (v) return v as string
      return null
    }

    const label = pick(
      el.getAttribute('aria-label'),
      el.getAttribute('title'),
      el.getAttribute('data-tab'),
      el.getAttribute('placeholder'),
      (el.textContent || '').replace(/\s+/g, ' ').trim() || null,
      ...(el
        .getAttribute('aria-describedby')
        ?.split(' ')
        .map((id) => document.getElementById(id)?.textContent?.trim())
        .filter(Boolean) || [])
    )

    if (label) return label.length > 50 ? label.substring(0, 47) + '...' : label

    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const a = p.getAttribute('aria-label') || p.getAttribute('title')
      if (a) return a.length > 50 ? a.substring(0, 47) + '...' : a
    }

    return el.tagName.toLowerCase()
  }

  private setupFetchInterceptor() {
    if (typeof window === 'undefined' || !window.fetch) return
    const originalFetch = window.fetch
    const self = this
    window.fetch = async function (...args) {
      const startTime = performance.now()
      let url = ''
      let method = 'GET'
      try {
        if (typeof args[0] === 'string') url = args[0]
        else if (args[0] instanceof URL) url = args[0].toString()
        else if (args[0] && typeof args[0] === 'object' && 'url' in args[0]) url = (args[0] as Request).url
        if (args[1]?.method) method = args[1].method.toUpperCase()
      } catch {
        url = 'unknown'
      }
      let displayUrl = url
      try {
        const p = new URL(url, window.location.origin)
        displayUrl = p.pathname + p.search
      } catch {
        /* keep raw */
      }
      try {
        const response = await originalFetch.apply(this, args)
        self.log(
          response.status >= 400 ? 'ERROR' : 'HTTP',
          `${method} ${displayUrl}`,
          `${response.status} (${Math.round(performance.now() - startTime)}ms)`
        )
        return response
      } catch (err: any) {
        self.log('ERROR', `Failed ${method} ${displayUrl}`, err.message || 'Network Error')
        throw err
      }
    }
  }

  private setupConsoleInterceptor() {
    if (typeof window === 'undefined') return
    const originalWarn = console.warn
    const originalError = console.error
    console.warn = (...args: any[]) => {
      originalWarn.apply(console, args)
      this.log('WARN', args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' '))
    }
    console.error = (...args: any[]) => {
      originalError.apply(console, args)
      this.log('ERROR', args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' '))
    }
  }
}

export const loggerService = new LoggerService()
