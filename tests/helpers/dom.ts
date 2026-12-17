/**
 * Shared DOM polyfills and stubs for component tests. Kept out of vitest.setup.ts per
 * AGENT.md Section 4.4; tests that need them call these helpers explicitly.
 */

export function stubMatchMedia(matcher: (query: string) => boolean): () => void {
  const original = window.matchMedia;
  const lists = new Map<string, MediaQueryList>();

  const createList = (query: string): MediaQueryList => {
    const listeners = new Set<(event: Event) => void>();
    const list = {
      media: query,
      get matches(): boolean {
        return matcher(query);
      },
      onchange: null,
      addEventListener: (type: string, listener: EventListenerOrEventListenerObject | null) => {
        if (type !== 'change' || listener === null) return;
        if (typeof listener === 'function') {
          listeners.add(listener as (event: Event) => void);
        } else {
          listeners.add((event) => listener.handleEvent(event));
        }
      },
      removeEventListener: (type: string, listener: EventListenerOrEventListenerObject | null) => {
        if (type !== 'change' || listener === null) return;
        if (typeof listener === 'function') {
          listeners.delete(listener as (event: Event) => void);
        }
      },
      addListener: (listener: (() => void) | null) => {
        if (listener) listeners.add(listener);
      },
      removeListener: (listener: (() => void) | null) => {
        if (listener) listeners.delete(listener);
      },
      dispatchEvent: (event: Event) => {
        for (const listener of [...listeners]) {
          listener(event);
        }
        return true;
      },
    };
    return list as unknown as MediaQueryList;
  };

  window.matchMedia = ((query: string) => {
    const existing = lists.get(query);
    if (existing) return existing;
    const created = createList(query);
    lists.set(query, created);
    return created;
  }) as typeof window.matchMedia;

  return () => {
    window.matchMedia = original;
  };
}

class ResizeObserverPolyfill implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

class PointerEventPolyfill extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly isPrimary: boolean;
  readonly width: number;
  readonly height: number;
  readonly pressure: number;

  constructor(type: string, eventInitDict: PointerEventInit = {}) {
    super(type, eventInitDict);
    this.pointerId = eventInitDict.pointerId ?? 0;
    this.pointerType = eventInitDict.pointerType ?? '';
    this.isPrimary = eventInitDict.isPrimary ?? false;
    this.width = eventInitDict.width ?? 1;
    this.height = eventInitDict.height ?? 1;
    this.pressure = eventInitDict.pressure ?? 0;
  }
}

export function installBasePolyfills(): void {
  if (typeof window.matchMedia !== 'function') {
    stubMatchMedia(() => false);
  }

  if (typeof globalThis.ResizeObserver !== 'function') {
    globalThis.ResizeObserver = ResizeObserverPolyfill;
  }

  if (typeof window.PointerEvent !== 'function') {
    Object.defineProperty(window, 'PointerEvent', {
      value: PointerEventPolyfill,
      configurable: true,
      writable: true,
    });
  }

  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => undefined;
  }

  if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (typeof Element.prototype.setPointerCapture !== 'function') {
    Element.prototype.setPointerCapture = () => undefined;
  }
  if (typeof Element.prototype.releasePointerCapture !== 'function') {
    Element.prototype.releasePointerCapture = () => undefined;
  }

  if (typeof window.requestAnimationFrame !== 'function') {
    window.requestAnimationFrame = (callback) => window.setTimeout(() => callback(Date.now()), 16);
    window.cancelAnimationFrame = (handle) => window.clearTimeout(handle);
  }
}
