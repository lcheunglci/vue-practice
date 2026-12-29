import type { InjectionKey } from 'vue';

/** Provided by App so the async Budget error fallback can retry the chunk load. */
export const BUDGET_LOAD_RETRY_KEY: InjectionKey<() => void> = Symbol('budget-load-retry');
