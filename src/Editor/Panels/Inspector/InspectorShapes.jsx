import React from 'react';
import ActionButton from 'Editor/Util/ActionButton/ActionButton';
import InspectorTitle from './InspectorTitle/InspectorTitle';

export const shapeTools = ['rectangle', 'ellipse', 'line'];

export default function InspectorShapes({ activeTool, setActiveTool }) {
  return (
    <div className="docked-pane inspector" aria-label="Inspector Panel">
      <div className="inspector-title-container">
        <InspectorTitle type="shapes" title="Shapes" />
      </div>
      <div className="inspector-body inspector-shapes" role="group" aria-label="Shapes">
        {shapeTools.map(tool => (
          <ActionButton
            key={tool}
            icon={tool}
            color="tool"
            buttonProps={{ 'aria-label': tool, 'aria-pressed': activeTool === tool }}
            isActive={() => activeTool === tool}
            action={() => setActiveTool(tool)}
            useClickEvent
          />
        ))}
      </div>
    </div>
  );
}
