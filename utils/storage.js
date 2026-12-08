const CLIPS_KEY = 'clips';
const SETTINGS_KEY = 'settings';
const MUTATION_LOCK = 'web-clipper-storage-mutations';
let mutationQueue = Promise.resolve();

export const DEFAULT_SETTINGS = Object.freeze({
  badgeColor: '#1f1f1f',
  maxItems: 50,
  autoMarkRead: true
});

function validType(type) {
  return type === 'quote' || type === 'page';
}

async function withMutationLock(operation) {
  const locks = globalThis.navigator?.locks;
  if (locks?.request) return locks.request(MUTATION_LOCK, { mode: 'exclusive' }, operation);

  const pending = mutationQueue.then(operation, operation);
  mutationQueue = pending.catch(() => undefined);
  return pending;
}

export async function getClips() {
  try {
    const result = await chrome.storage.local.get(CLIPS_KEY);
    return Array.isArray(result[CLIPS_KEY]) ? result[CLIPS_KEY] : [];
  } catch (error) {
    console.error('Не удалось загрузить записи:', error);
    throw error;
  }
}

export async function addClip(data) {
  try {
    return await withMutationLock(async () => {
      if (!data || !validType(data.type) || typeof data.url !== 'string' || typeof data.text !== 'string') {
        throw new TypeError('Для записи нужны корректные type, url и text.');
      }
      const clips = await getClips();
      if (clips.some((clip) => clip.url === data.url && clip.text === data.text)) {
        return { added: false, reason: 'duplicate' };
      }

      const settings = await getSettings();
      const clip = {
        id: crypto.randomUUID(),
        type: data.type,
        text: data.text,
        title: typeof data.title === 'string' ? data.title : '',
        url: data.url,
        createdAt: new Date().toISOString(),
        read: false
      };
      const nextClips = [...clips, clip].slice(-settings.maxItems);
      await chrome.storage.local.set({ [CLIPS_KEY]: nextClips });
      return { added: true, clip };
    });
  } catch (error) {
    console.error('Не удалось сохранить запись:', error);
    throw error;
  }
}

export async function removeClip(id) {
  try {
    await withMutationLock(async () => {
      const clips = await getClips();
      await chrome.storage.local.set({ [CLIPS_KEY]: clips.filter((clip) => clip.id !== id) });
    });
  } catch (error) {
    console.error('Не удалось удалить запись:', error);
    throw error;
  }
}

export async function toggleClipRead(id) {
  try {
    await withMutationLock(async () => {
      const clips = await getClips();
      const updated = clips.map((clip) => clip.id === id ? { ...clip, read: !clip.read } : clip);
      await chrome.storage.local.set({ [CLIPS_KEY]: updated });
    });
  } catch (error) {
    console.error('Не удалось изменить статус записи:', error);
    throw error;
  }
}

export async function clearReadClips() {
  try {
    await withMutationLock(async () => {
      const clips = await getClips();
      await chrome.storage.local.set({ [CLIPS_KEY]: clips.filter((clip) => !clip.read) });
    });
  } catch (error) {
    console.error('Не удалось очистить прочитанные записи:', error);
    throw error;
  }
}

export async function getSettings() {
  try {
    const result = await chrome.storage.sync.get(SETTINGS_KEY);
    const saved = result[SETTINGS_KEY] || {};
    return {
      badgeColor: /^#[\da-f]{6}$/i.test(saved.badgeColor) ? saved.badgeColor : DEFAULT_SETTINGS.badgeColor,
      maxItems: Number.isInteger(saved.maxItems) && saved.maxItems >= 10 && saved.maxItems <= 200
        ? saved.maxItems : DEFAULT_SETTINGS.maxItems,
      autoMarkRead: typeof saved.autoMarkRead === 'boolean' ? saved.autoMarkRead : DEFAULT_SETTINGS.autoMarkRead
    };
  } catch (error) {
    console.error('Не удалось загрузить настройки:', error);
    throw error;
  }
}

export async function saveSettings(settings) {
  try {
    return await withMutationLock(async () => {
      const current = await getSettings();
      const next = { ...current, ...settings };
      if (!/^#[\da-f]{6}$/i.test(next.badgeColor) || !Number.isInteger(next.maxItems) || next.maxItems < 10 || next.maxItems > 200 || typeof next.autoMarkRead !== 'boolean') {
        throw new TypeError('Настройки содержат недопустимые значения.');
      }
      await chrome.storage.sync.set({ [SETTINGS_KEY]: next });
      const clips = await getClips();
      if (clips.length > next.maxItems) {
        await chrome.storage.local.set({ [CLIPS_KEY]: clips.slice(-next.maxItems) });
      }
      return next;
    });
  } catch (error) {
    console.error('Не удалось сохранить настройки:', error);
    throw error;
  }
}
