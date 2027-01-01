import React, { useEffect, useState } from 'react';
import ToolIcon from 'Editor/Util/ToolIcon/ToolIcon';
import iconShown from 'resources/timeline-icons/shown.png';
import iconHidden from 'resources/timeline-icons/hidden.png';
import iconUnlock from 'resources/timeline-icons/unlocked.png';
import iconLock from 'resources/timeline-icons/locked.png';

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
  const layers = selection.getSelectedObjects('Layer');
  if (layers.length === selection.numObjects) {
    if (layers.some(layer => layer.parentTimeline !== activeTimeline)) return null;
    const opacity = layers.every(layer => layer.opacity === layers[0].opacity)
      ? Math.round(layers[0].opacity * 100) : '';

    function setOpacity(percent) {
      layers.forEach(layer => { layer.opacity = percent / 100; });
      projectDidChange({ actionName: 'Set layer opacity' });
    }

    function layerToggle(property, label, offIcon, onIcon) {
      const on = layers.every(layer => layer[property]);
      const mixed = !on && layers.some(layer => layer[property]);

      function toggle() {
        layers.forEach(layer => { layer[property] = !on; });
        projectDidChange({ actionName: 'Toggle layer ' + property });
      }

      return (
        <button type="button" className="wick-button" aria-label={label}
            aria-pressed={mixed ? 'mixed' : on} onClick={toggle}>
          <img src={on ? onIcon : offIcon} alt="" />
        </button>
      );
    }

    return (
      <ControlRow label="Selected layers">
        {layers.length < activeTimeline.layers.length &&
          <LayerButtons project={project} layers={layers} projectDidChange={projectDidChange} />}
        <ControlInput label="Layer opacity" value={opacity} percent onChange={setOpacity} />
        <div>
          {layerToggle('hidden', 'Hide layer', iconShown, iconHidden)}
          {layerToggle('locked', 'Lock layer', iconUnlock, iconLock)}
        </div>
      </ControlRow>
    );
  }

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

  return (
    <ControlRow label="Selected frames">
      <div>
        {button('Move frames left', { move: -1 }, <MoveIcon left />, !canMoveLeft)}
        {button('Move frames right', { move: 1 }, <MoveIcon />)}
      </div>
      <ControlInput label="Frame length" value={length}
          onChange={value => apply({ length: value }, 'Set frame length')} />
      <div>
        {button('Shrink frames', { resize: -1 }, <LengthIcon />, length === 1)}
        {button('Extend frames', { resize: 1 }, <LengthIcon plus />)}
      </div>
    </ControlRow>
  );
}

function ControlInput({ label, value, percent, onChange }) {
  const display = value === '' ? '' : value + (percent ? '%' : '');

  function commit(event) {
    const input = event.target;
    const next = /^\d+$/.test(input.value) ? Number(input.value) : NaN;
    input.value = display;
    if (next !== value && (percent ? next >= 0 && next <= 100 : next > 0)) onChange(next);
  }

  return (
    <input key={display} aria-label={label} defaultValue={display} placeholder={percent ? '–%' : '–'}
        inputMode="numeric" maxLength={percent ? 3 : 5} enterKeyHint="done"
        onFocus={e => {
          e.target.value = value;
          e.target.select();
        }}
        onBlur={commit} onKeyDown={e => {
          if (e.key === 'Escape') e.target.value = value;
          if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
        }} />
  );
}

function ControlRow({ label, children }) {
  return (
    <div className="timeline-frame-controls" role="group" aria-label={label}>
      <div className="frame-control-row">{children}</div>
    </div>
  );
}

function LayerButtons({ project, layers, projectDidChange }) {
  const { activeTimeline, guiElement } = project;
  const ordered = layers.sort((a, b) => a.index - b.index);

  function move(direction, actionName) {
    if (!guiElement.usingTouch) return;

    // Move the leading layer first so selected layers keep their order
    const active = activeTimeline.activeLayer;
    const moving = direction < 0 ? ordered : [...ordered].reverse();
    moving.forEach(layer => layer.move(layer.index + direction));
    active.activate();

    // Keep the active row visible on short timelines
    const { NUMBER_LINE_HEIGHT, BREADCRUMBS_HEIGHT } = window.Wick.GUIElement;
    const height = guiElement.canvas.height - NUMBER_LINE_HEIGHT - BREADCRUMBS_HEIGHT;
    const top = active.index * guiElement.gridCellHeight;
    guiElement.scrollY = Math.min(top, Math.max(guiElement.scrollY, top + guiElement.gridCellHeight - height));
    projectDidChange({ actionName });
  }

  function button(label, direction, icon, disabled) {
    return (
      <button type="button" className="wick-button" aria-label={label} disabled={disabled}
          onClick={() => move(direction, label)}>
        <ToolIcon name={icon} />
      </button>
    );
  }

  return (
    <div>
      {button('Move layer down', 1, 'sendBackwards', ordered[ordered.length - 1].index === activeTimeline.layers.length - 1)}
      {button('Move layer up', -1, 'bringForwards', ordered[0].index === 0)}
    </div>
  );
}
