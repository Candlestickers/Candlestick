import InspectorBrushItem from "./InspectorBrushItem";

export default function InspectorBrushList ({
  savedBrushes, color, allShapes,
  selectedBrushIndex, selectBrush, editBrush, deleteBrush, moveBrush, duplicateBrush, exportBrush
}) {
  const shapeMap = {};
  allShapes.forEach(s => { shapeMap[s.id] = s; });

  return (
    <div className="inspector-brush-items">
      {savedBrushes.map((brush, i) => {
        const name = brush.name || 'Brush';
        const active = selectedBrushIndex === i;
        const canDelete = savedBrushes.length > 1 && !brush.isPresetBrush;
        const canDrag = !brush.isPresetBrush;
        return (
          <InspectorBrushItem key={brush.reactID || `brush-${i}`}
            name={name}
            index={i}
            brush={brush}
            color={color}
            canDelete={canDelete}
            canDrag={canDrag}
            selected={active}
            onSelect={() => selectBrush(brush, i)}
            onEdit={() => { selectBrush(brush, i); editBrush(); }}
            onDuplicate={() => { duplicateBrush(brush); }}
            onDelete={() => { deleteBrush(i); }}
            onDownload={() => { exportBrush(brush); }}
            onMove={(index, newIndex) => { moveBrush(index, newIndex); }} />
        );
      })}
    </div>
  );
}