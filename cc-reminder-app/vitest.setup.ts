// Mocks Vuetify components used by reminder-view.vue and budget-view.vue
// to prevent jsdom from trying to resolve node_modules CSS imports during tests
import { defineTestComponent } from '@vue/test-utils'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!DOCTYPE html><div id="app"></div>')
global.window = dom.window
global.document = dom.window.document
global.navigator = dom.window.navigator

// Minimal mocks for Vuetify components referenced in reminder-view.vue
class VMenu extends HTMLElement {}
class VBtn extends HTMLElement {}
class VIcon extends HTMLElement {}
class VTextField extends HTMLElement {}
class VCard extends HTMLElement {}
class VCardTitle extends HTMLElement {}
class VCardText extends HTMLElement {}
class VCardActions extends HTMLElement {}
class VList extends HTMLElement {}
class VListItem extends HTMLElement {}
class VListItemTitle extends HTMLElement {}
class VListItemSubtitle extends HTMLElement {}
class VDivider extends HTMLElement {}
class VAlert extends HTMLElement {}

// Register them
for (const cls of ['VMenu', 'VBtn', 'VIcon', 'VTextField', 'VCard', 'VCardTitle', 'VCardText', 'VCardActions', 'VList', 'VListItem', 'VListItemTitle', 'VListItemSubtitle', 'VDivider', 'VAlert']) {
  const el = document.createElement(cls)
  el.attachShadow({ mode: 'open' })
  Object.assign(el, { templateHtml: '' })
  // Attach shadow DOM content
  el.shadowRoot.innerHTML = '<p></p>'
  window[cls] = el
}

// Inline the CSS that causes "Unknown file extension" errors
window.__CSS_MOCK = true
