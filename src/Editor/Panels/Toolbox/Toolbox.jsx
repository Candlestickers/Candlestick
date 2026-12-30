/*
 * Copyright 2020 WICKLETS LLC
 *
 * This file is part of Wick Editor.
 *
 * Wick Editor is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Wick Editor is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Wick Editor.  If not, see <https://www.gnu.org/licenses/>.
 */

import React, { Component } from 'react';
import ResizeDetector from 'react-resize-detector';
import './_toolbox.scss';
import 'bootstrap/dist/css/bootstrap.min.css';

import WickInput from 'Editor/Util/WickInput/WickInput';
import ToolboxBreak from './ToolboxBreak/ToolboxBreak';
import ToolButton from './ToolButton/ToolButton';
import ToolSettings from './ToolSettings/ToolSettings';
import CanvasActions from './CanvasActions/CanvasActions';
import { getEditActions } from '../DeleteCopyPaste/DeleteCopyPaste';
import MobileToolColors from './MobileToolColors';
import { shapeTools } from '../Inspector/InspectorShapes';
import PopupMenu from 'Editor/Util/PopupMenu/PopupMenu';

var classNames = require('classnames');

const colorTools = ['brush', 'pencil', ...shapeTools, 'text', 'fillbucket'];
const fullToolWidth = 9 * 36 + 19 + 63; // Nine tools, divider and color pickers

function getCanvasActions(project, previewPlaying) {
  const selected = previewPlaying ? [] : project.selection.getSelectedObjects('Canvas');
  if (!selected.length) return {};

  // Check for an unselected neighbor for layers
  const items = new Set(selected.map(object => object.view.item || object.view.group));
  let backward = false;
  let forward = false;
  for (const item of items) {
    if (item.previousSibling && !items.has(item.previousSibling)) backward = true;
    if (item.nextSibling && !items.has(item.nextSibling)) forward = true;
    if (backward && forward) break;
  }

  // Text and images are also Wick paths, but aren't editable vector shapes
  const pathsOnly = selected.every(object => object.view.item instanceof window.paper.PathItem);
  const boolean = selected.length > 1 && !!project.activeFrame && pathsOnly;
  return { alignment: true, layers: backward || forward, backward, forward, boolean, more: true, pathsOnly };
}

class Toolbox extends Component {
  constructor(props) {
    super(props);

    this.state = {
      shapeTool: shapeTools[0],
      openSettings: null,
      moreCanvasActionsPopoverOpen: false,
      dropdownSelector: null
    }

    this.toolButtonProps = {
      setActiveTool: this.props.setActiveTool,
      className: classNames("toolbox-item", {mobile: this.props.renderSize === "small"}), 
      getActiveToolName: this.props.getActiveToolName,
    }

    // List of callbacks to call on Scroll.
    this.scrollFns = [];

    this.toolDropdowns = {
      cursors: {active: 'cursor', options: ['cursor', 'pathcursor']},
      brushes: {active: 'brush', options: ['brush', 'pencil']},
      eraser: 'eraser',
      shapes: 'shapes',
      text: 'text',
      tools: {active: 'fillbucket', options: ['fillbucket', 'eyedropper']}
    }
  }

  // Keep the last shape selected by a shortcut or the inspector.
  static getDerivedStateFromProps({ activeToolName }, { shapeTool }) {
    if (activeToolName !== shapeTool && shapeTools.includes(activeToolName)) {
      return { shapeTool: activeToolName };
    }
    return null;
  }

  renderAction = (action, i) => {
    if (action === 'break') {
      return (
        <ToolboxBreak/>
      );
    }
    return(
      <ToolButton
        {...this.toolButtonProps}
        activeTool={this.props.activeToolName}
        action={action.action}
        className='toolbox-item'
        name={action.icon}
        key={i}
        tooltip={action.tooltip} />
    );
  }

  renderToolButtonFromAction = (action, disabled = false) => {
    return (
      <ToolButton
      {...this.toolButtonProps}
      keyMap={this.props.keyMap}
      disabled={disabled}
      useClickEvent
      action={action.action}
      name={action.icon}
      tooltip={action.tooltip} />
    );
  }

  renderShapesButton = () => (
    <ToolButton key="shapes" {...this.toolButtonProps} keyMap={this.props.keyMap}
      name={this.state.shapeTool} icon="shapes" tooltip="Shapes" shortcutTools={shapeTools} />
  )

  renderToolButtons = () => {
    return (
      <div className="tool-collection-container">
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='cursor' tooltip="Cursor" />
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='brush' tooltip="Brush" />
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='pencil' tooltip="Pencil" />
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='eraser' tooltip="Eraser" />
        {this.renderShapesButton()}
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='pathcursor' tooltip="Path Cursor" />
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='text' tooltip="Text" />
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='fillbucket' tooltip="Fill Bucket" />
        <ToolButton {...this.toolButtonProps} keyMap={this.props.keyMap} name='eyedropper' tooltip="Eyedropper" />
      </div>
    )
  }

  renderColorPickers = () => {
    return (
      <div className="tool-collection-container">
        <div className="color-container toolbox-item" id="fill-color-picker-container">
          <WickInput
            type="color"
            color={this.props.getToolSetting('fillColor').rgba}
            onChange={(color) => {this.props.setToolSetting('fillColor', new window.Wick.Color(color));}}
            id="tool-box-fill-color"
            tooltipID="tool-box-fill-color"
            tooltip="Fill Color"
            placement="bottom"
            colorPickerType={this.props.colorPickerType}
            changeColorPickerType={this.props.changeColorPickerType}
            updateLastColors={this.props.updateLastColors}
            lastColorsUsed={this.props.lastColorsUsed}
            />
        </div>
        <div className="color-container toolbox-item" id="stroke-color-picker-container">
          <WickInput
            type="color"
            color= {this.props.getToolSetting('strokeColor').rgba}
            onChange={(color) => {this.props.setToolSetting('strokeColor', new window.Wick.Color(color));}}
            id="tool-box-stroke-color"
            tooltipID="tool-box-stroke-color"
            tooltip="Stroke Color"
            placement="bottom"
            stroke={true}
            colorPickerType={this.props.colorPickerType}
            changeColorPickerType={this.props.changeColorPickerType}
            lastColorsUsed={this.props.lastColorsUsed}
            />
        </div>
      </div>
    )
  }

  renderEditButtons = () => {
    const { project, editorActions } = this.props;
    const { canUndo, canRedo, canDelete, canCopy, canPaste } = getEditActions(project);
    return (
      <>
        {canDelete && this.renderToolButtonFromAction(editorActions.delete)}
        {canCopy && this.renderToolButtonFromAction(editorActions.copy)}
        {canPaste && this.renderToolButtonFromAction(editorActions.paste)}
        {this.renderToolButtonFromAction(editorActions.undo, !canUndo)}
        {this.renderToolButtonFromAction(editorActions.redo, !canRedo)}
      </>
    );
  }

  renderWideToolbox = (available, colors) => {
    const { renderSize, activeToolName } = this.props;
    const medium = renderSize === 'medium';
    return (
      <div className={'tool-box tool-box-' + renderSize}>
        <ResizeDetector handleHeight={false}>
          {({ width, targetRef }) => (
            <div className="toolbox-tools" ref={targetRef}>
              {medium && width < fullToolWidth ? this.renderToolButtonsMobile() : this.renderToolButtons()}
              <ToolboxBreak/>
              {colors}
            </div>
          )}
        </ResizeDetector>
        {!medium && <ToolboxBreak/>}
        {(!medium || !available.alignment) && <ToolSettings {...this.props} activeTool={activeToolName} />}
        {this.renderCanvasActions(available)}
      </div>
    );
  }

  renderSmallToolbox = (available, colors) => {
    const { activeToolName } = this.props;
    const showDivider = available.alignment || colors || activeToolName === 'eraser';
    return (
      <div className="tool-box tool-box-small">
        {this.renderToolButtonsMobile()}
        {showDivider && <ToolboxBreak className="toolbox-break mobile" />}
        {available.alignment ? this.renderCanvasActions(available) : (
          <ToolSettings
            renderSize={this.props.renderSize}
            isMobile
            activeTool={activeToolName}
            getToolSetting={this.props.getToolSetting}
            setToolSetting={this.props.setToolSetting}
            getToolSettingRestrictions={this.props.getToolSettingRestrictions}
            toggleBrushModes={this.props.toggleBrushModes}
            showBrushModes={this.props.showBrushModes}
          />
        )}
        {colors}
      </div>
    )
  }

  renderToolButtonsMobile = () => {
    let activeToolName = this.props.getActiveToolName();
    for (let i = 0; i < Object.keys(this.toolDropdowns).length; i++) {
      if (typeof this.toolDropdowns[Object.keys(this.toolDropdowns)[i]] === "object" && 
          this.toolDropdowns[Object.keys(this.toolDropdowns)[i]].options.indexOf(activeToolName) !== -1) {
        this.toolDropdowns[Object.keys(this.toolDropdowns)[i]].active = activeToolName;
      }
    }
    return (
      <div className="tool-collection-container">
        {Object.keys(this.toolDropdowns).map((key) => {
          let val = this.toolDropdowns[key];
          if (val === 'shapes') return this.renderShapesButton();
          if (typeof val === 'string') {
            return (<ToolButton key={key} {...this.toolButtonProps} iconClassName="bump-up-no-dropdown" className={classNames("toolbox-item", "mobile")} name={val}/>);
          }
          else {
            let id = "more-" + key + "-popover-button";
            return (
            <div key={key} id={id}>
              <ToolButton {...this.toolButtonProps} 
                className={classNames("toolbox-item", "mobile")} 
                action={() => this.props.setActiveTool(val.active)} 
                secondaryAction={() => this.toggleDropdownSelector(key)} 
                name={val.active}
                dropdown={true}/>
              <PopupMenu
                mobile={true}
                placement={this.props.isMobileLandscape ? 'right' : 'bottom'}
                isOpen={this.state.dropdownSelector === key}
                toggle={() => this.toggleDropdownSelector(key)}
                target={id}
                className={"more-canvas-actions-popover"}
              >
                <div className="tool-selector-popout">
                  {val.options.map((option) => {
                    return (option !== val.active && <ToolButton    
                      key={option}
                      {...this.toolButtonProps}
                      action={() => {
                        val.active = option;
                        this.props.setActiveTool(option);
                        this.toggleDropdownSelector(key);
                      }}
                      className="tool-selector-item" name={option}/>);
                  })}
                </div>
              </PopupMenu>
            </div>
            );
          }
        })}
      </div>
    )
  }

  toggleDropdownSelector = (val) => {
    if (this.state.dropdownSelector === val) {
      this.setState({dropdownSelector: null});
    }
    else {
      this.setState({dropdownSelector: val})
    }
  }

  renderCanvasActions = (available) => {
    const { editorActions, renderSize, previewPlaying } = this.props;
    const showEditButtons = renderSize !== 'small' && !previewPlaying;
    return (
      <div className="toolbox-actions-right-container">
        <div className="toolbox-actions-right">
          {available.alignment && <div id="alignment-canvas-actions-popover-button">
            {this.renderToolButtonFromAction(editorActions.showAlignmentCanvasActions)}
          </div>}
          {available.layers && <div id="layers-canvas-actions-popover-button">
            {this.renderToolButtonFromAction(editorActions.showLayersCanvasActions)}
          </div>}
          {available.boolean && <div id="boolean-canvas-actions-popover-button">
            {this.renderToolButtonFromAction(editorActions.showBooleanCanvasActions)}
          </div>}
          {available.more && <div id="more-canvas-actions-popover-button">
            {this.renderToolButtonFromAction(editorActions.showMoreCanvasActions)}
          </div>}
          <CanvasActions {...this.props} available={available} />
          {showEditButtons && available.alignment && <ToolboxBreak/>}
          {showEditButtons && this.renderEditButtons()}
        </div>
      </div>
    )
  }



  render() {
    const { project, previewPlaying, activeToolName, renderSize } = this.props;
    const small = renderSize === 'small';
    const available = getCanvasActions(project, previewPlaying);
    const editSelection = activeToolName === 'cursor' && available.pathsOnly;
    const showColors = !small || editSelection || (!previewPlaying && colorTools.includes(activeToolName));
    const colors = showColors && (small || editSelection
      ? <MobileToolColors key={activeToolName} {...this.props} editSelection={editSelection} />
      : this.renderColorPickers());

    this.toolButtonProps.className = classNames("toolbox-item", { mobile: small });
    // Let users scroll the landscape toolbar without selecting a tool on touch down
    this.toolButtonProps.useClickEvent = this.props.isMobileLandscape;
    return (
      <div className="tool-box-container" aria-label="Toolbox">
        {small ? this.renderSmallToolbox(available, colors) : this.renderWideToolbox(available, colors)}
      </div>
    );
  }
}

export default Toolbox
