import { useState, useRef, useEffect } from "react";
import { useResizeDetector } from "react-resize-detector";
import { useDrag, useDrop } from "react-dnd";
import PopupMenu from "Editor/Util/PopupMenu/PopupMenu";
import { drawBrushPreview } from "../InspectorBrushPreview";

import "./_inspectorbrushlist.scss";

const MIN_PREVIEW_WIDTH = 182;
const MAX_PREVIEW_HEIGHT = 55;

const BRUSH_ITEM_TYPE = 'inspector-brush-item';

export default function InspectorBrushItem ({
  name, index, brush, color, canDelete, canDrag, selected, onSelect,
  onEdit, onDuplicate, onDelete, onDownload, onMove
}) {
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const toggleOptionsMenu = () => setShowOptionsMenu(!showOptionsMenu);

  const canvas = useRef(null);
  const menuButton = useRef(null);
  const justMounted = useRef(true);

  function updateBrushPreview (showFallbackWhenLoading) {
    if (!canvas.current) return;
    const ctx = canvas.current.getContext('2d');
    if (!ctx) return;
    drawBrushPreview(canvas.current, `brush-${index}`, () => ({
      ...brush,
      brushShape: brush.shape,
      fillColorRgba: color
    }), {
      size: 16,
      scale: 1.3 * MAX_PREVIEW_HEIGHT / ((canvas.current.clientHeight || 80) * window.devicePixelRatio),
      sineAmp: -4,
      sineFreq: 2,
      // Somewhat arbitrary but works well enough I guess
      canvasMargin: 6 + Math.max(1, canvas.current.clientWidth / MIN_PREVIEW_WIDTH) * 10,
      renderFallback: showFallbackWhenLoading
    });
  }
  useEffect(() => {
    updateBrushPreview(justMounted.current);
    justMounted.current = false;
  }, [ // eslint-disable-line react-hooks/exhaustive-deps
    brush.brushResolution, brush.brushSpacing, brush.brushScatterAmount,
    brush.brushRotationMode, brush.brushRotationOffset,
    brush.brushShape, color
  ]);
  const { ref: previewContainerRef } = useResizeDetector({
    onResize: updateBrushPreview,
    refreshMode: "throttle",
    refreshRate: 500
  });

  const onClick = (e) => {
    // Don't trigger if clicked on menu button
    if (e && menuButton.current?.contains(e.target)) return;
    if (onSelect) onSelect();
  }

  const onEditClick = () => { toggleOptionsMenu(); if (onEdit) onEdit(); }
  const onDuplicateClick = () => { toggleOptionsMenu(); if (onDuplicate) onDuplicate(); }
  const onDeleteClick = () => { toggleOptionsMenu(); if (onDelete) onDelete(); }
  const onDownloadClick = () => { toggleOptionsMenu(); if (onDownload) onDownload(); }

  // Used only for popup menu
  const menuButtonID = `inspector-brush-item-actions-menu-button-${index}`;

  const brushItem = useRef(null);
  const handle = useRef(null);
  const [{ isDragging }, drag, preview] = useDrag({
    type: BRUSH_ITEM_TYPE,
    item: () => ({ index }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging()
    })
  });
  const [, drop] = useDrop({
    accept: BRUSH_ITEM_TYPE,
    hover: (item, monitor) => {
      // https://react-dnd.github.io/react-dnd/examples/sortable/simple
      if (!brushItem.current) return;
      const itemIndex = item.index, dropIndex = index;
      if (itemIndex === dropIndex) return;
      const mousePosition = monitor.getClientOffset();
      const dropArea = brushItem.current.getBoundingClientRect();
      const dropCenterY = (dropArea.top + dropArea.bottom) / 2;

      // When dragging downwards, only move when the cursor is below 50%
      // When dragging upwards, only move when the cursor is above 50%
      if (dropIndex > itemIndex && mousePosition.y < dropCenterY) return;
      if (dropIndex < itemIndex && mousePosition.y > dropCenterY) return;
      if (onMove) onMove(itemIndex, dropIndex);
      item.index = dropIndex;
    }
  });
  if (canDrag) {
    drag(handle);
    preview(drop(brushItem));
  }

  return (
    <div className={"inspector-brush-item" + (selected ? " inspector-brush-item-active" : "")}
      ref={brushItem}
      onClick={onClick}
      style={{ opacity: isDragging ? 0.4 : 1 }}>
      <div className={"inspector-brush-item-handle" + (canDrag ? " inspector-brush-item-handle-draggable" : "")}
        ref={handle}
        onPointerDown={canDrag ? onSelect : null} />
      <div className="inspector-brush-item-preview-container" ref={previewContainerRef}>
        <div className="inspector-brush-item-preview">
          <canvas className="inspector-brush-item-preview-canvas" ref={canvas}
            width={MIN_PREVIEW_WIDTH} height={MAX_PREVIEW_HEIGHT}
            style={{ aspectRatio: `${MIN_PREVIEW_WIDTH} / ${MAX_PREVIEW_HEIGHT}` }} />
        </div>
        <div className="inspector-brush-item-name" title={name}>{name}</div>
      </div>
      <div className="inspector-brush-item-actions-menu-button" ref={menuButton}
        id={menuButtonID}
        onClick={toggleOptionsMenu}>
        ⋮
        <PopupMenu
          isOpen={showOptionsMenu}
          toggle={toggleOptionsMenu}
          target={menuButtonID}>
          <div className="inspector-brush-item-menu-items">
            <MenuItem onClick={onEditClick}>Edit</MenuItem>
            <MenuItem onClick={onDuplicateClick}>Duplicate</MenuItem>
            {canDelete && <MenuItem onClick={onDeleteClick}>Delete</MenuItem>}
            <MenuItem onClick={onDownloadClick}>Download</MenuItem>
          </div>
        </PopupMenu>
      </div>
    </div>
  );
}

function MenuItem ({ children, onClick }) {
  return (
    <button className="inspector-brush-item-actions-menu-item" onClick={onClick}>
      {children}
    </button>
  );
}