import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createVuetify } from 'vuetify';
import { createPinia } from 'pinia';
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate';
import App from '../App.vue';
import BudgetLoadError from '../components/BudgetLoadError.vue';
import { BUDGET_LOAD_RETRY_KEY } from '../lib/budgetLoader';

const loadBudgetModule = vi.hoisted(() => vi.fn());

vi.mock('../budget-view.vue', async () => {
  const component = await loadBudgetModule();
  return { default: component };
});

function mountApp() {
  const pinia = createPinia();
  pinia.use(piniaPluginPersistedstate);

  return mount(App, {
    global: {
      plugins: [pinia, createVuetify()],
    },
  });
}

function findTab(wrapper: VueWrapper, label: string) {
  const tab = wrapper.findAll('.v-tab').find((item) => item.text().includes(label));
  if (!tab) {
    throw new Error(`Tab not found: ${label}`);
  }
  return tab;
}

function findRetryButton(wrapper: VueWrapper) {
  const button = wrapper.findAll('button').find((item) => item.text().trim() === 'Retry');
  if (!button) {
    throw new Error('Retry button not found');
  }
  return button;
}

describe('Lazy Budget view fallbacks', () => {
  beforeEach(() => {
    localStorage.clear();
    loadBudgetModule.mockReset();
  });

  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('shows a loading fallback while the budget chunk is pending', async () => {
    loadBudgetModule.mockReturnValue(new Promise(() => {}));
    const wrapper = mountApp();

    await findTab(wrapper, 'Budget').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Loading Budget view...');
    expect(wrapper.find('[role="status"][aria-live="polite"]').exists()).toBe(true);

    wrapper.unmount();
  });

  it('shows a timeout error with a retry action when loading takes too long', async () => {
    vi.useFakeTimers();
    loadBudgetModule.mockReturnValue(new Promise(() => {}));
    const wrapper = mountApp();

    await findTab(wrapper, 'Budget').trigger('click');
    await nextTick();

    expect(wrapper.text()).toContain('Loading Budget view...');

    await vi.advanceTimersByTimeAsync(10_000);
    await nextTick();

    expect(wrapper.text()).toContain('Could not load Budget view');
    expect(wrapper.text()).toContain('timed out after 10000ms');
    expect(wrapper.find('[role="alert"][aria-live="assertive"]').exists()).toBe(true);

    wrapper.unmount();
  });

  it('restarts the budget chunk load when Retry is clicked', async () => {
    vi.useFakeTimers();
    loadBudgetModule.mockReturnValue(new Promise(() => {}));
    const wrapper = mountApp();

    await findTab(wrapper, 'Budget').trigger('click');
    await nextTick();
    await vi.advanceTimersByTimeAsync(10_000);
    await nextTick();

    expect(wrapper.text()).toContain('Could not load Budget view');

    await findRetryButton(wrapper).trigger('click');
    await nextTick();

    expect(wrapper.text()).toContain('Loading Budget view...');
    expect(wrapper.text()).not.toContain('Could not load Budget view');

    await vi.advanceTimersByTimeAsync(10_000);
    await nextTick();

    expect(wrapper.text()).toContain('Could not load Budget view');

    wrapper.unmount();
  });

  it('invokes the provided retry callback from the error component', async () => {
    const retry = vi.fn();
    const wrapper = mount(BudgetLoadError, {
      props: { error: new Error('Chunk failed') },
      global: {
        plugins: [createVuetify()],
        provide: { [BUDGET_LOAD_RETRY_KEY]: retry },
      },
    });

    expect(wrapper.text()).toContain('Could not load Budget view');
    expect(wrapper.text()).toContain('Chunk failed');

    await wrapper.get('button').trigger('click');

    expect(retry).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });
});
