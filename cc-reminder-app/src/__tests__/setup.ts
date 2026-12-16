import { vi } from 'vitest';

// jsdom does not implement ResizeObserver, which Vuetify's layout components use.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

vi.stubGlobal('ResizeObserver', ResizeObserverStub);

// jsdom does not implement visualViewport, which Vuetify's overlay
// positioning reads when a dialog opens.
vi.stubGlobal('visualViewport', {
  scale: 1,
  offsetLeft: 0,
  offsetTop: 0,
  addEventListener: () => {},
  removeEventListener: () => {},
});
