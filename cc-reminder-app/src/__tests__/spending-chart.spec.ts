import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import SpendingChart from '../components/SpendingChart.vue';
import { formatCurrency } from '../lib/format';

function mountChart(entries: Array<[string, number]>) {
  return mount(SpendingChart, {
    props: { entries },
    global: {
      plugins: [createVuetify()],
    },
  });
}

describe('SpendingChart', () => {
  it('renders donut segments and accessible category values', () => {
    const wrapper = mountChart([
      ['Food', 60],
      ['Utilities', 40],
    ]);

    const svg = wrapper.get('svg[role="img"]');
    const label = svg.attributes('aria-label');
    expect(label).toContain(`Food ${formatCurrency(60)} (60.0%)`);
    expect(label).toContain(`Utilities ${formatCurrency(40)} (40.0%)`);

    const circles = svg.findAll('circle');
    expect(circles).toHaveLength(3);
    expect(circles[1]!.attributes('stroke-dasharray')).toBe('60 40');
    expect(circles[2]!.attributes('stroke-dasharray')).toBe('40 60');
    expect(circles[2]!.attributes('stroke-dashoffset')).toBe('-60');

    const legendItems = wrapper.get('ul[aria-label="Spending chart legend"]').findAll('li');
    expect(legendItems).toHaveLength(2);
    expect(legendItems[0]!.text()).toContain('Food');
    expect(legendItems[0]!.text()).toContain(formatCurrency(60));
    expect(legendItems[0]!.text()).toContain('60.0%');
    expect(legendItems[1]!.text()).toContain('Utilities');
    expect(legendItems[1]!.text()).toContain(formatCurrency(40));
    expect(legendItems[1]!.text()).toContain('40.0%');
    expect(wrapper.text()).toContain(formatCurrency(100));

    wrapper.unmount();
  });

  it('renders a graceful empty state when there are no categories', () => {
    const wrapper = mountChart([]);

    expect(wrapper.find('svg[role="img"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('No positive spending categories to chart.');

    wrapper.unmount();
  });

  it('charts positive categories and notes non-positive totals', () => {
    const wrapper = mountChart([
      ['Food', 10],
      ['Income', -2],
    ]);

    const label = wrapper.get('svg[role="img"]').attributes('aria-label');
    expect(label).toContain(`Food ${formatCurrency(10)} (100.0%)`);
    expect(label).not.toContain('Income');
    expect(wrapper.text()).toContain(
      'Chart shows categories with positive amounts. See Spending Categories for all totals.',
    );

    wrapper.unmount();
  });
});
