import React from 'react';

import ActionButton from 'Editor/Util/ActionButton/ActionButton';
import '../CanvasTransforms/_canvastransforms.scss';
import './_deletecopypaste.scss';

var classNames = require('classnames');

export function getEditActions(project) {
    const { history, selection } = project;
    // The most recent undo entry is the current state
    const canUndo = history.numUndoStates > 1 || project.tools.brush.isInProgress();
    const canRedo = history.numRedoStates > 0;
    const hasSelection = selection.numObjects > 0;
    const isLastLayer = selection.getSelectedObject() instanceof window.Wick.Layer &&
        project.activeTimeline.layers.length === 1;

    function canPaste() {
        if (project.activeTool.name !== 'cursor') return false;
        if (localStorage.getItem('CandleClipboardMode') === 'device') return true;

        // Avoid parsing large copied selections on every render
        const data = localStorage.getItem(window.Wick.Clipboard.LOCALSTORAGE_KEY);
        return !!data && data !== '[]';
    }

    return { canUndo, canRedo, canDelete: hasSelection && !isLastLayer, canCopy: hasSelection, canPaste: canPaste() };
}

export default function DeleteCopyPaste ({ project, editorActions, previewPlaying }) {
    if (previewPlaying) return null;
    const { canUndo, canRedo, canDelete, canCopy, canPaste } = getEditActions(project);

    function renderButton({ action, icon, tooltip }, disabled = false) {
        // Wait for the click so a tap on Delete can't also hit Paste as the row shrinks.
        return (
            <ActionButton
                disabled={disabled}
                buttonProps={{ disabled, 'aria-label': tooltip }}
                color="tool"
                action={action}
                icon={icon}
                useClickEvent
                className="canvas-transform-button canvas-transform-item"
                buttonClassName="canvas-transform-wick-button"
                iconClassName={classNames("canvas-transform-icon", { disabled })}
            />
        );
    }

    return (
        <div className="delete-copy-paste-widget">
            <div className="delete-copy-paste-container">
                {renderButton(editorActions.undo, !canUndo)}
                {renderButton(editorActions.redo, !canRedo)}
                {canDelete && renderButton(editorActions.delete)}
                {canCopy && renderButton(editorActions.copy)}
                {canPaste && renderButton(editorActions.paste)}
            </div>
        </div>
    );
}
