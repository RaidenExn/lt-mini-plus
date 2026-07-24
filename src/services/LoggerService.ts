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
  private listeners = new Set<LogListener>()
  private maxLogs = 200
  private initialized = false

  init() {
    if (this.initialized) return
    this.initialized = true
    this.setupFetchInterceptor()
    this.setupEventInterceptor()
    this.setupConsoleInterceptor()
    this.log('INFO', 'Logger initialized. Live tracing active.')
  }

  getLogs(): LogEntry[] {
    return [...this.logs]
  }

  subscribe(listener: LogListener): () => void {
    this.listeners.add(listener)
    listener(this.getLogs())
    return () => this.listeners.delete(listener)
  }

  clear() {
    this.logs = []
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
    this.notify()
  }

  private notify() {
    const current = this.getLogs()
    this.listeners.forEach((l) => l(current))
  }

  // ───────── D: Capture-phase window listeners (fires before React) ─────────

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

  // ───────── B: No CSS selectors — native element detection ─────────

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

  // ───────── C: Functional chain label resolution ─────────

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

  // ───────── Fetch interceptor (unchanged) ─────────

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

  // ───────── Console interceptor (unchanged) ─────────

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
