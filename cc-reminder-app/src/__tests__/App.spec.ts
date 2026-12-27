import { describe, it, expect, vi, beforeEach } from 'vitest';

import { flushPromises, mount } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import { createPinia } from 'pinia';
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate';
import App from '../App.vue';

function mountApp() {
  const pinia = createPinia();
  pinia.use(piniaPluginPersistedstate);

  return mount(App, {
    global: {
      plugins: [pinia, createVuetify()],
    },
  });
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('mounts renders properly', () => {
    const wrapper = mountApp();
    expect(wrapper.text()).toContain('CC Reminder & Budget App');
    expect(wrapper.get('h1').text()).toContain('CC Reminder & Budget App');
    expect(wrapper.find('[aria-label="Main sections"]').exists()).toBe(true);
  });

  it('shows reminders first and lazy-loads the budget view', async () => {
    const wrapper = mountApp();

    expect(wrapper.text()).toContain('Upcoming Reminders');
    expect(wrapper.text()).not.toContain('Budget Overview');

    const budgetTab = wrapper.findAll('.v-tab').find((tab) => tab.text().includes('Budget'));
    expect(budgetTab).toBeTruthy();

    await budgetTab!.trigger('click');
    await flushPromises();

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('Budget Overview');
    });
  });

  it('shows the backup view when its tab is clicked', async () => {
    const wrapper = mountApp();

    const backupTab = wrapper.findAll('.v-tab').find((tab) => tab.text().includes('Backup'));
    expect(backupTab).toBeTruthy();

    await backupTab!.trigger('click');
    await flushPromises();

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('Backup & Restore');
    });
  });

  it('scrolls back to the top when the home button is clicked', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const wrapper = mountApp();

    await wrapper.get('[aria-label="Back to top"]').trigger('click');

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    scrollTo.mockRestore();
  });
});
