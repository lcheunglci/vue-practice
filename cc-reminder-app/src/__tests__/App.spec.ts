import { describe, it, expect, vi } from 'vitest'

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

  it('scrolls back to the top when the home button is clicked', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const pinia = createPinia()
    pinia.use(piniaPluginPersistedstate)

    const wrapper = mount(App, {
      global: {
        plugins: [pinia, createVuetify()],
      },
    })

    await wrapper.get('[aria-label="Back to top"]').trigger('click')

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    scrollTo.mockRestore()
  })
})
