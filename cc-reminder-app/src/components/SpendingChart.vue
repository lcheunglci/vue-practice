<script setup lang="ts">
import { computed } from 'vue';
import { formatCurrency } from '../lib/format';

const props = defineProps<{
  entries: ReadonlyArray<readonly [string, number]>;
}>();

const CHART_COLORS = [
  '#1976D2',
  '#2E7D32',
  '#EF6C00',
  '#C2185B',
  '#6A1B9A',
  '#00838F',
  '#5D4037',
  '#455A64',
  '#D32F2F',
  '#0277BD',
];

interface ChartSegment {
  category: string;
  amount: number;
  percentage: number;
  offset: number;
  color: string;
}

const positiveEntries = computed(() => props.entries.filter(([, amount]) => amount > 0));

const positiveTotal = computed(() =>
  positiveEntries.value.reduce((sum, [, amount]) => sum + amount, 0),
);

const segments = computed<ChartSegment[]>(() => {
  if (positiveTotal.value <= 0) return [];

  let offset = 0;
  return positiveEntries.value.map(([category, amount], index) => {
    const percentage = (amount / positiveTotal.value) * 100;
    const segment: ChartSegment = {
      category,
      amount,
      percentage,
      offset,
      color: CHART_COLORS[index % CHART_COLORS.length]!,
    };
    offset += percentage;
    return segment;
  });
});

const hasNonPositiveEntries = computed(() => props.entries.some(([, amount]) => amount <= 0));

const accessibleLabel = computed(() => {
  if (segments.value.length === 0) {
    return 'Spending by category chart: no positive spending categories to display.';
  }

  const details = segments.value
    .map(
      (segment) =>
        `${segment.category} ${formatCurrency(segment.amount)} (${formatPercentage(segment.percentage)})`,
    )
    .join(', ');

  return `Spending by category chart: ${details}`;
});

function formatPercentage(value: number): string {
  return `${value.toFixed(1)}%`;
}
</script>

<template>
  <div class="spending-chart">
    <v-alert v-if="segments.length === 0" type="info" variant="tonal">
      No positive spending categories to chart.
    </v-alert>

    <div v-else class="d-flex flex-wrap align-center justify-center ga-6">
      <svg class="spending-chart__svg" viewBox="0 0 42 42" role="img" :aria-label="accessibleLabel">
        <title>{{ accessibleLabel }}</title>
        <circle
          class="spending-chart__track"
          cx="21"
          cy="21"
          r="15.9155"
          fill="transparent"
          stroke-width="6"
        />
        <g transform="rotate(-90 21 21)">
          <circle
            v-for="segment in segments"
            :key="segment.category"
            cx="21"
            cy="21"
            r="15.9155"
            fill="transparent"
            :stroke="segment.color"
            stroke-width="6"
            pathLength="100"
            :stroke-dasharray="`${segment.percentage} ${100 - segment.percentage}`"
            :stroke-dashoffset="-segment.offset"
          >
            <title>
              {{ segment.category }}: {{ formatCurrency(segment.amount) }} ({{
                formatPercentage(segment.percentage)
              }})
            </title>
          </circle>
        </g>
        <text x="21" y="19.5" text-anchor="middle" class="spending-chart__total-label">Total</text>
        <text x="21" y="24.5" text-anchor="middle" class="spending-chart__total-value">
          {{ formatCurrency(positiveTotal) }}
        </text>
      </svg>

      <ul class="spending-chart__legend" aria-label="Spending chart legend">
        <li v-for="segment in segments" :key="segment.category" class="spending-chart__legend-item">
          <span
            class="spending-chart__swatch"
            :style="{ backgroundColor: segment.color }"
            aria-hidden="true"
          />
          <span class="font-weight-medium">{{ segment.category }}</span>
          <span class="text-medium-emphasis">
            {{ formatCurrency(segment.amount) }} ({{ formatPercentage(segment.percentage) }})
          </span>
        </li>
      </ul>
    </div>

    <p v-if="hasNonPositiveEntries" class="text-body-2 text-medium-emphasis mt-3 mb-0">
      Chart shows categories with positive amounts. See Spending Categories for all totals.
    </p>
  </div>
</template>

<style scoped>
.spending-chart__svg {
  width: 200px;
  height: 200px;
  flex: 0 0 auto;
}

.spending-chart__track {
  stroke: rgba(var(--v-border-color), var(--v-border-opacity));
}

.spending-chart__total-label {
  fill: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 3px;
  font-weight: 500;
}

.spending-chart__total-value {
  fill: rgb(var(--v-theme-on-surface));
  font-size: 3.4px;
  font-weight: 700;
}

.spending-chart__legend {
  list-style: none;
  padding: 0;
  margin: 0;
  min-width: 220px;
}

.spending-chart__legend-item {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 4px 0;
}

.spending-chart__swatch {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex: 0 0 auto;
}
</style>
