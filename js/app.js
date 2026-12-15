/**
 * CalcPro Application Entry Point
 * Wires together CalcEngine, CalcStorage, and CalcUI.
 */
(function () {
  'use strict';

  var Engine = window.CalcEngine;
  var Storage = window.CalcStorage;
  var UI = window.CalcUI;

  var MAX_HISTORY = 50;
  var scientificMode = Boolean(Storage.getItem('scientific', false));
  var angleMode = Storage.getItem('angleMode', 'deg') === 'rad' ? 'rad' : 'deg';
  var savedMemory = Storage.getItem('memory', null);
  var memoryValue = typeof savedMemory === 'number' && Number.isFinite(savedMemory) ? savedMemory : null;
  var historyOpen = Boolean(Storage.getItem('historyOpen', false));

  function resolveInitialTheme() {
    var savedTheme = Storage.getItem('theme', null);
    if (savedTheme === 'dark' || savedTheme === 'light') {
      return savedTheme;
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  var theme = resolveInitialTheme();

  function loadHistory() {
    var raw = Storage.getItem('history', []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (item) {
      return item && typeof item.expression === 'string' && typeof item.result === 'string';
    }).slice(0, MAX_HISTORY);
  }

  var history = loadHistory();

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
    onEvaluateSuccess: function (entry) {
      history.unshift(entry);
      if (history.length > MAX_HISTORY) {
        history.length = MAX_HISTORY;
      }
      Storage.setItem('history', history);
      ui.renderHistory(history);
    },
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
    },
    onToggleHistory: function () {
      historyOpen = !historyOpen;
      Storage.setItem('historyOpen', historyOpen);
      ui.setHistoryOpen(historyOpen);
    },
    onToggleTheme: function () {
      theme = theme === 'dark' ? 'light' : 'dark';
      Storage.setItem('theme', theme);
      ui.setTheme(theme);
    },
    onClearHistoryRequest: function () {
      if (history.length > 0) {
        ui.setHistoryConfirmVisible(true);
      }
    },
    onClearHistoryConfirm: function () {
      history = [];
      Storage.removeItem('history');
      ui.renderHistory(history);
      ui.setHistoryConfirmVisible(false);
    },
    onClearHistoryCancel: function () {
      ui.setHistoryConfirmVisible(false);
    },
    onHistorySelect: function (item) {
      ui.loadFromHistory(item);
      if (window.innerWidth < 980) {
        historyOpen = false;
        Storage.setItem('historyOpen', false);
        ui.setHistoryOpen(false);
      }
    }
  });

  ui.setTheme(theme);
  ui.setScientificMode(scientificMode);
  ui.setAngleMode(angleMode);
  ui.setMemoryIndicator(memoryValue !== null);
  ui.renderHistory(history);
  ui.setHistoryOpen(historyOpen);
  ui.renderDisplay();

  // Full keyboard support
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.altKey) return;

    // Ctrl+C copies raw result when no text is highlighted
    if (e.ctrlKey) {
      if (e.key.toLowerCase() === 'c' && !window.getSelection().toString()) {
        e.preventDefault();
        ui.copyResult();
      }
      return;
    }

    var key = e.key;

    if (key >= '0' && key <= '9') {
      e.preventDefault();
      ui.handleAction('digit', key);
      ui.flashKey(key);
    } else if (key === '.') {
      e.preventDefault();
      ui.handleAction('decimal', '.');
      ui.flashKey('.');
    } else if (key === '+' || key === '-' || key === '*' || key === '/' || key === '^') {
      e.preventDefault();
      ui.handleAction('op', key);
      ui.flashKey(key);
    } else if (key === '%' || key === '!') {
      e.preventDefault();
      ui.handleAction('postfix', key);
      ui.flashKey(key);
    } else if (key === '(' || key === ')') {
      e.preventDefault();
      ui.handleAction('paren', key);
      ui.flashKey(key);
    } else if (key === 'Enter' || key === '=') {
      e.preventDefault();
      ui.handleAction('equals');
      ui.flashKey('Enter');
    } else if (key === 'Backspace') {
      e.preventDefault();
      ui.handleAction('delete');
      ui.flashKey('Backspace');
    } else if (key === 'Escape') {
      e.preventDefault();
      if (historyOpen && window.innerWidth < 980) {
        historyOpen = false;
        Storage.setItem('historyOpen', false);
        ui.setHistoryOpen(false);
      } else {
        ui.handleAction('clear');
        ui.flashKey('Escape');
      }
    } else if (key.toLowerCase() === 'h') {
      e.preventDefault();
      historyOpen = !historyOpen;
      Storage.setItem('historyOpen', historyOpen);
      ui.setHistoryOpen(historyOpen);
    } else if (key.toLowerCase() === 's') {
      e.preventDefault();
      scientificMode = !scientificMode;
      Storage.setItem('scientific', scientificMode);
      ui.setScientificMode(scientificMode);
    }
  });
}());
