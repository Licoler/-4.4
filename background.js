import { addClip, getClips, getSettings } from './utils/storage.js';

async function updateBadge() {
  try {
    const [clips, settings] = await Promise.all([getClips(), getSettings()]);
    const unread = clips.filter((clip) => !clip.read).length;
    await chrome.action.setBadgeText({ text: unread === 0 ? '' : unread > 99 ? '99+' : String(unread) });
    await chrome.action.setBadgeBackgroundColor({ color: settings.badgeColor });
  } catch (error) {
    console.error('Не удалось обновить бейдж:', error);
  }
}

async function showFeedback(text, color) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
    setTimeout(() => { void updateBadge(); }, 800);
  } catch (error) {
    console.error('Не удалось показать статус:', error);
    void updateBadge();
  }
}

async function savePage(tab) {
  if (!tab?.url || /^(chrome|edge):\/\//i.test(tab.url)) return { added: false, reason: 'unsupported' };
  return addClip({ type: 'page', text: tab.url, title: tab.title || tab.url, url: tab.url });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    if (chrome.runtime.lastError) {
      console.error('Не удалось очистить контекстные меню:', chrome.runtime.lastError.message);
      return;
    }
    chrome.contextMenus.create({ id: 'save-selection', title: 'Сохранить выделенный текст', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'save-page', title: 'Сохранить страницу', contexts: ['page'] });
  });
  void updateBadge();
});

chrome.runtime.onStartup.addListener(() => { void updateBadge(); });

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    let result;
    if (info.menuItemId === 'save-selection' && info.selectionText && tab?.url && !/^(chrome|edge):\/\//i.test(tab.url)) {
      result = await addClip({ type: 'quote', text: info.selectionText, title: tab.title || tab.url, url: tab.url });
    } else if (info.menuItemId === 'save-page') {
      result = await savePage(tab);
    }
    if (result?.added) await showFeedback('OK', '#188038');
    else if (result?.reason === 'duplicate') await showFeedback('DUP', '#b06000');
    else void updateBadge();
  } catch (error) {
    console.error('Не удалось сохранить из контекстного меню:', error);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'save-current-tab') return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const result = await savePage(tab);
    if (result.added) await showFeedback('OK', '#188038');
    else if (result.reason === 'duplicate') await showFeedback('DUP', '#b06000');
    else void updateBadge();
  } catch (error) {
    console.error('Не удалось сохранить текущую вкладку:', error);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if ((areaName === 'local' && changes.clips) || (areaName === 'sync' && changes.settings)) void updateBadge();
});
