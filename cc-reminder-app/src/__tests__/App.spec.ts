import { describe, it, expect } from 'vitest'

import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import App from '../App.vue'

describe('App', () => {
  it('mounts renders properly', () => {
    const pinia = createPinia()
    pinia.use(piniaPluginPersistedstate)

    const wrapper = mount(App, {
      global: {
        plugins: [pinia, createVuetify()],
      },
    })
    expect(wrapper.text()).toContain('CC Reminder & Budget App')
  })
})
