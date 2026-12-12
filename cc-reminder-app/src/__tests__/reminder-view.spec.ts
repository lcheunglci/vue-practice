import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { nextTick } from 'vue'
import ReminderView from '../reminder-view.vue'
import { createTestPinia } from './helpers'

describe('ReminderView keyboard shortcuts', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
  })

  it('opens the reminder dialog and prevents the browser default for Ctrl+N', async () => {
    const wrapper = mount(ReminderView, {
      attachTo: document.body,
      global: {
        plugins: [createTestPinia(), createVuetify()],
      },
    })

    const event = new KeyboardEvent('keydown', {
      key: 'n',
      ctrlKey: true,
      cancelable: true,
    })
    document.dispatchEvent(event)
    await nextTick()

    expect(event.defaultPrevented).toBe(true)
    await vi.waitFor(() => {
      expect(document.body.querySelector('input[type="date"]')).not.toBeNull()
    })

    wrapper.unmount()
  })

  it('treats an uppercase N as the Ctrl+N shortcut', async () => {
    const wrapper = mount(ReminderView, {
      attachTo: document.body,
      global: {
        plugins: [createTestPinia(), createVuetify()],
      },
    })

    // Caps Lock produces "N", which should still be treated as the shortcut.
    const event = new KeyboardEvent('keydown', {
      key: 'N',
      ctrlKey: true,
      cancelable: true,
    })
    document.dispatchEvent(event)
    await nextTick()

    expect(event.defaultPrevented).toBe(true)
    await vi.waitFor(() => {
      expect(document.body.querySelector('input[type="date"]')).not.toBeNull()
    })

    wrapper.unmount()
  })
})
