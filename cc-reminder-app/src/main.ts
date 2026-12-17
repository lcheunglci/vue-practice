import { createApp } from 'vue';
import App from './App.vue';
import { createVuetify } from 'vuetify';
import { aliases as mdiAliases, mdi } from 'vuetify/iconsets/mdi-svg';
import { createPinia } from 'pinia';
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate';
import { iconAliases } from './lib/icons';

const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);
const vuetify = createVuetify({
  icons: {
    defaultSet: 'mdi',
    aliases: {
      ...mdiAliases,
      ...iconAliases,
    },
    sets: {
      mdi,
    },
  },
  theme: {
    defaultTheme: 'light',
  },
});

const app = createApp(App);
app.use(pinia);
app.use(vuetify);

app.mount('#app');
