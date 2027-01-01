import { invoke } from '@tauri-apps/api/core';
import { basename } from '@tauri-apps/api/path';
import { readFile } from '@tauri-apps/plugin-fs';

export const isAndroid = () =>
  !!window.__TAURI_INTERNALS__ && /Android/i.test(navigator.userAgent);

export async function openPendingAndroidProject(editor) {
  const busy = () => editor.state.previewPlaying || editor._openingVideo || editor._openingWick ||
    ![null, 'WelcomeMessage', 'AutosaveWarning', 'MobileMenuModal'].includes(editor.state.activeModalName);
  try {
    const { uri } = await invoke('plugin:save|takePendingProject');
    if (!uri) return false;
    if (editor._readingAndroidProject || busy()) {
      editor.toast('Finish your current action, then open the project again.', 'warning');
      return false;
    }
    editor._readingAndroidProject = true;
    try {
      // A Downloads URI may end in a numeric ID. Ask the provider for its display name.
      const name = await basename(uri);
      if (!/\.wick$/i.test(name)) {
        editor.toast('Please select a .wick project.', 'warning');
        return false;
      }
      const bytes = await readFile(uri);
      if (!bytes.length || busy()) throw new Error('Cannot open project');
      const file = new File([bytes], name, { type: 'application/zip' });
      // Opening a specific file supersedes the startup prompts, not the backups.
      if (['WelcomeMessage', 'AutosaveWarning'].includes(editor.state.activeModalName)) {
        editor.setState(state => ({
          activeModalName: null,
          activeModalQueue: state.activeModalQueue.filter(name => name !== 'AutosaveWarning'),
        }));
      }
      editor.openProjectWithConfirmation(file);
      return true;
    } finally {
      editor._readingAndroidProject = false;
    }
  } catch (error) {
    console.error('Android project open failed', error);
    editor.toast('Could not open the project. Try Open from inside Candlestick.', 'error');
    return false;
  }
}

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
