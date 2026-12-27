import React from 'react';
import ColorPicker from 'Editor/Util/ColorPicker/ColorPicker';

export default function MobileInspectorColors({
  project, getToolSetting, setToolSetting, setSelectionAttribute, onChangeIntermediate,
  colorPickerType, changeColorPickerType, updateLastColors, lastColorsUsed, editSelection,
}) {
  return (
    <div className="mobile-inspector-colors">
      {['fill', 'stroke'].map(type => {
        const attribute = type + 'Color';
        const colorProps = editSelection ? {
          color: project.selection[attribute],
          onChangeComplete: color => setSelectionAttribute(attribute, color),
          onChangeIntermediate: color => onChangeIntermediate(attribute, color),
          enableGradient: true,
          getSelection: () => project.selection,
          renderSelection: () => project.view.render(),
          targetCanvas: project.view._svgCanvas,
        } : {
          color: getToolSetting(attribute).rgba,
          onChangeComplete: color => setToolSetting(attribute, new window.Wick.Color(color)),
        };

        return (
          <ColorPicker
            key={type}
            id={`mobile-inspector-header-${type}-color`}
            popoverClassName="mobile-inspector-color-popover"
            aria-label={type === 'stroke' ? 'Stroke color' : 'Fill color'}
            stroke={type === 'stroke'}
            placement="top-end"
            colorPickerType={colorPickerType}
            changeColorPickerType={changeColorPickerType}
            updateLastColors={updateLastColors}
            lastColorsUsed={lastColorsUsed}
            {...colorProps}
          />
        );
      })}
    </div>
  );
}
