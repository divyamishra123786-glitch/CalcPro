/**
 * CalcPro Application Entry Point
 * Wires together CalcEngine, CalcStorage, and CalcUI.
 */
(function () {
  'use strict';

  var Engine = window.CalcEngine;
  var Storage = window.CalcStorage;
  var UI = window.CalcUI;

  var scientificMode = Boolean(Storage.getItem('scientific', false));
  var angleMode = Storage.getItem('angleMode', 'deg') === 'rad' ? 'rad' : 'deg';
  var savedMemory = Storage.getItem('memory', null);
  var memoryValue = typeof savedMemory === 'number' && Number.isFinite(savedMemory) ? savedMemory : null;

  function getCurrentNumericValue() {
    var st = ui.getState();
    if (st.justEvaluated) {
      return Number(st.resultRaw) || 0;
    }
    if (!st.expression) {
      return Number(st.resultRaw) || 0;
    }
    try {
      return Engine.cleanFloat(Engine.evaluate(st.expression, {
        angleMode: angleMode,
        ans: st.ans,
        autoClose: true
      }));
    } catch (_e) {
      return Number(st.resultRaw) || 0;
    }
  }

  function handleMemoryAction(action) {
    if (action === 'mem-clear') {
      memoryValue = null;
      Storage.removeItem('memory');
      ui.setMemoryIndicator(false);
      return;
    }

    if (action === 'mem-recall') {
      if (memoryValue !== null) {
        ui.insertValue(String(memoryValue));
      }
      return;
    }

    var current = getCurrentNumericValue();
    if (action === 'mem-add') {
      memoryValue = Engine.cleanFloat((memoryValue || 0) + current);
    } else if (action === 'mem-sub') {
      memoryValue = Engine.cleanFloat((memoryValue || 0) - current);
    }
    Storage.setItem('memory', memoryValue);
    ui.setMemoryIndicator(memoryValue !== null);
  }

  var ui = UI.createUI({
    engine: Engine,
    onMemoryAction: handleMemoryAction,
    onToggleMode: function () {
      scientificMode = !scientificMode;
      Storage.setItem('scientific', scientificMode);
      ui.setScientificMode(scientificMode);
    },
    onToggleAngle: function () {
      angleMode = angleMode === 'deg' ? 'rad' : 'deg';
      Storage.setItem('angleMode', angleMode);
      ui.setAngleMode(angleMode);
    }
  });

  ui.setScientificMode(scientificMode);
  ui.setAngleMode(angleMode);
  ui.setMemoryIndicator(memoryValue !== null);
  ui.renderDisplay();
}());
