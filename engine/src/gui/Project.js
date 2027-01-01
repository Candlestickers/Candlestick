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

/**
 * The Project GUIElement handles the creation of the canvas and drawing the rest of the GUIElements.
 */
Wick.GUIElement.Project = class extends Wick.GUIElement {
    /**
     * Create a new GUIElement and build the canvas.
     */
    constructor (model) {
        super(model);

        this._canvas = document.createElement('canvas');
        this._ctx = this._canvas.getContext('2d');

        this._canvasContainer = document.createElement('div');
        this._canvasContainer.style.width = "100%";
        this._canvasContainer.style.height = "100%";
        this._canvasContainer.appendChild(this._canvas);

        this._drawnElements = [];

        this._mouse = {x: 0, y: 0};
        this._mouseHoverTargets = [];

        this._scrollX = 0;
        this._scrollY = 0;
        this.usingTouch = false;
        this.multiSelectFrames = false;

        this._popupMenu = null;

        this._onProjectModified = () => {};
        this._onProjectSoftModified = () => {};

        this._attachedDocumentEvents = [];
        this._attachedCanvasEvents = [];

    }

    /**
     * Create an event on the document. Saves a reference to the event internally.
     */
    createDocumentEvent (event, callback, c) {
        document.addEventListener(event, callback, c);

        this._attachedDocumentEvents.push({
            event,
            fn: callback,
        });
    }

    /**
     * Create an event on the canvas. Saves a reference to the event internally.
     */
    createCanvasEvent (event, callback, c) {
        this._canvas.addEventListener(event, callback, c);

        this._attachedCanvasEvents.push({
            event,
            fn: callback,
        });
    }


    /**
     * Removes all events from the document and canvas.
     */
    removeAllEventListeners () {
        this._cancelTouch();
        this._attachedDocumentEvents.forEach((evt) => {
            document.removeEventListener(evt.event, evt.fn);
        }); 

        this._attachedCanvasEvents.forEach((evt) => {
            this._canvas.removeEventListener(evt.event, evt.fn);
        });
    }

    /**
     * The div containing the GUI canvas
     */
    get canvasContainer () {
        return this._canvasContainer;
    }

    set canvasContainer (canvasContainer) {
        this._canvasContainer = canvasContainer;

        if(this._canvas !== this._canvasContainer.children[0]) {
            this._canvasContainer.innerHTML = '';
            this._canvasContainer.appendChild(this._canvas);
        }

        if(!this._mouseEventsAttached) {
            // Mouse events
            this.createDocumentEvent('mousemove', e => {
                if(this._touch) return;
                this._onMouseMove(e);
            }, false);

            this.createDocumentEvent('mouseup', e => {
                if(this._touch) return;
                this._onMouseUp(e);
            }, false);

            this.createCanvasEvent('mousedown', e => {
                if(this._touch) return;
                this._timeline_onMouseDown(e);
            }, false);

            // Auto-close popup menu if there is a click off-canvas
            this.createDocumentEvent('mousedown', e => {
                if(e.touches) return;
                if(e.target !== this._canvas) {
                    this.closePopupMenu();
                    this.draw();
                }
            }, false);

            // Scroll events
            $(this._canvas).on('mousewheel', this._onMouseWheel.bind(this));

            // Use the current pointer so a mouse or pen still works on a touchscreen
            this._canvas.style.touchAction = 'none';
            this.createDocumentEvent('pointerdown', e => {
                if(e.target !== this._canvas) this._setTouchMode(e.pointerType === 'touch');
            });
            this.createCanvasEvent('pointerdown', e => {
                if(e.pointerType !== 'touch') {
                    this._setTouchMode(false);
                    return;
                }
                e.preventDefault();
                if(!e.isPrimary || this._touch) {
                    this._cancelTouch();
                    return;
                }
                if(this.canvasClicked) return;
                this._canvas.setPointerCapture(e.pointerId);
                this._startTouch(e);
            });
            this.createCanvasEvent('pointermove', e => {
                if(e.pointerId === this._touch?.id) this._moveTouch(e);
                else if(e.pointerType !== 'touch') this._setTouchMode(false);
            });
            this.createCanvasEvent('pointerup', e => {
                if(e.pointerId === this._touch?.id) this._endTouch(e);
            });
            const cancel = e => {
                if(e.pointerId === this._touch?.id) this._cancelTouch();
            };
            this.createCanvasEvent('lostpointercapture', cancel);
            this.createCanvasEvent('pointercancel', cancel);

            this._mouseEventsAttached = true;
        }
    }

    _setTouchMode (touch) {
        if(this.usingTouch === touch || this._touch) return;
        this.usingTouch = touch;
        if(!touch) this.multiSelectFrames = false;
        this.canvas.dispatchEvent(new CustomEvent('wickTimelineInputChange'));
        if(this.canvas.offsetWidth) this.draw();
    }

    _startTouch (e) {
        const G = Wick.GUIElement;
        const wasTouch = this.usingTouch;
        this._setTouchMode(true);
        this._onMouseMove({clientX: e.clientX, clientY: e.clientY, buttons: 0});
        const target = this._getTopMouseTarget();
        const ruler = target instanceof G.NumberLine;
        const onPlayhead = ruler && target.mousePlayheadPosition === target.model.playheadPosition;
        // A first touch on a mouse scrollbar must not edit the frame underneath
        const scrollbar = !wasTouch && (
            (this._mouse.x >= G.LAYERS_CONTAINER_WIDTH && this._mouse.y >= this.canvas.height - G.SCROLLBAR_SIZE) ||
            (this.model.activeTimeline.layers.length > 1 && this._mouse.x >= this.canvas.width - G.SCROLLBAR_SIZE &&
                this._mouse.y >= G.BREADCRUMBS_HEIGHT + G.NUMBER_LINE_HEIGHT)
        );
        const touch = this._touch = {
            id: e.pointerId, start: e, target,
            x: this.scrollX, y: this.scrollY,
            horizontal: this._mouse.x >= G.LAYERS_CONTAINER_WIDTH && this._mouse.y >= G.BREADCRUMBS_HEIGHT,
            vertical: this._mouse.y >= G.BREADCRUMBS_HEIGHT + G.NUMBER_LINE_HEIGHT,
            edit: onPlayhead || target instanceof G.OnionSkinRange,
            moved: scrollbar,
        };
        if(scrollbar) return;

        // Wait for release to toggle a frame so swipes and hold-to-drag still work
        touch.selectingFrames = this.multiSelectFrames && (target instanceof G.Frame ||
            target instanceof G.Tween || target instanceof G.FramesContainer);

        // A quick swipe must never select, create or move a frame
        if(target instanceof G.Layer || target instanceof G.Frame ||
           target instanceof G.Tween || target instanceof G.FramesContainer) {
            touch.timer = setTimeout(() => {
                touch.edit = true;
                if(!touch.selectingFrames) this._timeline_onMouseDown(e);
            }, 350);
        }
    }

    _moveTouch (e) {
        const touch = this._touch;
        const dx = touch.start.clientX - e.clientX;
        const dy = touch.start.clientY - e.clientY;
        if(!touch.moved) {
            if(Math.hypot(dx, dy) < 8) return;
            clearTimeout(touch.timer);
            touch.moved = true;
            if(touch.edit) {
                if(!this.canvasClicked) this._timeline_onMouseDown(touch.start);
                // Anchor the edit preview at the original press
                this._onMouseDrag(touch.start);
                this.draw();
            } else {
                this._mouseHoverTargets = [];
            }
        }
        if(touch.edit) {
            this._onMouseMove({clientX: e.clientX, clientY: e.clientY, buttons: 1});
        } else {
            if(touch.horizontal) this.scrollX = touch.x + dx;
            if(touch.vertical) this.scrollY = touch.y + dy;
            this.draw();
        }
    }

    _endTouch (e) {
        const touch = this._touch;
        clearTimeout(touch.timer);
        this._moveTouch(e);
        if(!touch.moved && touch.selectingFrames) {
            const target = touch.target;
            const frame = target instanceof Wick.GUIElement.Tween ? target.model.parentFrame : target.model;
            if(frame instanceof Wick.Frame) frame.guiElement.onMouseDown(touch.start, true);
            return this._clearTouch();
        }
        if(!touch.moved && !this.canvasClicked) this._timeline_onMouseDown(touch.start);
        if(touch.moved && touch.edit) {
            const ghost = touch.target._ghost;
            // Dropping outside the timeline must not remove any of the dragged frames
            if(ghost instanceof Wick.GUIElement.FrameGhost && ghost._frames.some(frame =>
                frame.start + ghost.moveCols < 1 ||
                !frame.parentTimeline.layers[frame.parentLayer.index + ghost.moveRows]
            )) return this._cancelTouch();
            if(ghost instanceof Wick.GUIElement.FrameEdgeGhost && ghost._edge === 'left' &&
                ghost._frames.some(frame => frame.start + ghost.moveCols < 1)) return this._cancelTouch();
        }
        if(this.canvasClicked) this._onMouseUp(e);
        this._clearTouch();
    }

    _cancelTouch () {
        if(!this._touch) return;
        const { target, timer } = this._touch;
        clearTimeout(timer);
        clearInterval(this.autoscrollInterval);
        this.autoscrollInterval = null;
        this._isDragging = this.canvasClicked = false;
        if(target instanceof Wick.GUIElement.FramesContainer) target._selectionBox = null;
        if(target instanceof Wick.GUIElement.Frame || target instanceof Wick.GUIElement.Tween) target._ghost = null;
        this._clearTouch();
    }

    _clearTouch () {
        this._touch = null;
        this._mouse = {x: -1, y: -1};
        this._mouseHoverTargets = [];
        this.draw();
    }

    /**
     * Resize the canvas so that it fits inside the canvas container, call this when the size of the canvas container changes.
     */
    resize () {
        if(!this._canvasContainer || !this._canvas) return;

        var containerWidth = this.canvasContainer.offsetWidth;
        var containerHeight = this.canvasContainer.offsetHeight;

        // Round off canvas size to avoid blurryness.
        containerWidth = Math.floor(containerWidth) - 2;
        containerHeight = Math.floor(containerHeight) - 1;

        if(this._canvas.width !== containerWidth) {
            this._canvas.width = containerWidth;
        }
        if(this._canvas.height !== containerHeight) {
            this._canvas.height = containerHeight;
        }
    };

    /**
     * Draw this GUIElement and update the mouse state
     */
    draw () {
        var ctx = this.ctx;

        // Make sure canvas is the correct size
        this.resize();

        if(this.usingTouch && this.canvas.width && this.canvas.height) {
            this._scrollX = Math.min(this._scrollX, this.horizontalScrollSpace);
            this._scrollY = Math.min(this._scrollY, this.verticalScrollSpace);
        }

        // Reset drawn objects list
        this._drawnElements = [];

        // Draw the entire GUI
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.model.activeTimeline.guiElement.draw();

        // Draw current popup menu
        if(this._popupMenu) {
            this._popupMenu.draw();
        }

        // Draw tooltips
        this._mouseHoverTargets.forEach(target => {
            if(target.tooltip) {
                target.tooltip.draw(target.localTranslation.x, target.localTranslation.y);
            }
        });
    }

    /**
     * Give a function to call when the timeline modifies the project.
     * @param {function} fn - the function to call
     */
    onProjectModified (fn) {
        this._onProjectModified = fn;
    }

    /**
     * Give a function to call when the timeline "soft modifies" the project (moving the playhead, etc).
     * @param {function} fn - the function to call
     */
    onProjectSoftModified (fn) {
        this._onProjectSoftModified = fn;
    }

    /**
     * Add a GUIElement to the list of objects that were drawn in the last draw call.
     * @param {Wick.GUIElement} elem - the GUIElement to add
     */
    markElementAsDrawn (elem) {
        this._drawnElements.push(elem);
    }

    /**
     * The amount the timeline is scrolled horizontally.
     * @type {number}
     */
    get scrollX () {
        return this._scrollX;
    }

    set scrollX (scrollX) {
        if(scrollX < 0) scrollX = 0;
        if(scrollX > this.horizontalScrollSpace) scrollX = this.horizontalScrollSpace;
        this._scrollX = scrollX;
    }

    /**
     * The amount the timeline is scrolled vertically.
     * @type {number}
     */
    get scrollY () {
        return this._scrollY;
    }

    set scrollY (scrollY) {
        if(scrollY < 0) scrollY = 0;
        if(scrollY > this.verticalScrollSpace) scrollY = this.verticalScrollSpace;
        this._scrollY = scrollY;
    }

    /**
     * The amount of distance the timeline can be scrolled horizontally. Depends on the number of frames.
     * @type {number}
     */
    get horizontalScrollSpace () {
        if(this.usingTouch) {
            // Leave room to add frames beyond the last occupied cell
            const width = this.canvas.width - Wick.GUIElement.LAYERS_CONTAINER_WIDTH;
            return Math.max(0, this.model.activeTimeline.length * this.gridCellWidth - width / 2);
        }
        return (this.model.activeTimeline.length * this.gridCellWidth * 3) + 500;
    }

    /**
     * The amount of distance the timeline can be scrolled vertically. Depends on the number of layers.
     * @type {number}
     */
    get verticalScrollSpace () {
        if(this.usingTouch) {
            const footer = Wick.GUIElement.IS_MOBILE ? 0 : Wick.GUIElement.SCROLLBAR_SIZE;
            const height = this.canvas.height - Wick.GUIElement.BREADCRUMBS_HEIGHT - Wick.GUIElement.NUMBER_LINE_HEIGHT - footer;
            return Math.max(0, (this.model.activeTimeline.layers.length + 1) * this.gridCellHeight - height);
        }
        return this.model.activeTimeline.layers.length * this.gridCellHeight + this.gridCellHeight * 2;
    }

    /**
     * Open a popup menu
     * @param {Wick.GUIElement.PopupMenu} popupMenu - the PopupMenu to open
     */
    openPopupMenu (popupMenu) {
        this._popupMenu = popupMenu;
        this.draw();
    }

    /**
     * Close the current popup menu
     */
    closePopupMenu () {
        this._popupMenu = null;
        this.draw();
    }

    /**
     * String representation of the current frame size, can be "small", "normal", or "large".
     * @type {string}
     */
    get frameSizeMode () {
        if(Wick.GUIElement.GRID_DEFAULT_CELL_WIDTH === Wick.GUIElement.GRID_SMALL_CELL_WIDTH) {
            return 'small';
        } else if(Wick.GUIElement.GRID_DEFAULT_CELL_WIDTH === Wick.GUIElement.GRID_NORMAL_CELL_WIDTH) {
            return 'normal'
        } else if(Wick.GUIElement.GRID_DEFAULT_CELL_WIDTH === Wick.GUIElement.GRID_LARGE_CELL_WIDTH) {
            return 'large';
        }
    }

    /**
     * Drop an asset onto the timeline.
     * @param {string} uuid - The UUID of the desired asset.
     * @param {number} x - The x location of the image after creation in relation to the window.
     * @param {number} y - The y location of the image after creation in relation to the window.
     * @param {boolean} drop - If true, will drop the asset with the uuid onto the hovered frame, modifying the frame.
     */
    dragAssetAtPosition (uuid, x, y, drop) {
        this._onMouseMove({clientX: x, clientY: y, buttons: 0});
        var target = this._getTopMouseTarget();
        if(!target || !(target.model instanceof Wick.Frame)) {
            return;
        }

        var frame = target.model;
        var asset = target.project.model.getAssetByUUID(uuid);
        var oldSound = frame.sound;
        frame.sound = asset;

        if(drop) {
            this.projectWasModified();
        } else {
            this.draw();
            if(oldSound) {
                frame.sound = oldSound;
            } else {
                frame.removeSound();
            }
        }
    }

    /**
     * Auto scrolls the timeline if the playhead is considered off-screen.
     * This is built specifically for moving the playead with hotkeys.
     */
    checkForPlayheadAutoscroll () {
        var scrollWidth = this.canvas.width;
        scrollWidth -= Wick.GUIElement.LAYERS_CONTAINER_WIDTH;
        if(!this.usingTouch) scrollWidth -= Wick.GUIElement.SCROLLBAR_SIZE;
        scrollWidth -= this.gridCellWidth;

        var scrollMin = this.scrollX;
        var scrollMax = this.scrollX + scrollWidth;

        var playheadPosition = this.model.activeTimeline.playheadPosition;
        var playheadX = (playheadPosition - 1) * this.gridCellWidth;

        if(playheadX < scrollMin) {
            this.scrollX = playheadX;
            this.draw();
        } if (playheadX > scrollMax) {
            this.scrollX = playheadX - scrollWidth;
            this.draw();
        }
    }

    _onMouseMove (e) {
        // Update mouse position
        var rect = this._canvas.getBoundingClientRect();
        this._mouse = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };

        // Optimization: Only update if the mouse is on the canvas (unless something is being dragged)
        var mouseOffCanvas = (
            this._mouse.x < 0 ||
            this._mouse.y < 0 ||
            this._mouse.x > this.canvas.width ||
            this._mouse.y > this.canvas.height);
        if(e.buttons === 0 && !this.canvasClicked && mouseOffCanvas) {
            if(this._mouseHoverTargets.length > 0) {
                this._mouseHoverTargets = [];
                this.draw();
            }
            return;
        }

        // Update mouse targets
        if(e.buttons === 0) {
            // Mouse moved - find new hover targets
            this._mouseHoverTargets = this._drawnElements.filter(elem => {
                return elem.model.project && elem.mouseInBounds(this._mouse);
            });

            // Update cursor
            var top = this._getTopMouseTarget();
            if(top) {
                this.canvas.style.cursor = top.cursor
            } else {
                this.canvas.style.cursor = 'default';
            }
        } else {
            // Mouse is dragging - fire drag events if needed
            if(!this.canvasClicked) {
                // Don't drag if the click didn't originate from the canvas.
            } else if (!this._mouseHasMoved(this._clickXY, {x:e.clientX, y:e.clientY}, 5)) {
                // Don't start dragging things until the mouse has moved a little bit.
            } else {
                this._onMouseDrag(e);
            }
        }

        this.draw();
    }

    _timeline_onMouseDown (e) {
        this.closePopupMenu();
        this.canvasClicked = true;
        this._clickXY = {x: e.clientX, y: e.clientY};

        if(this._mouseHoverTargets.length === 0) {
            // Clicked nothing - clear the selection
            this.model.selection.clear();
        } else {
            // Clicked something - run that element's onMouseDown
            this._lastClickedElem = this._getTopMouseTarget();
            this._lastClickedElem.onMouseDown(e);
        }

        this.draw();
    }

    _onMouseUp (e) {
        // Call mouse event functions on the elements interacted with
        var target = this._getTopMouseTarget();
        if(this.canvasClicked && this._isDragging) {
            target && target.onMouseUp(e);
        } else if (this.canvasClicked && this._lastClickedElem === target) {
            target && target.onMouseUp(e);
        }

        this.canvasClicked = false;
        this._isDragging = false;

        if(!this._touch) {
            this.draw();
            this._onMouseMove(e);
        }

        clearInterval(this.autoscrollInterval);
        this.autoscrollInterval = null;
    }

    _onMouseDrag (e) {
        this._isDragging = true;

        // Call event functons on the elements interacted with
        var target = this._getTopMouseTarget();
        if(target) {
            this.canvas.style.cursor = 'grabbing';
            target.onMouseDrag(e);
            this._doAutoScroll(target);
        }
    }

    /**
     * Refers to mousewheel events on the timeline.
     * @param {*} e 
     */
    _onMouseWheel (e) {
        this._setTouchMode(false);
        e.preventDefault();
        if (!this.model.isPublished) {
            // Modifier + scroll (zoom instead of scroll if ctrl/ cmmd/ alt keys)
            if (e.ctrlKey || e.metaKey || e.altKey) {
                var frameDelta = (e.deltaY * e.deltaFactor);
                this._canvas.dispatchEvent(new CustomEvent('wickFrameSizeScroll', {
                    detail: { delta: frameDelta },
                    bubbles: true
                }));
                return;
            }
            var dx = e.deltaX * e.deltaFactor * 0.5;
            var dy = e.deltaY * e.deltaFactor * 0.5;
            this.scrollX += dx;
            this.scrollY -= dy;
            this.draw();
        }
    }

    _getTopMouseTarget () {
        var l = this._mouseHoverTargets.length-1;
        return this._mouseHoverTargets[l];
    }

    _doAutoScroll (target) {
        if(this.autoscrollInterval) return;

        this.autoscrollInterval = setInterval(() => {
            var left = Wick.GUIElement.LAYERS_CONTAINER_WIDTH;
            var scrollbar = this.usingTouch ? 0 : Wick.GUIElement.SCROLLBAR_SIZE;
            var right = this.canvas.width - scrollbar;
            var top = Wick.GUIElement.NUMBER_LINE_HEIGHT + Wick.GUIElement.BREADCRUMBS_HEIGHT;
            var bottom = this.canvas.height - scrollbar;

            var distFromLeft = this._mouse.x - left;
            var distFromRight = this._mouse.x - right;
            var distFromTop = this._mouse.y - top;
            var distFromBottom = this._mouse.y - bottom;

            if(target.canAutoScrollX) {
                if(this._mouse.x > right) {
                    this.scrollX += distFromRight * Wick.GUIElement.AUTO_SCROLL_SPEED;
                }
                if(this._mouse.x < left) {
                    this.scrollX += distFromLeft * Wick.GUIElement.AUTO_SCROLL_SPEED;
                }
            }
            if(target.canAutoScrollY) {
                if(this._mouse.y > bottom) {
                    this.scrollY += distFromBottom * Wick.GUIElement.AUTO_SCROLL_SPEED;
                }
                if(this._mouse.y < top) {
                    this.scrollY += distFromTop * Wick.GUIElement.AUTO_SCROLL_SPEED;
                }
            }

            this.draw();
        }, 16);
    }

    _mouseHasMoved (origMouse, currMouse, amount) {
        var d = {
            x: Math.abs(origMouse.x - currMouse.x),
            y: Math.abs(origMouse.y - currMouse.y),
        };
        return d.x > amount || d.y > amount;
    }
}
