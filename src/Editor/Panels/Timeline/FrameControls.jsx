import React, { useEffect, useState } from 'react';

function MoveIcon({ left }) {
  return (
    <svg width="29" height="25" viewBox="0 0 30 26" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform={left ? 'translate(30 0) scale(-1 1)' : undefined}>
        <rect x="2" y="4" width="10" height="18" rx="2" />
        <circle cx="7" cy="13" r="2" />
        <path d="M16 13H25M21 9L25 13 21 17" />
      </g>
    </svg>
  );
}

/*! Adapted from Lucide Columns 2 Plus Right
 * Copyright (c) 2026 Lucide Icons and Contributors
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
function LengthIcon({ plus }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v18M16 12h6M21 5.536V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-.535" />
      {plus && <path d="M19 15V9" />}
    </svg>
  );
}

export default function FrameControls({ project, projectDidChange }) {
  const { guiElement, selection, activeTimeline } = project;
  const [touch, setTouch] = useState(guiElement.usingTouch);
  useEffect(() => {
    const update = () => setTouch(guiElement.usingTouch);
    update();
    guiElement.canvas.addEventListener('wickTimelineInputChange', update);
    return () => guiElement.canvas.removeEventListener('wickTimelineInputChange', update);
  }, [guiElement]);

  if (!touch || !selection.numObjects) return null;
  const frames = selection.getSelectedObjects('Frame');
  if (frames.length !== selection.numObjects || frames.some(frame => frame.parentLayer?.locked)) return null;

  const canMoveLeft = !!activeTimeline.planFrameStep(frames, { move: -1 });
  const length = frames.every(frame => frame.length === frames[0].length) ? frames[0].length : '';

  function apply(edit, actionName) {
    if (!guiElement.usingTouch || !activeTimeline.stepSelectedFrames(edit)) return;
    guiElement.checkForPlayheadAutoscroll();
    projectDidChange({ actionName });
  }

  function button(label, edit, icon, disabled = false) {
    return (
      <button type="button" className="wick-button" aria-label={label} disabled={disabled}
          onClick={() => apply(edit, label)}>
        {icon}
      </button>
    );
  }

  function setLength(event) {
    const input = event.target;
    const value = /^\d+$/.test(input.value) ? Number(input.value) : 0;
    input.value = length;
    if (value > 0 && value !== length) {
      apply({ length: value }, 'Set frame length');
    }
  }

  return (
    <div className="timeline-frame-controls" role="group" aria-label="Selected frames">
      <div className="frame-control-row">
        <div>
          {button('Move frames left', { move: -1 }, <MoveIcon left />, !canMoveLeft)}
          {button('Move frames right', { move: 1 }, <MoveIcon />)}
        </div>
        <input key={length} aria-label="Frame length" defaultValue={length} placeholder="–"
            inputMode="numeric" maxLength={5} enterKeyHint="done" onFocus={e => e.target.select()}
            onBlur={setLength} onKeyDown={e => {
              if (e.key === 'Escape') e.target.value = length;
              if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
            }} />
        <div>
          {button('Shrink frames', { resize: -1 }, <LengthIcon />, length === 1)}
          {button('Extend frames', { resize: 1 }, <LengthIcon plus />)}
        </div>
      </div>
    </div>
  );
}
