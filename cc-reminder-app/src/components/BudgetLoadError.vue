<script setup lang="ts">
import { computed, inject } from 'vue';
import { BUDGET_LOAD_RETRY_KEY } from '../lib/budgetLoader';

const props = defineProps<{
  error?: unknown;
}>();

const retry = inject(BUDGET_LOAD_RETRY_KEY, () => {
  window.location.reload();
});

const errorDetail = computed(() => {
  if (props.error instanceof Error) return props.error.message;
  if (typeof props.error === 'string') return props.error;
  return '';
});
</script>

<template>
  <v-container class="mt-6">
    <v-card
      variant="outlined"
      class="pa-4 text-center"
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
    >
      <h2 class="text-h6 mb-2">Could not load Budget view</h2>
      <p class="text-body-2 text-medium-emphasis mb-2">
        Something went wrong while loading the budget. Check your connection and try again.
      </p>
      <p v-if="errorDetail" class="text-body-2 text-medium-emphasis mb-4">
        {{ errorDetail }}
      </p>
      <v-btn color="primary" @click="retry">Retry</v-btn>
    </v-card>
  </v-container>
</template>
