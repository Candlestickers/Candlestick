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
import './_menubar.scss';
import MenuBarButton from './MenuBarButton/MenuBarButton';
import MenuBarIconButton from './MenuBarIconButton/MenuBarIconButton';
import MenuBarSupportButton from './MenuBarSupportButton/MenuBarSupportButton';

class MenuBar extends Component {

  renderDesktop = () => {
    return(
      <div className="docked-pane menu-bar" aria-label="Menu Bar">
        <div className="menu-bar-info-container">
          <MenuBarIconButton
            id="tool-information-button"
            tooltip="Editor Information"
            action={() => this.props.openModal('EditorInfo')}
            icon="mascotmark"
            />

          {<MenuBarSupportButton
            icon="redheart"
            text="Discord! "
            id="support-us-button"
            action={() => window.open("https://discord.gg/5esxxWxd7Z")}
            /> }
          </div>

        <div className="menu-bar-project-name" role="button" onClick={() => this.props.openModal("SimpleProjectSettings")}>
          {this.props.projectName}
        </div>

        <div className="menu-bar-actions-container">

          <MenuBarButton
            text="new"
            action={this.props.openNewProjectConfirmation}
            useClickEvent={true}
          />

          <MenuBarButton
            text="open"
            action={this.props.openProjectFileDialog}
            useClickEvent={true}
          />

          <MenuBarButton
            text="export"
            action={() => {this.props.exporting ? this.props.openExportMedia() : this.props.openExportOptions()}}
          />

          <MenuBarButton
            text="save"
            action={this.props.exportProjectAsWickFile}
            color='save'
          />
          
          <MenuBarIconButton
            icon="gear"
            action={() => this.props.openModal('SettingsModal')}
            useClickEvent={true}
            tooltip="Editor Settings"
            tooltipPlace="left"
            id="editor-settings-button" />
        </div>
      </div>
    )
  }
  
  renderMobile = () => {
    return (
      <div className="docked-pane menu-bar">
        <MenuBarIconButton icon="hamburger" action={() => this.props.openModal('MobileMenuModal')} useClickEvent={true}/>

        {this.props.isMobileLandscape && (
          <>
            <button type="button" className="wick-button menu-bar-save" aria-label="Save project"
                onClick={this.props.exportProjectAsWickFile}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <path d="M7 3v6h8V3M7 21v-8h10v8" />
              </svg>
            </button>
            <MenuBarIconButton
              icon="export"
              action={this.props.exporting ? this.props.openExportMedia : this.props.openExportOptions}
              useClickEvent={true}
            />
          </>
        )}

        <MenuBarSupportButton
          icon="redheart"
          id="support-us-button"
          action={() => window.open("https://discord.gg/5esxxWxd7Z")}
        />

        {!this.props.isMobileLandscape && (
          <>
            <div role="button" onClick={() => this.props.openModal("SimpleProjectSettings")} className="menu-bar-project-name-mobile">
              {this.props.projectName}
            </div>
            <div className="menu-bar-actions-container">
              <MenuBarButton text="save" action={this.props.exportProjectAsWickFile} color="save" />
            </div>
          </>
        )}
      </div>
    );
  }

  render() {
    if (this.props.renderSize === "small") {
      return this.renderMobile();
    }
    else {
      return this.renderDesktop();
    }
  }
}

export default MenuBar
