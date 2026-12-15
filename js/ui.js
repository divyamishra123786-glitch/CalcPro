/**
 * CalcPro UI Controller
 * Manages DOM state, display updates, keypad interactions, and visual feedback.
 */
(function (root) {
  'use strict';

  var MAX_EXPR_LENGTH = 200;
  var BINARY_OPS = { '+': true, '-': true, '*': true, '/': true, '^': true };

  function formatExpressionForDisplay(expr) {
    if (!expr) return '0';
    return expr
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/\bpi\b/g, 'π');
  }

  function createUI(options) {
    var Engine = options.engine;
    var onEvaluateSuccess = options.onEvaluateSuccess || function () {};
    var onMemoryAction = options.onMemoryAction || function () {};
    var onToggleMode = options.onToggleMode || function () {};
    var onToggleAngle = options.onToggleAngle || function () {};
    var onToggleHistory = options.onToggleHistory || function () {};
    var onToggleTheme = options.onToggleTheme || function () {};
    var onClearHistoryRequest = options.onClearHistoryRequest || function () {};
    var onClearHistoryConfirm = options.onClearHistoryConfirm || function () {};
    var onClearHistoryCancel = options.onClearHistoryCancel || function () {};
    var onHistorySelect = options.onHistorySelect || function () {};

    // DOM Elements
    var elCalc = document.getElementById('calculator');
    var elExprWrap = document.getElementById('expression-wrap');
    var elExpr = document.getElementById('display-expression');
    var elResult = document.getElementById('display-result');
    var elPreview = document.getElementById('live-preview');
    var elError = document.getElementById('display-error');
    var elSciKeypad = document.getElementById('sci-keypad');
    var elBtnMode = document.getElementById('btn-mode-toggle');
    var elModeLabel = document.getElementById('mode-label');
    var elBtnAngle = document.getElementById('btn-angle-toggle');
    var elAngleLabel = document.getElementById('angle-label');
    var elAngleChip = document.getElementById('angle-chip');
    var elMemBadge = document.getElementById('memory-badge');
    var elBtnHistory = document.getElementById('btn-history-toggle');
    var elBtnTheme = document.getElementById('btn-theme-toggle');
    var elBtnCopy = document.getElementById('btn-copy');
    var elToast = document.getElementById('copy-toast');
    var elHistoryPanel = document.getElementById('history-panel');
    var elHistoryBackdrop = document.getElementById('history-backdrop');
    var elHistoryList = document.getElementById('history-list');
    var elHistoryEmpty = document.getElementById('history-empty');
    var elHistoryConfirm = document.getElementById('history-confirm');
    var elBtnClearHistory = document.getElementById('btn-clear-history');
    var elBtnCloseHistory = document.getElementById('btn-close-history');
    var elBtnConfirmClear = document.getElementById('btn-confirm-clear');
    var elBtnCancelClear = document.getElementById('btn-cancel-clear');

    // State
    var state = {
      expression: '',
      resultFormatted: '0',
      resultRaw: '0',
      ans: 0,
      angleMode: 'deg',
      justEvaluated: false,
      error: ''
    };

    var toastTimer = null;

    function clearError() {
      state.error = '';
      elError.textContent = '';
      elError.hidden = true;
    }

    function showError(msg) {
      state.error = msg;
      elError.textContent = msg;
      elError.hidden = false;
      elPreview.textContent = '';
    }

    function adjustResultFontSize(text) {
      elResult.classList.remove('is-medium', 'is-small');
      if (text.length >= 17) {
        elResult.classList.add('is-small');
      } else if (text.length >= 12) {
        elResult.classList.add('is-medium');
      }
    }

    function triggerResultTick() {
      elResult.classList.remove('is-tick');
      // Force reflow to restart animation
      void elResult.offsetWidth;
      elResult.classList.add('is-tick');
    }

    function updateLivePreview() {
      if (!state.expression || state.justEvaluated || state.error) {
        elPreview.textContent = '';
        return;
      }

      // Only show preview if expression contains an operator, function, constant, or parens
      if (/^[+-]?\d+(\.\d+)?$/.test(state.expression)) {
        elPreview.textContent = '';
        return;
      }

      try {
        var res = Engine.evaluateAndFormat(state.expression, {
          angleMode: state.angleMode,
          ans: state.ans,
          autoClose: false
        });
        elPreview.textContent = '= ' + res.formatted;
      } catch (_err) {
        elPreview.textContent = '';
      }
    }

    function renderDisplay() {
      elExpr.textContent = formatExpressionForDisplay(state.expression);
      elExprWrap.scrollLeft = elExprWrap.scrollWidth;
      elResult.textContent = state.resultFormatted;
      adjustResultFontSize(state.resultFormatted);
      updateLivePreview();
    }

    function canAppend(addition) {
      return state.expression.length + addition.length <= MAX_EXPR_LENGTH;
    }

    function getLastChar() {
      return state.expression.length > 0 ? state.expression[state.expression.length - 1] : '';
    }

    function getTrailingNumberToken() {
      var match = state.expression.match(/(\d+\.?\d*|\.\d+)$/);
      return match ? match[0] : '';
    }

    function handleDigit(digit) {
      clearError();
      if (state.justEvaluated) {
        state.expression = '';
        state.justEvaluated = false;
      }

      var trailing = getTrailingNumberToken();
      if (trailing === '0') {
        // Replace leading zero with new digit
        state.expression = state.expression.slice(0, -1) + digit;
      } else if (canAppend(digit)) {
        state.expression += digit;
      }
      renderDisplay();
    }

    function handleDecimal() {
      clearError();
      if (state.justEvaluated) {
        state.expression = '';
        state.justEvaluated = false;
      }

      var trailing = getTrailingNumberToken();
      if (trailing.indexOf('.') !== -1) {
        return; // Prevent multiple decimal points in one number
      }

      var toAdd = trailing === '' ? '0.' : '.';
      if (canAppend(toAdd)) {
        state.expression += toAdd;
      }
      renderDisplay();
    }

    function handleOperator(op) {
      clearError();
      if (state.justEvaluated) {
        state.expression = state.resultRaw;
        state.justEvaluated = false;
      }

      if (!state.expression) {
        if (op === '-') {
          state.expression = '-';
          renderDisplay();
        }
        return;
      }

      var last = getLastChar();
      if (BINARY_OPS[last]) {
        // Replace consecutive operator
        state.expression = state.expression.slice(0, -1) + op;
      } else if (last === '(' && op === '-') {
        if (canAppend(op)) state.expression += op;
      } else if (last !== '(') {
        if (canAppend(op)) state.expression += op;
      }
      renderDisplay();
    }

    function handlePostfix(op) {
      clearError();
      if (state.justEvaluated) {
        state.expression = state.resultRaw;
        state.justEvaluated = false;
      }
      if (!state.expression) return;
      var last = getLastChar();
      if (BINARY_OPS[last] || last === '(') return;
      if (canAppend(op)) {
        state.expression += op;
      }
      renderDisplay();
    }

    function handleParen(paren) {
      clearError();
      if (state.justEvaluated) {
        state.expression = '';
        state.justEvaluated = false;
      }
      if (paren === ')') {
        var openCount = (state.expression.match(/\(/g) || []).length;
        var closeCount = (state.expression.match(/\)/g) || []).length;
        var last = getLastChar();
        if (closeCount >= openCount || !state.expression || BINARY_OPS[last] || last === '(') {
          return;
        }
      }
      if (canAppend(paren)) {
        state.expression += paren;
      }
      renderDisplay();
    }

    function handleFunction(fnStr) {
      clearError();
      if (state.justEvaluated) {
        state.expression = '';
        state.justEvaluated = false;
      }
      if (canAppend(fnStr)) {
        state.expression += fnStr;
      }
      renderDisplay();
    }

    function handleConstant(constName) {
      clearError();
      if (state.justEvaluated) {
        state.expression = '';
        state.justEvaluated = false;
      }
      if (canAppend(constName)) {
        state.expression += constName;
      }
      renderDisplay();
    }

    function handleSquare() {
      clearError();
      if (state.justEvaluated) {
        state.expression = state.resultRaw;
        state.justEvaluated = false;
      }
      if (!state.expression) return;
      var last = getLastChar();
      if (BINARY_OPS[last] || last === '(') return;
      if (canAppend('^2')) {
        state.expression += '^2';
      }
      renderDisplay();
    }

    function handleReciprocal() {
      clearError();
      if (state.justEvaluated) {
        state.expression = '1/(' + state.resultRaw + ')';
        state.justEvaluated = false;
        handleEvaluate();
        return;
      }
      if (canAppend('1/(')) {
        state.expression += '1/(';
      }
      renderDisplay();
    }

    function handleNegate() {
      clearError();
      if (state.justEvaluated) {
        var num = Number(state.resultRaw);
        if (Number.isFinite(num)) {
          var negated = Engine.formatResult(-num);
          state.resultRaw = negated.raw;
          state.resultFormatted = negated.formatted;
          state.ans = negated.value;
          state.expression = negated.raw;
          renderDisplay();
        }
        return;
      }

      if (!state.expression) {
        state.expression = '-';
        renderDisplay();
        return;
      }

      // Toggle sign on trailing number if possible
      var match = state.expression.match(/(\(-(\d+\.?\d*)\)|(\d+\.?\d*))$/);
      if (match) {
        var idx = state.expression.length - match[0].length;
        if (match[2]) {
          state.expression = state.expression.slice(0, idx) + match[2];
        } else {
          var wrapped = '(-' + match[3] + ')';
          if (state.expression.slice(0, idx).length + wrapped.length <= MAX_EXPR_LENGTH) {
            state.expression = state.expression.slice(0, idx) + wrapped;
          }
        }
      } else if (state.expression === '-') {
        state.expression = '';
      } else if (canAppend('(-')) {
        state.expression += '(-';
      }
      renderDisplay();
    }

    function handleDelete() {
      clearError();
      if (state.justEvaluated) {
        state.justEvaluated = false;
      }
      if (!state.expression) return;

      // Delete whole function/constant tokens cleanly when at the end
      var tokenMatch = state.expression.match(/(asin\(|acos\(|atan\(|sqrt\(|sin\(|cos\(|tan\(|abs\(|log\(|ln\(|10\^\(|Ans|pi)$/);
      if (tokenMatch) {
        state.expression = state.expression.slice(0, -tokenMatch[0].length);
      } else {
        state.expression = state.expression.slice(0, -1);
      }
      renderDisplay();
    }

    function handleClear() {
      clearError();
      state.expression = '';
      state.resultFormatted = '0';
      state.resultRaw = '0';
      state.justEvaluated = false;
      renderDisplay();
    }

    function handleEvaluate() {
      if (!state.expression) return;
      clearError();
      try {
        var res = Engine.evaluateAndFormat(state.expression, {
          angleMode: state.angleMode,
          ans: state.ans,
          autoClose: true
        });
        var evaluatedExpr = state.expression;
        state.resultFormatted = res.formatted;
        state.resultRaw = res.raw;
        state.ans = res.value;
        state.justEvaluated = true;
        renderDisplay();
        triggerResultTick();
        onEvaluateSuccess({
          expression: formatExpressionForDisplay(evaluatedExpr),
          rawExpression: evaluatedExpr,
          result: res.formatted,
          rawResult: res.raw
        });
      } catch (err) {
        showError(err && err.message ? err.message : 'Invalid expression');
      }
    }

    function handleAction(action, value) {
      switch (action) {
        case 'digit': handleDigit(value); break;
        case 'decimal': handleDecimal(); break;
        case 'op': handleOperator(value); break;
        case 'postfix': handlePostfix(value); break;
        case 'paren': handleParen(value); break;
        case 'func': handleFunction(value); break;
        case 'const': handleConstant(value); break;
        case 'square': handleSquare(); break;
        case 'reciprocal': handleReciprocal(); break;
        case 'negate': handleNegate(); break;
        case 'delete': handleDelete(); break;
        case 'clear': handleClear(); break;
        case 'equals': handleEvaluate(); break;
        case 'mem-clear':
        case 'mem-recall':
        case 'mem-add':
        case 'mem-sub':
          onMemoryAction(action);
          break;
      }
    }

    // Bind keypad clicks via event delegation
    elCalc.addEventListener('click', function (e) {
      var btn = e.target.closest('button.key');
      if (!btn) return;
      handleAction(btn.dataset.action, btn.dataset.value);
    });

    elBtnMode.addEventListener('click', onToggleMode);
    elBtnAngle.addEventListener('click', onToggleAngle);
    elBtnHistory.addEventListener('click', onToggleHistory);
    elBtnCloseHistory.addEventListener('click', onToggleHistory);
    elHistoryBackdrop.addEventListener('click', onToggleHistory);
    elBtnTheme.addEventListener('click', onToggleTheme);
    elBtnClearHistory.addEventListener('click', onClearHistoryRequest);
    elBtnConfirmClear.addEventListener('click', onClearHistoryConfirm);
    elBtnCancelClear.addEventListener('click', onClearHistoryCancel);

    elBtnCopy.addEventListener('click', function () {
      copyResult();
    });

    function copyResult() {
      var text = state.resultRaw;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(showToast).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }

      function fallbackCopy() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          showToast();
        } catch (_e) {
          // Ignore clipboard error
        }
        document.body.removeChild(ta);
      }
    }

    function showToast() {
      elToast.hidden = false;
      elToast.classList.add('is-visible');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        elToast.classList.remove('is-visible');
        elToast.hidden = true;
      }, 1600);
    }

    function flashKey(keyName) {
      var selector = 'button.key[data-key="' + CSS.escape(keyName) + '"]';
      var btn = elCalc.querySelector(selector);
      if (!btn) return;
      btn.classList.add('is-pressed');
      setTimeout(function () {
        btn.classList.remove('is-pressed');
      }, 110);
    }

    return {
      getState: function () { return state; },
      setAngleMode: function (mode) {
        state.angleMode = mode === 'rad' ? 'rad' : 'deg';
        var label = state.angleMode.toUpperCase();
        elAngleLabel.textContent = label;
        elAngleChip.textContent = label;
        updateLivePreview();
      },
      setScientificMode: function (isSci) {
        elCalc.classList.toggle('is-scientific', isSci);
        elSciKeypad.hidden = !isSci;
        elBtnMode.setAttribute('aria-pressed', String(isSci));
        elModeLabel.textContent = isSci ? 'Basic' : 'Sci';
      },
      setMemoryIndicator: function (hasMem) {
        elMemBadge.hidden = !hasMem;
      },
      insertValue: function (val) {
        clearError();
        if (state.justEvaluated) {
          state.expression = '';
          state.justEvaluated = false;
        }
        if (canAppend(val)) {
          state.expression += val;
        }
        renderDisplay();
      },
      loadFromHistory: function (item) {
        clearError();
        state.expression = item.rawResult || item.rawExpression || '';
        state.resultRaw = item.rawResult || '0';
        state.resultFormatted = item.result || '0';
        state.justEvaluated = false;
        renderDisplay();
      },
      renderHistory: function (items) {
        elHistoryList.innerHTML = '';
        elHistoryEmpty.hidden = items.length > 0;
        elBtnClearHistory.disabled = items.length === 0;
        items.forEach(function (item) {
          var li = document.createElement('li');
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'history-item';
          btn.setAttribute('aria-label', item.expression + ' equals ' + item.result + '. Click to reuse.');

          var exprSpan = document.createElement('span');
          exprSpan.className = 'history-expr';
          exprSpan.textContent = item.expression;

          var resSpan = document.createElement('span');
          resSpan.className = 'history-res';
          resSpan.textContent = '= ' + item.result;

          btn.appendChild(exprSpan);
          btn.appendChild(resSpan);
          btn.addEventListener('click', function () {
            onHistorySelect(item);
          });
          li.appendChild(btn);
          elHistoryList.appendChild(li);
        });
      },
      setHistoryOpen: function (isOpen) {
        elHistoryPanel.hidden = !isOpen;
        elHistoryBackdrop.hidden = !isOpen;
        elBtnHistory.setAttribute('aria-expanded', String(isOpen));
        if (!isOpen) {
          elHistoryConfirm.hidden = true;
        }
      },
      setHistoryConfirmVisible: function (visible) {
        elHistoryConfirm.hidden = !visible;
      },
      setTheme: function (theme) {
        document.documentElement.setAttribute('data-theme', theme);
      },
      handleAction: handleAction,
      copyResult: copyResult,
      flashKey: flashKey,
      renderDisplay: renderDisplay
    };
  }

  root.CalcUI = {
    createUI: createUI
  };
}(window));
