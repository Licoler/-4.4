import { addClip, clearReadClips, getClips, getSettings, removeClip, toggleClipRead } from '../utils/storage.js';

const list = document.querySelector('#clips');
const status = document.querySelector('#status');
let clips = [];
let settings;
let activeFilter = 'all';

function displayStatus(message, isError = false) {
  status.textContent = message;
  status.style.color = isError ? '#b3261e' : '#188038';
}

function isSupportedPageUrl(url) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function render() {
  const query = document.querySelector('#search').value.trim().toLocaleLowerCase();
  const visible = clips.filter((clip) => {
    const matchesText = [clip.text, clip.title, clip.url].some((value) => String(value || '').toLocaleLowerCase().includes(query));
    const matchesFilter = activeFilter === 'all' || (activeFilter === 'unread' && !clip.read) || (activeFilter === 'quotes' && clip.type === 'quote');
    return matchesText && matchesFilter;
  });
  list.replaceChildren();
  document.querySelector('#empty').hidden = visible.length > 0;
  for (const clip of visible) {
    const card = document.createElement('article');
    card.className = `clip${clip.read ? ' read' : ''}`;
    card.dataset.id = clip.id;
    const type = document.createElement('div');
    type.className = 'clip-type';
    type.textContent = clip.type === 'quote' ? 'Цитата' : 'Страница';
    const title = document.createElement('div');
    title.className = 'clip-title';
    title.textContent = clip.type === 'quote' ? clip.text : (clip.title || clip.text);
    const meta = document.createElement('div');
    meta.className = 'clip-meta';
    let domain = '';
    try { domain = new URL(clip.url).hostname; } catch { domain = 'Некорректный URL'; }
    const date = new Date(clip.createdAt);
    meta.textContent = `${domain} · ${Number.isNaN(date.getTime()) ? '' : date.toLocaleString()}`;
    const actions = document.createElement('div');
    actions.className = 'clip-actions';
    const makeButton = (action, label) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.action = action;
      button.textContent = label;
      actions.append(button);
    };
    makeButton('open', 'Открыть');
    makeButton('read', clip.read ? 'Не прочитано' : 'Прочитано');
    makeButton('copy', clip.type === 'quote' ? 'Копировать текст' : 'Копировать ссылку');
    makeButton('delete', 'Удалить');
    card.append(type, title, meta, actions);
    list.append(card);
  }
}

async function refresh() {
  [clips, settings] = await Promise.all([getClips(), getSettings()]);
  render();
}

document.querySelector('#save-page').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url || !isSupportedPageUrl(tab.url)) {
      displayStatus('Можно сохранить только страницу с адресом HTTP или HTTPS.', true);
      return;
    }
    const result = await addClip({ type: 'page', text: tab.url, title: tab.title || tab.url, url: tab.url });
    displayStatus(result.added ? 'Страница сохранена.' : 'Эта страница уже сохранена.', !result.added);
    await refresh();
  } catch (error) { displayStatus(`Ошибка сохранения: ${error.message}`, true); }
});

document.querySelector('#search').addEventListener('input', render);
document.querySelector('#filters').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-filter]');
  if (!button) return;
  activeFilter = button.dataset.filter;
  document.querySelectorAll('#filters button').forEach((item) => item.classList.toggle('active', item === button));
  render();
});

list.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const clip = clips.find((item) => item.id === button.closest('.clip')?.dataset.id);
  if (!clip) return;
  try {
    if (button.dataset.action === 'open') {
      await chrome.tabs.create({ url: clip.url });
      if (settings.autoMarkRead && !clip.read) await toggleClipRead(clip.id);
    } else if (button.dataset.action === 'read') {
      await toggleClipRead(clip.id);
    } else if (button.dataset.action === 'copy') {
      await navigator.clipboard.writeText(clip.type === 'quote' ? clip.text : clip.url);
      displayStatus('Скопировано.');
    } else if (button.dataset.action === 'delete') {
      await removeClip(clip.id);
    }
    await refresh();
  } catch (error) { displayStatus(`Не удалось выполнить действие: ${error.message}`, true); }
});

document.querySelector('#clear-read').addEventListener('click', async () => {
  try { await clearReadClips(); await refresh(); displayStatus('Прочитанные записи удалены.'); }
  catch (error) { displayStatus(`Не удалось очистить записи: ${error.message}`, true); }
});

document.querySelector('#export').addEventListener('click', async () => {
  try {
    const data = JSON.stringify(await getClips(), null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'web-clipper-export.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    displayStatus('Экспорт создан.');
  } catch (error) { displayStatus(`Не удалось экспортировать записи: ${error.message}`, true); }
});

document.querySelector('#settings').addEventListener('click', async (event) => {
  event.preventDefault();
  try { await chrome.runtime.openOptionsPage(); }
  catch (error) { displayStatus(`Не удалось открыть настройки: ${error.message}`, true); }
});

void refresh().catch((error) => displayStatus(`Не удалось загрузить записи: ${error.message}`, true));
