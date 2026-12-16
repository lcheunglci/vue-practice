import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import { nextTick } from 'vue';
import BudgetView from '../budget-view.vue';
import { useBudgetStore } from '../stores/budget';
import { createTestPinia } from './helpers';

function mountView() {
  const pinia = createTestPinia();
  const store = useBudgetStore();
  const wrapper = mount(BudgetView, {
    attachTo: document.body,
    global: {
      plugins: [pinia, createVuetify()],
    },
  });

  return { wrapper, store };
}

function findButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find((item) => item.text().includes(label));
  if (!button) {
    throw new Error(`Button not found: ${label}`);
  }
  return button;
}

describe('BudgetView', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('starts empty instead of auto-loading sample data', () => {
    const { wrapper, store } = mountView();

    expect(store.transactions).toHaveLength(0);
    expect(wrapper.text()).toContain('No statement loaded');
    expect(wrapper.text()).not.toContain('Spending Breakdown by Date');

    wrapper.unmount();
  });

  it('loads sample data only when requested', async () => {
    const { wrapper, store } = mountView();

    await findButton(wrapper, 'Load sample data').trigger('click');

    expect(store.transactions.length).toBeGreaterThan(0);
    expect(wrapper.text()).not.toContain('No statement loaded');
    expect(wrapper.text()).toContain('Spending Breakdown by Date');

    wrapper.unmount();
  });

  it('requires confirmation before clearing the statement', async () => {
    const { wrapper, store } = mountView();

    await findButton(wrapper, 'Load sample data').trigger('click');
    await findButton(wrapper, 'Clear statement').trigger('click');
    await nextTick();

    // Opening the dialog must not remove anything yet.
    expect(store.transactions.length).toBeGreaterThan(0);

    const confirm = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Clear',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });

    confirm.click();
    await nextTick();

    expect(store.transactions).toHaveLength(0);
    expect(wrapper.text()).toContain('No statement loaded');

    wrapper.unmount();
  });
});
