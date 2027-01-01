import React from 'react';
import ColorPicker from 'Editor/Util/ColorPicker/ColorPicker';

export default function MobileToolColors({
  project, getToolSetting, setToolSetting, setSelectionAttribute, isMobileLandscape,
  colorPickerType, changeColorPickerType, updateLastColors, lastColorsUsed, editSelection,
}) {
  return (
    <div className="mobile-tool-colors">
      {['fill', 'stroke'].map(type => {
        const attribute = type + 'Color';
        const colorProps = editSelection ? {
          color: project.selection[attribute],
          onChangeComplete: color => setSelectionAttribute(attribute, color),
          onChangeIntermediate: color => {
            project.selection[attribute] = color;
            project.view.render();
            project.guiElement.draw();
          },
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
            id={`tool-box-${type}-color`}
            popoverClassName="mobile-tool-color-popover"
            aria-label={type === 'stroke' ? 'Stroke color' : 'Fill color'}
            stroke={type === 'stroke'}
            placement={isMobileLandscape ? 'right' : 'bottom-end'}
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
