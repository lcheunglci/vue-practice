import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import { nextTick } from 'vue';
import ReminderView from '../reminder-view.vue';
import { useReminderStore } from '../stores/reminder';
import { addDaysToDateKey, toDateKey } from '../lib/date';
import { createTestPinia } from './helpers';

function mountView() {
  const pinia = createTestPinia();
  const store = useReminderStore();
  const wrapper = mount(ReminderView, {
    attachTo: document.body,
    global: {
      plugins: [pinia, createVuetify()],
    },
  });

  return { wrapper, store };
}

async function openAddDialog(wrapper: VueWrapper) {
  await wrapper.get('[aria-label="Add reminder"]').trigger('click');
  await vi.waitFor(() => {
    expect(document.body.querySelector('input[type="date"]')).not.toBeNull();
  });
}

function setInput(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function pressEnter(target: EventTarget) {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

function getDialogButton(label: string): HTMLButtonElement {
  const button = Array.from(document.body.querySelectorAll('button')).find(
    (item) => item.textContent?.trim() === label,
  );
  if (!button) {
    throw new Error(`Dialog button not found: ${label}`);
  }
  return button;
}

async function waitForDialogToClose(wrapper: VueWrapper) {
  await vi.waitFor(() => {
    expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(false);
  });
}

async function waitForDeleteDialogToClose(wrapper: VueWrapper) {
  await vi.waitFor(() => {
    expect(wrapper.findAllComponents({ name: 'VDialog' })[2]!.props('modelValue')).toBe(false);
  });
}

async function openEditDialog(wrapper: VueWrapper) {
  await wrapper.get('[aria-label="Edit reminder"]').trigger('click');
  await vi.waitFor(() => {
    expect(document.body.querySelector('input[type="date"]')).not.toBeNull();
  });
}

async function snoozeViaMenu(wrapper: VueWrapper, label: string) {
  await wrapper.get('[aria-label="Snooze reminder"]').trigger('click');
  await nextTick();
  const item = await vi.waitFor(() => {
    const found = Array.from(
      document.body.querySelectorAll<HTMLElement>('.v-list-item, [role="menuitem"]'),
    ).find((element) => element.textContent?.trim().includes(label));
    expect(found).toBeTruthy();
    return found as HTMLElement;
  });
  item.click();
  await nextTick();
}

function getRepeatSelect(): HTMLSelectElement {
  const select = document.body.querySelector<HTMLSelectElement>('#reminder-recurrence');
  if (!select) {
    throw new Error('Repeat select not found');
  }
  return select;
}

function setSelect(input: HTMLSelectElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function waitForSnoozeDialog() {
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain('Snooze Reminder');
    expect(document.body.querySelector('input[type="date"]')).not.toBeNull();
  });
}

describe('ReminderView keyboard shortcuts', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('opens the reminder dialog and prevents the browser default for Ctrl+N', async () => {
    const wrapper = mount(ReminderView, {
      attachTo: document.body,
      global: {
        plugins: [createTestPinia(), createVuetify()],
      },
    });

    const event = new KeyboardEvent('keydown', {
      key: 'n',
      ctrlKey: true,
      cancelable: true,
    });
    document.dispatchEvent(event);
    await nextTick();

    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => {
      expect(document.body.querySelector('input[type="date"]')).not.toBeNull();
    });

    wrapper.unmount();
  });

  it('treats an uppercase N as the Ctrl+N shortcut', async () => {
    const wrapper = mount(ReminderView, {
      attachTo: document.body,
      global: {
        plugins: [createTestPinia(), createVuetify()],
      },
    });

    // Caps Lock produces "N", which should still be treated as the shortcut.
    const event = new KeyboardEvent('keydown', {
      key: 'N',
      ctrlKey: true,
      cancelable: true,
    });
    document.dispatchEvent(event);
    await nextTick();

    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => {
      expect(document.body.querySelector('input[type="date"]')).not.toBeNull();
    });

    wrapper.unmount();
  });

  it('ignores Enter when the reminder dialog is closed', async () => {
    const { wrapper, store } = mountView();

    const event = pressEnter(document.body);
    await nextTick();

    expect(event.defaultPrevented).toBe(false);
    expect(store.reminders).toHaveLength(0);
    expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(false);

    wrapper.unmount();
  });
});

describe('ReminderView form flows', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('uses a semantic form with field rules and a live notification status', async () => {
    const { wrapper } = mountView();

    expect(wrapper.find('[role="status"][aria-live="polite"]').exists()).toBe(true);

    await openAddDialog(wrapper);

    const form = wrapper.findComponent({ name: 'VForm' });
    expect(form.exists()).toBe(true);
    const fields = form.findAllComponents({ name: 'VTextField' });
    const descriptionField = fields.find((field) => field.props('label') === 'Description');
    const dueDateField = fields.find((field) => field.props('label') === 'Due date');
    expect(descriptionField).toBeTruthy();
    expect(dueDateField).toBeTruthy();
    expect(descriptionField!.props('rules')).toHaveLength(1);
    expect(dueDateField!.props('rules')).toHaveLength(1);
    expect(getRepeatSelect()).toBeTruthy();
    expect(document.body.querySelector('#reminder-dialog-title')?.textContent).toContain(
      'Add Reminder',
    );

    await form.trigger('submit');
    await nextTick();

    expect(document.body.textContent).toContain('Please enter a reminder description.');

    wrapper.unmount();
  });

  it('shows validation when the description is empty', async () => {
    const { wrapper, store } = mountView();

    await openAddDialog(wrapper);
    getDialogButton('Add').click();
    await nextTick();

    expect(document.body.textContent).toContain('Please enter a reminder description.');
    expect(store.reminders).toHaveLength(0);
    expect(document.body.querySelector('input[type="date"]')).not.toBeNull();

    wrapper.unmount();
  });

  it('shows validation when the due date is empty', async () => {
    const { wrapper, store } = mountView();

    await openAddDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    const dateInput = document.body.querySelector('input[type="date"]') as HTMLInputElement;
    setInput(descriptionInput, 'Pay card');
    setInput(dateInput, '');
    getDialogButton('Add').click();
    await nextTick();

    expect(document.body.textContent).toContain('Please select a due date.');
    expect(store.reminders).toHaveLength(0);
    expect(document.body.querySelector('input[type="date"]')).not.toBeNull();

    wrapper.unmount();
  });

  it('focuses the description field whenever the add dialog opens', async () => {
    const { wrapper } = mountView();

    await openAddDialog(wrapper);
    await vi.waitFor(() => {
      const descriptionInput = document.body.querySelector(
        'input[type="text"]',
      ) as HTMLInputElement | null;
      expect(descriptionInput).not.toBeNull();
      expect(document.activeElement).toBe(descriptionInput);
    });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();
    await waitForDialogToClose(wrapper);

    await openAddDialog(wrapper);
    await vi.waitFor(() => {
      const descriptionInput = document.body.querySelector(
        'input[type="text"]',
      ) as HTMLInputElement | null;
      expect(descriptionInput).not.toBeNull();
      expect(document.activeElement).toBe(descriptionInput);
    });

    wrapper.unmount();
  });

  it('highlights the newly added reminder', async () => {
    const { wrapper, store } = mountView();
    store.addReminder('Existing bill', toDateKey(new Date()));
    await nextTick();

    await openAddDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    setInput(descriptionInput, 'New bill');
    pressEnter(descriptionInput);
    await nextTick();

    expect(store.reminders).toHaveLength(2);
    const highlighted = wrapper.findAll('.reminder-item--added');
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0]!.text()).toContain('New bill');
    expect(highlighted[0]!.text()).not.toContain('Existing bill');

    await waitForDialogToClose(wrapper);
    wrapper.unmount();
  });

  it('returns focus to the Add Reminder button after adding', async () => {
    const { wrapper } = mountView();
    const addButton = wrapper.get('[aria-label="Add reminder"]');

    await openAddDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    setInput(descriptionInput, 'Pay card');
    pressEnter(descriptionInput);
    await nextTick();
    await waitForDialogToClose(wrapper);

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(addButton.element);
    });

    wrapper.unmount();
  });

  it('returns focus to the Add Reminder button after cancelling', async () => {
    const { wrapper } = mountView();
    const addButton = wrapper.get('[aria-label="Add reminder"]');

    await openAddDialog(wrapper);
    getDialogButton('Cancel').click();
    await nextTick();
    await waitForDialogToClose(wrapper);

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(addButton.element);
    });

    wrapper.unmount();
  });

  it('adds a reminder, closes the dialog, and renders it', async () => {
    const { wrapper, store } = mountView();
    const dueDate = toDateKey(new Date());

    await openAddDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    const dateInput = document.body.querySelector('input[type="date"]') as HTMLInputElement;
    setInput(descriptionInput, '  Pay card  ');
    setInput(dateInput, dueDate);
    getDialogButton('Add').click();
    await nextTick();

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.description).toBe('Pay card');
    expect(store.reminders[0]!.date).toBe(dueDate);
    expect(wrapper.text()).toContain('Pay card');
    await waitForDialogToClose(wrapper);

    wrapper.unmount();
  });

  it('adds a reminder when Enter is pressed in a field', async () => {
    const { wrapper, store } = mountView();
    const dueDate = toDateKey(new Date());

    await openAddDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    const dateInput = document.body.querySelector('input[type="date"]') as HTMLInputElement;
    setInput(descriptionInput, 'Pay card');
    setInput(dateInput, dueDate);

    const event = pressEnter(descriptionInput);
    await nextTick();

    expect(event.defaultPrevented).toBe(true);
    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.description).toBe('Pay card');
    expect(store.reminders[0]!.date).toBe(dueDate);
    expect(wrapper.text()).toContain('Pay card');
    await waitForDialogToClose(wrapper);

    wrapper.unmount();
  });

  it('shows validation when Enter is pressed with an empty description', async () => {
    const { wrapper, store } = mountView();

    await openAddDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;

    const event = pressEnter(descriptionInput);
    await nextTick();

    expect(event.defaultPrevented).toBe(true);
    expect(document.body.textContent).toContain('Please enter a reminder description.');
    expect(store.reminders).toHaveLength(0);
    expect(document.body.querySelector('input[type="date"]')).not.toBeNull();

    wrapper.unmount();
  });

  it('does not double-submit when Enter is pressed on a dialog button', async () => {
    const { wrapper, store } = mountView();

    await openAddDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    setInput(descriptionInput, 'Pay card');

    const addButton = getDialogButton('Add');
    const event = pressEnter(addButton);
    await nextTick();

    expect(event.defaultPrevented).toBe(false);
    expect(store.reminders).toHaveLength(0);

    addButton.click();
    await nextTick();

    expect(store.reminders).toHaveLength(1);
    await waitForDialogToClose(wrapper);

    wrapper.unmount();
  });

  it('closes the dialog with Escape', async () => {
    const { wrapper } = mountView();

    await openAddDialog(wrapper);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();

    await waitForDialogToClose(wrapper);

    wrapper.unmount();
  });

  it('deletes a reminder after confirmation', async () => {
    const { wrapper, store } = mountView();
    store.addReminder('Pay card', toDateKey(new Date()));
    await nextTick();

    await wrapper.get('[aria-label="Delete"]').trigger('click');
    await nextTick();

    expect(store.reminders).toHaveLength(1);
    expect(document.body.textContent).toContain('Delete reminder?');
    expect(document.body.textContent).toContain('This removes "Pay card"');
    expect(document.body.textContent).toContain('This cannot be undone.');

    getDialogButton('Delete').click();
    await nextTick();
    await waitForDeleteDialogToClose(wrapper);

    expect(store.reminders).toHaveLength(0);
    expect(wrapper.text()).toContain('No upcoming reminders');

    wrapper.unmount();
  });

  it('cancels reminder deletion and returns focus to the delete button', async () => {
    const { wrapper, store } = mountView();
    const reminder = store.addReminder('Pay card', toDateKey(new Date()));
    await nextTick();
    const deleteButton = wrapper.get('[aria-label="Delete"]');
    (deleteButton.element as HTMLElement).focus();

    await deleteButton.trigger('click');
    await nextTick();

    expect(document.body.textContent).toContain('Delete reminder?');
    expect(store.reminders).toHaveLength(1);

    getDialogButton('Cancel').click();
    await nextTick();
    await waitForDeleteDialogToClose(wrapper);

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.id).toBe(reminder.id);
    expect(wrapper.text()).toContain('Pay card');
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(deleteButton.element);
    });

    wrapper.unmount();
  });

  it('deletes reminders from overdue and completed lists after confirmation', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    store.addReminder('Late bill', addDaysToDateKey(today, -3));
    const completed = store.addReminder('Done bill', today);
    store.completeReminder(completed.id);
    await nextTick();

    expect(store.overdueReminders).toHaveLength(1);
    expect(store.completedReminders).toHaveLength(1);
    const deleteButtons = wrapper.findAll('[aria-label="Delete"]');
    expect(deleteButtons).toHaveLength(2);

    await deleteButtons[0]!.trigger('click');
    await nextTick();
    expect(document.body.textContent).toContain('This removes "Late bill"');
    getDialogButton('Delete').click();
    await nextTick();
    await waitForDeleteDialogToClose(wrapper);

    expect(store.overdueReminders).toHaveLength(0);
    expect(store.completedReminders).toHaveLength(1);
    expect(wrapper.text()).toContain('No overdue reminders');

    await wrapper.get('[aria-label="Delete"]').trigger('click');
    await nextTick();
    expect(document.body.textContent).toContain('This removes "Done bill"');
    getDialogButton('Delete').click();
    await nextTick();
    await waitForDeleteDialogToClose(wrapper);

    expect(store.completedReminders).toHaveLength(0);
    expect(wrapper.text()).not.toContain('Completed Reminders');

    wrapper.unmount();
  });

  it('adds a reminder with an optional recurrence schedule', async () => {
    const { wrapper, store } = mountView();
    const dueDate = toDateKey(new Date());

    await openAddDialog(wrapper);
    const repeatSelect = getRepeatSelect();
    expect(repeatSelect.value).toBe('none');
    setSelect(repeatSelect, 'weekly');
    await nextTick();
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    setInput(descriptionInput, 'Weekly bill');
    setInput(document.body.querySelector('input[type="date"]') as HTMLInputElement, dueDate);
    getDialogButton('Add').click();
    await nextTick();
    await waitForDialogToClose(wrapper);

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.recurrence).toBe('weekly');
    expect(wrapper.text()).toContain('Repeats weekly');

    wrapper.unmount();
  });

  it('duplicates a reminder from the list and highlights the copy', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    const original = store.addReminder('Pay card', today, 'monthly');
    store.completeReminder(original.id);
    await nextTick();

    await wrapper.get('[aria-label="Duplicate reminder"]').trigger('click');
    await nextTick();

    expect(store.reminders).toHaveLength(3);
    const duplicate = store.reminders[2]!;
    expect(duplicate.id).not.toBe(original.id);
    expect(duplicate.description).toBe('Pay card');
    expect(duplicate.date).toBe(today);
    expect(duplicate.recurrence).toBe('monthly');
    expect(duplicate.completedAt).toBeNull();
    expect(duplicate.notifiedOn).toBeNull();
    expect(wrapper.findAll('.reminder-item--added')).toHaveLength(1);
    expect(wrapper.get('.reminder-item--added').text()).toContain('Repeats monthly');

    wrapper.unmount();
  });
});

describe('ReminderView editing and snoozing', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('edits a reminder through the shared dialog without changing its identity', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    const tomorrow = addDaysToDateKey(today, 1);
    const reminder = store.addReminder('Pay card', today);
    const originalId = reminder.id;
    const originalCreatedAt = reminder.createdAt;
    await nextTick();

    await openEditDialog(wrapper);

    expect(document.body.textContent).toContain('Edit Reminder');
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    const dateInput = document.body.querySelector('input[type="date"]') as HTMLInputElement;
    expect(descriptionInput.value).toBe('Pay card');
    expect(dateInput.value).toBe(today);
    expect(getDialogButton('Save')).toBeTruthy();

    setInput(descriptionInput, '  Pay card updated  ');
    setInput(dateInput, tomorrow);
    getDialogButton('Save').click();
    await nextTick();
    await waitForDialogToClose(wrapper);

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.id).toBe(originalId);
    expect(store.reminders[0]!.createdAt).toBe(originalCreatedAt);
    expect(store.reminders[0]!.description).toBe('Pay card updated');
    expect(store.reminders[0]!.date).toBe(tomorrow);
    expect(store.reminders[0]!.completedAt).toBeNull();
    expect(wrapper.text()).toContain('Pay card updated');

    wrapper.unmount();
  });

  it('uses the same validation when editing and saves with Enter', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    store.addReminder('Pay card', today);
    await nextTick();

    await openEditDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    const dateInput = document.body.querySelector('input[type="date"]') as HTMLInputElement;

    setInput(descriptionInput, '   ');
    getDialogButton('Save').click();
    await nextTick();

    expect(document.body.textContent).toContain('Please enter a reminder description.');
    expect(store.reminders[0]!.description).toBe('Pay card');
    expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(true);

    setInput(descriptionInput, 'Updated bill');
    setInput(dateInput, '');
    getDialogButton('Save').click();
    await nextTick();

    expect(document.body.textContent).toContain('Please select a due date.');
    expect(store.reminders[0]!.description).toBe('Pay card');

    setInput(dateInput, today);
    const event = pressEnter(descriptionInput);
    await nextTick();

    expect(event.defaultPrevented).toBe(true);
    expect(store.reminders[0]!.description).toBe('Updated bill');
    await waitForDialogToClose(wrapper);

    wrapper.unmount();
  });

  it('prefills and updates the recurrence schedule when editing', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    const reminder = store.addReminder('Pay card', today, 'weekly');
    await nextTick();

    await openEditDialog(wrapper);
    const repeatSelect = getRepeatSelect();
    expect(repeatSelect.value).toBe('weekly');
    setSelect(repeatSelect, 'monthly');
    await nextTick();
    getDialogButton('Save').click();
    await nextTick();
    await waitForDialogToClose(wrapper);

    expect(store.reminders[0]!.id).toBe(reminder.id);
    expect(store.reminders[0]!.recurrence).toBe('monthly');
    expect(wrapper.text()).toContain('Repeats monthly');

    wrapper.unmount();
  });

  it('edits a completed reminder without changing its completion state', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    store.addReminder('Pay card', today);
    await nextTick();
    store.completeReminder(store.reminders[0]!.id);
    await nextTick();
    const originalCompletedAt = store.reminders[0]!.completedAt;

    await openEditDialog(wrapper);
    const descriptionInput = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    setInput(descriptionInput, 'Pay card edited');
    getDialogButton('Save').click();
    await nextTick();
    await waitForDialogToClose(wrapper);

    expect(store.completedReminders).toHaveLength(1);
    expect(store.reminders[0]!.completedAt).toBe(originalCompletedAt);
    expect(store.reminders[0]!.description).toBe('Pay card edited');
    expect(wrapper.text()).toContain('Pay card edited');

    wrapper.unmount();
  });

  it('snoozes a reminder by one day', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    const reminder = store.addReminder('Pay card', today);
    await nextTick();

    await snoozeViaMenu(wrapper, 'Snooze 1 day');

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.id).toBe(reminder.id);
    expect(store.reminders[0]!.date).toBe(addDaysToDateKey(today, 1));
    expect(wrapper.text()).toContain('Pay card');

    wrapper.unmount();
  });

  it('snoozes a reminder by one week', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    store.addReminder('Pay card', today);
    await nextTick();

    await snoozeViaMenu(wrapper, 'Snooze 1 week');

    expect(store.reminders[0]!.date).toBe(addDaysToDateKey(today, 7));

    wrapper.unmount();
  });

  it('snoozes an overdue reminder from today into the upcoming list', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    store.addReminder('Late bill', addDaysToDateKey(today, -5));
    await nextTick();

    expect(store.overdueReminders).toHaveLength(1);

    await snoozeViaMenu(wrapper, 'Snooze 1 day');

    expect(store.overdueReminders).toHaveLength(0);
    expect(store.upcomingReminders.map((reminder) => reminder.date)).toEqual([
      addDaysToDateKey(today, 1),
    ]);
    expect(wrapper.text()).toContain('No overdue reminders');

    wrapper.unmount();
  });

  it('snoozes a reminder to a custom date chosen in the dialog', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    const chosenDate = addDaysToDateKey(today, 5);
    const reminder = store.addReminder('Pay card', today);
    reminder.notifiedOn = today;
    await nextTick();

    await snoozeViaMenu(wrapper, 'Snooze to date...');
    await waitForSnoozeDialog();
    const dateInput = document.body.querySelector('input[type="date"]') as HTMLInputElement;
    expect(dateInput.value).toBe(addDaysToDateKey(today, 1));
    setInput(dateInput, chosenDate);
    getDialogButton('Snooze').click();
    await nextTick();

    expect(store.reminders[0]!.id).toBe(reminder.id);
    expect(store.reminders[0]!.date).toBe(chosenDate);
    expect(store.reminders[0]!.notifiedOn).toBeNull();
    expect(store.reminders[0]!.recurrence).toBe('none');
    expect(wrapper.findAll('.reminder-item--added')).toHaveLength(1);
    await vi.waitFor(() => {
      expect(wrapper.findAllComponents({ name: 'VDialog' })[1]!.props('modelValue')).toBe(false);
    });

    wrapper.unmount();
  });

  it('validates a custom snooze date without changing the reminder', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    const reminder = store.addReminder('Pay card', today);
    await nextTick();

    await snoozeViaMenu(wrapper, 'Snooze to date...');
    await waitForSnoozeDialog();
    const dateInput = document.body.querySelector('input[type="date"]') as HTMLInputElement;
    setInput(dateInput, '');
    getDialogButton('Snooze').click();
    await nextTick();

    expect(document.body.textContent).toContain('Please select a valid snooze date.');
    expect(store.reminders[0]!.date).toBe(today);

    getDialogButton('Cancel').click();
    await nextTick();
    expect(wrapper.findAllComponents({ name: 'VDialog' })[1]!.props('modelValue')).toBe(false);
    expect(reminder.date).toBe(today);

    wrapper.unmount();
  });
});

describe('ReminderView completion', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('moves a reminder into the completed list and can reopen it', async () => {
    const { wrapper, store } = mountView();
    store.addReminder('Pay card', toDateKey(new Date()));
    await nextTick();

    await wrapper.get('[aria-label="Mark done"]').trigger('click');

    expect(store.upcomingReminders).toHaveLength(0);
    expect(store.overdueReminders).toHaveLength(0);
    expect(store.completedReminders).toHaveLength(1);
    expect(wrapper.text()).toContain('Completed Reminders (1)');
    expect(wrapper.text()).toContain('Pay card');

    await wrapper.get('[aria-label="Reopen reminder"]').trigger('click');

    expect(store.completedReminders).toHaveLength(0);
    expect(store.upcomingReminders).toHaveLength(1);
    expect(wrapper.text()).not.toContain('Completed Reminders');

    wrapper.unmount();
  });

  it('completes a recurring reminder and shows the next occurrence', async () => {
    const { wrapper, store } = mountView();
    const today = toDateKey(new Date());
    const nextDate = addDaysToDateKey(today, 7);
    const reminder = store.addReminder('Weekly bill', today, 'weekly');
    await nextTick();

    await wrapper.get('[aria-label="Mark done"]').trigger('click');
    await nextTick();

    expect(store.reminders).toHaveLength(2);
    expect(store.completedReminders.map((item) => item.id)).toEqual([reminder.id]);
    expect(store.upcomingReminders).toHaveLength(1);
    expect(store.upcomingReminders[0]!.id).not.toBe(reminder.id);
    expect(store.upcomingReminders[0]!.date).toBe(nextDate);
    expect(store.upcomingReminders[0]!.recurrence).toBe('weekly');
    expect(store.upcomingReminders[0]!.notifiedOn).toBeNull();
    expect(wrapper.text()).toContain('Completed Reminders (1)');
    expect(wrapper.text()).toContain('Repeats weekly');
    expect(wrapper.findAll('.reminder-item--added')).toHaveLength(1);

    wrapper.unmount();
  });
});

describe('ReminderView notifications', () => {
  const originalNotification = globalThis.Notification;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    vi.stubGlobal('Notification', originalNotification);
  });

  it('requests notification permission from the explicit button', async () => {
    class NotificationStub {
      static permission: NotificationPermission = 'default';
      static requestPermission = vi.fn(async () => {
        NotificationStub.permission = 'granted';
        return 'granted' as NotificationPermission;
      });
      constructor() {}
    }
    vi.stubGlobal('Notification', NotificationStub);

    const { wrapper, store } = mountView();

    expect(wrapper.text()).toContain('Enable notifications to be alerted');
    expect(NotificationStub.requestPermission).not.toHaveBeenCalled();

    const enableButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Enable notifications'));
    expect(enableButton).toBeTruthy();

    await enableButton!.trigger('click');
    await vi.waitFor(() => {
      expect(store.notificationPermission).toBe('granted');
    });

    expect(NotificationStub.requestPermission).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('Notifications are on');

    wrapper.unmount();
  });

  it('shows a blocked message when notifications are denied', () => {
    class NotificationStub {
      static permission: NotificationPermission = 'denied';
      static requestPermission = vi.fn(async () => 'denied' as NotificationPermission);
      constructor() {}
    }
    vi.stubGlobal('Notification', NotificationStub);

    const { wrapper } = mountView();

    expect(wrapper.text()).toContain('Notifications are blocked');
    expect(wrapper.text()).not.toContain('Enable notifications');

    wrapper.unmount();
  });

  it('shows an unsupported message when the Notification API is missing', () => {
    vi.stubGlobal('Notification', undefined);

    const { wrapper } = mountView();

    expect(wrapper.text()).toContain('Notifications are not supported');

    wrapper.unmount();
  });
});
