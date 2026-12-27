<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue';
import ReminderView from './reminder-view.vue';
import BackupView from './backup-view.vue';
import 'vuetify/styles';

// The budget view pulls in the CSV parser, so only load it when its tab
// is first opened instead of shipping it in the initial bundle.
const BudgetView = defineAsyncComponent(() => import('./budget-view.vue'));

const tab = ref('reminders');

function scrollToTop(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
</script>

<template>
  <v-app>
    <v-app-bar app color="primary" dark>
      <v-toolbar-title tag="h1" class="text-h5">CC Reminder & Budget App</v-toolbar-title>
      <v-spacer />
      <v-btn icon aria-label="Back to top" @click="scrollToTop">
        <v-icon aria-hidden="true">$home</v-icon>
      </v-btn>
    </v-app-bar>

    <v-main>
      <v-tabs v-model="tab" color="primary" class="px-4 mt-4" aria-label="Main sections">
        <v-tab value="reminders">
          <v-icon start aria-hidden="true">$bellOutline</v-icon>
          Reminders
        </v-tab>
        <v-tab value="budget">
          <v-icon start aria-hidden="true">$chartPie</v-icon>
          Budget
        </v-tab>
        <v-tab value="backup">
          <v-icon start aria-hidden="true">$databaseOutline</v-icon>
          Backup
        </v-tab>
      </v-tabs>

      <v-window v-model="tab">
        <v-window-item value="reminders">
          <ReminderView />
        </v-window-item>
        <v-window-item value="budget">
          <BudgetView />
        </v-window-item>
        <v-window-item value="backup">
          <BackupView />
        </v-window-item>
      </v-window>
    </v-main>
  </v-app>
</template>
