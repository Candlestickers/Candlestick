import React, { useEffect, useState } from 'react';
import { onBackButtonPress } from '@tauri-apps/api/app';
import { isAndroid } from '../../../tauri-android';
import WickModal from '../WickModal/WickModal';
import ActionButton from 'Editor/Util/ActionButton/ActionButton';
import WickInput from 'Editor/Util/WickInput/WickInput';
import detectVideoFPS from 'Editor/import/detectVideoFPS';
import './_videofps.scss';

export default function VideoFPS({ file, asAsset, projectFPS, resolve }) {
  const [sourceFPS, setSourceFPS] = useState();
  const [edit, setEdit] = useState(null);
  useEffect(() => detectVideoFPS(file, setSourceFPS), [file]);
  useEffect(() => {
    const back = isAndroid() && onBackButtonPress(() => resolve(null));
    return () => {
      if (back) back.then(listener => listener.unregister());
      resolve(null);
    };
  }, [resolve]);

  const checking = sourceFPS === undefined;
  const suggested = Math.max(1, Math.min(60, asAsset ? projectFPS : sourceFPS || projectFPS));
  // A late result must never replace a value the user already typed
  const value = edit ?? (checking && !asAsset ? '' : String(suggested));
  const number = value.trim().replace(',', '.');
  const fps = number ? Number(number) : suggested;
  const valid = (!number || /^\d+(\.\d*)?$/.test(number)) && fps >= 1 && fps <= 60;
  const disabled = !valid || (checking && !asAsset && !number);
  const cancel = () => resolve(null);

  function submit() {
    if (!disabled) resolve(fps);
  }

  return (
    <WickModal open toggle={cancel} className="settings-modal-container video-fps-modal">
      <div className="settings-modal-title">Import Video</div>
      <div className="settings-modal-body">
        <div className="video-fps-file" title={file.name}>{file.name}</div>
        <div className="project-setting-element">
          <label htmlFor="video-fps" className="project-settings-property-label">Framerate (FPS)</label>
          <div className="project-settings-property-container">
            <WickInput id="video-fps" type="text" inputMode="decimal" autoComplete="off"
              value={value} onChange={setEdit} onFocus={event => event.target.select()}
              onKeyDown={event => { if (event.key === 'Enter') submit(); }}
              placeholder={checking && !asAsset ? '…' : String(suggested)}
              aria-describedby="video-fps-note" aria-invalid={!valid} />
          </div>
        </div>
        <div aria-live="polite" className="video-fps-source">
          {checking ? 'Checking video…' : sourceFPS ? `Source ${sourceFPS} FPS` : 'Video FPS unknown'}
          {(asAsset || sourceFPS === null) && ` · Project ${projectFPS} FPS`}
        </div>
        <div id="video-fps-note" className={valid ? '' : 'video-fps-error'}>
          {!valid ? 'Enter a frame rate from 1 to 60.' : asAsset
            ? 'Match the project to keep playback speed.'
            : sourceFPS > 60 ? 'Import supports up to 60 FPS.' : 'Lower FPS uses less memory.'}
        </div>
      </div>
      <div className="video-fps-buttons">
        <div className="project-settings-modal-cancel">
          <ActionButton text="Cancel" color="gray" useClickEvent action={cancel} />
        </div>
        <div className="project-settings-modal-accept">
          <ActionButton text="Import" color="green" useClickEvent action={submit} buttonProps={{ disabled }} />
        </div>
      </div>
    </WickModal>
  );
}
