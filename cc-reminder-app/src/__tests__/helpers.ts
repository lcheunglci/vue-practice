import { createApp } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate';

/** Create a Pinia instance with the persistence plugin installed and active. */
export function createTestPinia() {
  const pinia = createPinia();
  pinia.use(piniaPluginPersistedstate);
  // Pinia only applies queued plugins once it is installed on an app.
  createApp({}).use(pinia);
  setActivePinia(pinia);
  return pinia;
}
