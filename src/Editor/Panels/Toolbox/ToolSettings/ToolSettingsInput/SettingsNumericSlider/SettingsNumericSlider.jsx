import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import ReactDOM from 'react-dom';

import WickInput from 'Editor/Util/WickInput/WickInput';
import ToolIcon from 'Editor/Util/ToolIcon/ToolIcon';

import 'Editor/styles/Panels/Toolbox/settingsnumericslider.css';

const classNames = require('classnames');

export default function SettingsNumericSlider (props) {

  const [sliderOn, setSliderOn] = useState(false);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const [popoverStyle, setPopoverStyle] = useState({});

  const editorEl = document.getElementById('editor') || document.body;
  const openSlider = () => setSliderOn(true);

  useLayoutEffect(() => {
    if (!sliderOn) return;
    const toolbar = triggerRef.current.closest('.tool-box-small');

    // Keep the slider beside its input when scrolling or opening the keyboard
    function positionSlider() {
      const rect = triggerRef.current.getBoundingClientRect();
      if (!props.isMobile) {
        setPopoverStyle({ top: rect.bottom + 4, left: rect.left + rect.width / 2, transform: 'translateX(-50%)' });
      } else if (editorEl.classList.contains('mobile-landscape')) {
        const top = Math.max(4, Math.min(rect.top, window.innerHeight - 48));
        setPopoverStyle({ top, left: rect.right + 12, width: 180 });
      } else {
        setPopoverStyle({ top: rect.bottom + 24, right: 8, width: 180 });
      }
    }

    positionSlider();
    if (!toolbar) return;
    toolbar.addEventListener('scroll', positionSlider);
    window.addEventListener('resize', positionSlider);
    return () => {
      toolbar.removeEventListener('scroll', positionSlider);
      window.removeEventListener('resize', positionSlider);
    };
  }, [sliderOn, props.isMobile, editorEl]);

  // Close when clicking outside both the trigger and the popover
  useEffect(() => {
    if (!sliderOn) return;
    function handleOuterClick(e) {
      const inTrigger = triggerRef.current && triggerRef.current.contains(e.target);
      const inPopover = popoverRef.current && popoverRef.current.contains(e.target);
      if (!inTrigger && !inPopover) {
        setSliderOn(false);
      }
    }
    document.addEventListener('mousedown', handleOuterClick);
    return () => document.removeEventListener('mousedown', handleOuterClick);
  }, [sliderOn]);

  return (
    <div className="settings-numeric-slider">
      <ToolIcon
        name={props.icon}
        className={classNames("settings-numeric-slider-icon", {mobile: props.isMobile})}/>

      <div ref={triggerRef}>
        <WickInput
          type="numeric"
          className={classNames("settings-numeric-input", {"mobile": props.isMobile})}
          onChange={props.onChange}
          onFocus={openSlider}
          onClick={openSlider}
          value={props.value}
          {...props.inputRestrictions}
        />
      </div>

      {sliderOn && ReactDOM.createPortal(
        <div
          ref={popoverRef}
          className="settings-numeric-slider-container"
          style={{ position: 'fixed', zIndex: 100, ...popoverStyle }}
        >
          <WickInput
            type="slider"
            containerclassname="settings-slider-wick-input-container"
            className="settings-numeric-slider"
            onChange={props.onChange}
            value={props.value}
            {...props.inputRestrictions} />
        </div>,
        editorEl
      )}
    </div>
  )
}
