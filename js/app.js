/**
 * CalcPro Application Entry Point
 * Wires together CalcEngine, CalcStorage, and CalcUI.
 */
(function () {
  'use strict';

  var Engine = window.CalcEngine;
  var UI = window.CalcUI;

  var ui = UI.createUI({
    engine: Engine
  });

  ui.renderDisplay();
}());
