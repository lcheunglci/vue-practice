<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import { VMenu, VBtn, VIcon, VTextField, VCard, VCardTitle, VCardText, VCardActions, VList, VListItem, VListItemTitle, VListItemSubtitle, VDivider, VAlert } from 'vuetify/components'
import { useReminderStore } from './stores/reminder'

// State
const showReminderModal = ref(false)
const selectedDate = ref(new Date())
const selectedDateStr = ref(new Date().toISOString().split('T')[0])
const reminderDescription = ref('')
const formError = ref('')

// Reminder store (persisted to localStorage via pinia-plugin-persistedstate)
const reminderStore = useReminderStore()
const { upcomingReminders, overdueReminders } = storeToRefs(reminderStore)

// Methods
const openReminderModal = () => {
  showReminderModal.value = true
  // Reset form
  selectedDate.value = new Date()
  selectedDateStr.value = new Date().toISOString().split('T')[0]
  reminderDescription.value = ''
  formError.value = ''
}

const closeReminderModal = () => {
  showReminderModal.value = false
}

const addReminder = () => {
  const description = reminderDescription.value.trim()

  if (!description) {
    formError.value = 'Please enter a reminder description.'
    return
  }

  if (!selectedDateStr.value) {
    formError.value = 'Please select a due date.'
    return
  }

  reminderStore.addReminder(description, selectedDateStr.value)
  closeReminderModal()
}

const deleteReminder = (id: string) => {
  reminderStore.deleteReminder(id)
}

const formatDate = (dateString: string) => {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
  return new Date(dateString).toLocaleDateString(undefined, options)
}

const formatTime = (dateString: string) => {
  const date = new Date(dateString)
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// Keyboard shortcuts: Ctrl+N to add reminder, Escape to close modal
const handleKeyDown = (e: KeyboardEvent) => {
  if (e.ctrlKey && e.key === 'n') {
    openReminderModal()
  } else if (e.key === 'Escape' && showReminderModal.value) {
    closeReminderModal()
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeyDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <v-container class="mt-6">
    <v-card class="mb-6">
      <v-card-title class="d-flex align-center">
        Upcoming Reminders
        <v-spacer />
        <v-btn color="primary" aria-label="Add reminder" @click="openReminderModal">
          <v-icon start>mdi-plus</v-icon>
          Add Reminder
        </v-btn>
      </v-card-title>
      <v-card-text>
        <v-list v-if="upcomingReminders.length">
          <v-list-item v-for="reminder in upcomingReminders" :key="reminder.id">
            <v-list-item-title>{{ reminder.description }}</v-list-item-title>
            <v-list-item-subtitle>
              {{ formatDate(reminder.date) }} at {{ formatTime(reminder.date) }}
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Delete" @click="deleteReminder(reminder.id)">
                <v-icon>mdi-delete</v-icon>
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <v-alert v-else type="info" variant="tonal">No upcoming reminders</v-alert>
      </v-card-text>
    </v-card>

    <v-card class="mb-6">
      <v-card-title>Overdue Reminders</v-card-title>
      <v-card-text>
        <v-list v-if="overdueReminders.length">
          <v-list-item v-for="reminder in overdueReminders" :key="reminder.id">
            <v-list-item-title>{{ reminder.description }}</v-list-item-title>
            <v-list-item-subtitle>
              {{ formatDate(reminder.date) }} at {{ formatTime(reminder.date) }}
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Delete" @click="deleteReminder(reminder.id)">
                <v-icon>mdi-delete</v-icon>
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <v-alert v-else type="warning" variant="tonal">No overdue reminders</v-alert>
      </v-card-text>
    </v-card>

    <v-dialog v-model="showReminderModal" max-width="480">
      <v-card>
        <v-card-title>Add Reminder</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="reminderDescription"
            label="Description"
            placeholder="e.g. Credit card bill due"
            class="mb-3"
          />
          <v-text-field v-model="selectedDateStr" label="Due date" type="date" />
          <v-alert v-if="formError" type="error" variant="tonal" class="mt-3">
            {{ formError }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeReminderModal">Cancel</v-btn>
          <v-btn color="primary" @click="addReminder">Add</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>