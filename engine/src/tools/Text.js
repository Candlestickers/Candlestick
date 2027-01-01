/*
 * Copyright 2020 WICKLETS LLC
 *
 * This file is part of Wick Engine.
 *
 * Wick Engine is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Wick Engine is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Wick Engine.  If not, see <https://www.gnu.org/licenses/>.
 */

Wick.Tools.Text = class extends Wick.Tool {
    /**
     *
     */
    constructor () {
        super();

        this.name = 'text';

        this.hoveredOverText = null;
        this.editingText = null;
        this._pendingTap = null;
    }

    get doubleClickEnabled () {
        return false;
    }

    /**
     *
     * @type {string}
     */
    get cursor () {
        return 'text';
    }

    get isDrawingTool () {
        return true;
    }

    onActivate (e) {

    }

    onDeactivate (e) {
        this.cancel();
        if(this.editingText) {
            this.finishEditingText();
        }
        this.hoveredOverText = null;
    }

    _editableText (item) {
        return item && item.className === 'PointText' && !item.parent.parent ? item : null;
    }

    onMouseMove (e) {
        super.onMouseMove(e);

        this.hoveredOverText = this._editableText(e.item);
        if(this.hoveredOverText) {
            this.setCursor('text');
        } else {
            this.setCursor('url(cursors/text.png) 32 32, auto');
        }
    }

    onMouseDown (e) {

        // Ignore clicks during two-finger gesture
        if (window.Wick && Wick.gesture && Wick.gesture.active) {
            return;
        }

        if (this.editingText) {
            this.finishEditingText();
            return;
        }

        // A second finger can turn this touch into a gesture before release.
        if (e.event.type === 'touchstart' || e.event.pointerType === 'touch') {
            this._pendingTap = { point: e.point, text: this._editableText(e.item) };
            return;
        }

        this._editAt(e.point, this.hoveredOverText);
        const target = e.event.target;
        const oldTargetOnClick = target.onclick;
        target.onclick = targetEvent => {
            oldTargetOnClick && oldTargetOnClick(targetEvent);
            target.onclick = oldTargetOnClick;
            if (this.editingText) this.editingText.focus();
        };
    }

    _editAt (point, existingText) {
        if (existingText) {
            this.editingText = existingText;
        } else {
            var text = new this.paper.PointText(point);
            text.justification = 'left';
            text.fillColor = this.getSetting('fillColor').rgba;
            text.content = 'Text';
            text.fontSize = 24;

            var wickText = new Wick.Path({json: text.exportJSON({asString:false})});
            if(!this.project.activeFrame) {
                // Automatically add a frame is there isn't one
                this.project.insertBlankFrame();
            }
            this.project.activeFrame.addPath(wickText);

            this.project.view.render();

            this.editingText = wickText.view.item;
        }
        this.editingText.edit(this.project.view.paper);
    }

    cancel () {
        this._pendingTap = null;
    }

    onMouseUp (e) {
        const tap = this._pendingTap;
        if (!tap) return;
        this.cancel();

        const event = e.event;
        if (Wick.gesture.active || event.type === 'touchcancel' || event.type === 'pointercancel') return;
        if (event.touches && (event.touches.length || event.changedTouches.length > 1)) return;
        this._editAt(tap.point, tap.text);
    }

    reset () {
        this.cancel();
        this.finishEditingText();
    }

    /**
     * Stop editing the current text and apply changes.
     */
    finishEditingText () {
        if(!this.editingText) return;
        this.editingText.finishEditing();
        if(this.editingText.content === '') {
            this.editingText.remove();
        }
        this.editingText = null;
        this.fireEvent({eventName: 'canvasModified', actionName: 'text'});
    }
}
