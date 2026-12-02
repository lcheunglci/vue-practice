import { vi } from 'vitest'

// Mock Vuetify components used in reminder-view.vue
vi.mock('vuetify/components/VMenu', () => ({
  default: {
    template: '<div class="mock-v-menu"></div>',
  },
}))

vi.mock('vuetify/components/VBtn', () => ({
  default: {
    template: '<button class="mock-v-btn">Mock Button</button>',
  },
}))

vi.mock('vuetify/components/VIcon', () => ({
  default: {
    template: '<span class="mock-v-icon">Icon</span>',
  },
}))

vi.mock('vuetify/components/VTextField', () => ({
  default: {
    template: '<input class="mock-v-text-field" placeholder="e.g. Credit card bill due">',
  },
}))

vi.mock('vuetify/components/VCard', () => ({
  default: {
    template: '<div class="mock-v-card">Card content</div>',
  },
}))

vi.mock('vuetify/components/VCardTitle', () => ({
  default: {
    template: '<h3 class="mock-v-card-title">Card Title</h3>',
  },
}))

vi.mock('vuetify/components/VCardText', () => ({
  default: {
    template: '<p class="mock-v-card-text">Card text</p>',
  },
}))

// Mock the rest of the Vuetify components referenced in budget-view.vue as well
vi.mock('vuetify/components/Chart', () => ({
  default: {
    template: '<div class="mock-v-chart">Chart component</div>',
  },
}))

// Add this to the test config to load these mocks