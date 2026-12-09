import { vi } from 'vitest'

// jsdom does not implement ResizeObserver, which Vuetify's layout components use.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

vi.stubGlobal('ResizeObserver', ResizeObserverStub)
