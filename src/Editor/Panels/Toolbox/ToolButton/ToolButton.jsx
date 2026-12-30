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
import HotKeyInterface from 'Editor/hotKeyMap';
import ActionButton from 'Editor/Util/ActionButton/ActionButton';

import './_toolbutton.scss';

var classNames = require("classnames");

class ToolButton extends Component {
  constructor (props) {
    super(props);

    this.actionDefault = this.props.setActiveTool ?  () => this.props.setActiveTool(this.props.name) : null;
  }

  getHotKey = (action) => {
    return HotKeyInterface.getHotKey(this.props.keyMap, action);
  }
  
  renderSelectButton = () => {
    const { name, icon = name, shortcutTools = [name] } = this.props;
    return (
      <ActionButton
        color="tool"
        isActive={ () => this.props.getActiveToolName() === name }
        id={"tool-button-" + icon}
        tooltip={this.props.tooltip}
        tooltipHotkey={shortcutTools.map(tool => this.getHotKey('activate-' + tool)).filter(Boolean).join(' / ')}
        action={this.props.action ? this.props.action : this.actionDefault}
        disabled={this.props.disabled}
        buttonProps={{ disabled: this.props.disabled }}
        useClickEvent={this.props.useClickEvent}
        secondaryAction={this.props.secondaryAction}
        tooltipPlace={this.props.tooltipPlace ? this.props.tooltipPlace : "bottom"}
        icon={icon}
        className="tool-button-select"
        iconClassName={classNames("tool-button-icon", this.props.iconClassName, { disabled: this.props.disabled })}
        dropdown={this.props.dropdown}
        />
    )
  }

  render () {
    return (
      <div
        className={this.props.className ? this.props.className : ''}>
          <div className="tool-button-select-container">
            {this.renderSelectButton()}
          </div>
      </div>
    );
  }
}

export default ToolButton
