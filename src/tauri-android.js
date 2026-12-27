import { invoke } from '@tauri-apps/api/core';

const isAndroid = () =>
  !!window.__TAURI_INTERNALS__ && /Android/i.test(navigator.userAgent);

// Keep each base64 message below the native plugin's 350,000 character limit.
const CHUNK_SIZE = 256 * 1024;

// Android uses these MIME types to keep " (1)" before the extension on repeat saves.
const androidMimeTypes = {
  '.wick': 'application/octet-stream',
  '.wickobj': 'application/octet-stream',
  '.wav': 'audio/x-wav',
};

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('File read cancelled'));
    reader.readAsDataURL(blob);
  });
}

async function saveAndroidFile(file, filename, mimeType) {
  const { id } = await invoke('plugin:save|beginSave', { filename, mimeType, size: file.size });
  try {
    for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
      const data = await blobToBase64(file.slice(offset, offset + CHUNK_SIZE));
      await invoke('plugin:save|appendSave', { id, offset, data });
    }
    return await invoke('plugin:save|finishSave', { id });
  } catch (error) {
    await invoke('plugin:save|cancelSave', { id }).catch(console.error);
    throw error;
  }
}

export function initAndroidPlatform() {
  if (!isAndroid()) return;

  // Enable CSS env(safe-area-inset-*) variables in the WebView
  const viewport = document.querySelector('meta[name="viewport"]');
  if (viewport) {
    viewport.content = viewport.content + ', viewport-fit=cover';
  }

  // Marker class so CSS can scope Android-only rules without affecting web/desktop
  document.documentElement.classList.add('android-app');

  // Use shared storage on Android 10+ and the system save picker on older devices.
  window.saveFileFromWick = async (file, name, extension, successCallback, failureCallback) => {
    try {
      const mimeType = androidMimeTypes[extension] || file.type || 'application/octet-stream';
      await saveAndroidFile(file, name + extension, mimeType);
    } catch (e) {
      if (!failureCallback) throw e;
      console.error('Android save failed:', e);
      failureCallback(e);
      return;
    }
    successCallback?.();
  };

  window.wickEditorFileSystemType = 'local';
}
