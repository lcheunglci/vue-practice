import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { createVuetify } from 'vuetify'
import 'vuetify/styles'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'

const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: 'dark',
  },
})

const app = createApp(App)
app.use(vuetify)
app.use(router)

app.config.errorHandler = (err, _instance, info) => {
  try {
    window.reportApi?.logError?.('error', String(err), { source: 'vue', info })
  } catch {
    // never let logging take the renderer down
  }
}

app.config.warnHandler = (warning, _instance, info) => {
  try {
    if (String(warning) !== '') {
      window.reportApi?.logError?.('warn', String(warning), { source: 'vue', info })
    }
  } catch {
    // never let logging take the renderer down
  }
}

app.mount('#app')
