import { getSettings, saveSettings } from '../utils/storage.js';

const form = document.querySelector('#settings-form');
const status = document.querySelector('#status');

async function load() {
  const settings = await getSettings();
  form.elements.badgeColor.value = settings.badgeColor;
  form.elements.maxItems.value = settings.maxItems;
  form.elements.autoMarkRead.checked = settings.autoMarkRead;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  status.textContent = '';
  try {
    const settings = await saveSettings({
      badgeColor: form.elements.badgeColor.value,
      maxItems: Number(form.elements.maxItems.value),
      autoMarkRead: form.elements.autoMarkRead.checked
    });
    status.textContent = 'Настройки сохранены.';
    status.style.color = '#188038';
    form.elements.maxItems.value = settings.maxItems;
  } catch (error) {
    status.textContent = `Не удалось сохранить настройки: ${error.message}`;
    status.style.color = '#b3261e';
  }
});

void load().catch((error) => {
  status.textContent = `Не удалось загрузить настройки: ${error.message}`;
  status.style.color = '#b3261e';
});
