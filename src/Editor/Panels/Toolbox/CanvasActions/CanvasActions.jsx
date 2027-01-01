import React, { Component } from 'react';

import ActionButton from 'Editor/Util/ActionButton/ActionButton';
import PopupMenu from 'Editor/Util/PopupMenu/PopupMenu';
import './_canvasactions.scss';

var classNames = require("classnames");

class CanvasActions extends Component {
  componentDidUpdate() {
    const { available } = this.props;
    if (!available) return;

    // adjust canvas actions in menu based on selection
    if (!available.more && this.props.showCanvasActions) this.props.toggleCanvasActions(false);
    if (!available.boolean && this.props.showBooleanCanvasActions) this.props.toggleBooleanCanvasActions(false);
    if (!available.layers && this.props.showLayersCanvasActions) this.props.toggleLayersCanvasActions(false);
    if (!available.alignment && this.props.showAlignmentCanvasActions) this.props.toggleAlignmentCanvasActions(false);
  }

  renderActionButton(action) {
    return (
      <ActionButton
        color="tool"
        id={"canvas-action-button-" + action.icon}
        tooltip={action.tooltip}
        action={action.action}
        tooltipPlace={"bottom"}
        icon={action.icon}
        className="canvas-action-button" />
      );
    }

  renderActions = () => {
    return (
      <div className={classNames('actions-container', this.props.renderSize === "small" && "vertical")}>
        {this.renderActionButton(this.props.editorActions.flipHorizontal)}
        {this.renderActionButton(this.props.editorActions.flipVertical)}
        {/* -H.A. */}
      </div>
    );
  }

  renderBooleanActions = () => {
    return (
      <div className={classNames('actions-container', this.props.renderSize === "small" && "vertical")}>
        {this.renderActionButton(this.props.editorActions.booleanUnite)}
        {this.renderActionButton(this.props.editorActions.booleanSubtract)}
        {this.renderActionButton(this.props.editorActions.booleanIntersect)}
        {/* -H.A. */}
      </div>
    );
  }

  renderLayersActions = () => {
    const { available, editorActions } = this.props;
    return (
      <div className={classNames('actions-container', this.props.renderSize === "small" && "vertical")}>
        {(!available || available.backward) && this.renderActionButton(editorActions.sendToBack)}
        {(!available || available.backward) && this.renderActionButton(editorActions.sendBackward)}
        {(!available || available.forward) && this.renderActionButton(editorActions.sendForward)}
        {(!available || available.forward) && this.renderActionButton(editorActions.sendToFront)}
      </div>
    );
  }

  renderAlignmentActions = () => {
    return (
      <div className={classNames('actions-container', this.props.renderSize === "small" && "vertical")}>
        {this.renderActionButton(this.props.editorActions.alignRight)}
        {this.renderActionButton(this.props.editorActions.alignLeft)}
        {this.renderActionButton(this.props.editorActions.alignTop)}
        {this.renderActionButton(this.props.editorActions.alignBottom)}
        {this.renderActionButton(this.props.editorActions.alignX)}
        {this.renderActionButton(this.props.editorActions.alignY)}
        {/* <ToolboxBreak vertical={this.props.renderSize === "small"}/> */}
        {/* -H.A. */}
      </div>
    );
  }

  render () {
    const { available, renderSize, isMobileLandscape } = this.props;
    const menuProps = { mobile: renderSize === "small", placement: isMobileLandscape ? "right" : "bottom" };
    return (
      <div>
        {(!available || available.more) && <PopupMenu
          {...menuProps}
          isOpen={this.props.showCanvasActions}
          toggle={this.props.toggleCanvasActions}
          target="more-canvas-actions-popover-button"
          className={"more-canvas-actions-popover"}
        >
          <div className={classNames("canvas-actions-widget", this.props.renderSize === "small" && "vertical")}>
            {!this.props.previewPlaying && this.renderActions()}
          </div>
        </PopupMenu>}

        {(!available || available.boolean) && <PopupMenu
          {...menuProps}
          isOpen={this.props.showBooleanCanvasActions}
          toggle={this.props.toggleBooleanCanvasActions}
          target="boolean-canvas-actions-popover-button"
          className={"more-canvas-actions-popover"}
        >
          <div className={classNames("canvas-actions-widget", this.props.renderSize === "small" && "vertical")}>
            {!this.props.previewPlaying && this.renderBooleanActions()}
          </div>
        </PopupMenu>}

        {(!available || available.layers) && <PopupMenu
          {...menuProps}
          isOpen={this.props.showLayersCanvasActions}
          toggle={this.props.toggleLayersCanvasActions}
          target="layers-canvas-actions-popover-button"
          className={"more-canvas-actions-popover"}
        >
          <div className={classNames("canvas-actions-widget", this.props.renderSize === "small" && "vertical")}>
            {!this.props.previewPlaying && this.renderLayersActions()}
          </div>
        </PopupMenu>}

        {(!available || available.alignment) && <PopupMenu
          {...menuProps}
          isOpen={this.props.showAlignmentCanvasActions}
          toggle={this.props.toggleAlignmentCanvasActions}
          target="alignment-canvas-actions-popover-button"
          className={"more-canvas-actions-popover"}
        >
          <div className={classNames("canvas-actions-widget", this.props.renderSize === "small" && "vertical")}>
            {!this.props.previewPlaying && this.renderAlignmentActions()}
          </div>
        </PopupMenu>}


      </div>
    )
  }
}

export default CanvasActions
