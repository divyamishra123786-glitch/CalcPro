/**
 * CalcPro Math Engine
 * Pure, safe expression tokenizer, recursive-descent parser, evaluator, and formatter.
 * Works in both browser (window.CalcEngine) and Node.js (module.exports).
 * NEVER uses eval(), new Function(), or dynamic code execution.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CalcEngine = factory();
  }
}(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var TokenType = {
    NUMBER: 'NUMBER',
    CONSTANT: 'CONSTANT',
    FUNCTION: 'FUNCTION',
    OPERATOR: 'OPERATOR',
    POSTFIX: 'POSTFIX',
    LPAREN: 'LPAREN',
    RPAREN: 'RPAREN'
  };

  var FUNCTIONS = {
    sin: true,
    cos: true,
    tan: true,
    asin: true,
    acos: true,
    atan: true,
    ln: true,
    log: true,
    sqrt: true,
    abs: true
  };

  var CONSTANTS = {
    pi: true,
    e: true,
    ans: true
  };

  /**
   * Custom error class for user-facing math/syntax errors.
   */
  function CalcError(message, code) {
    this.name = 'CalcError';
    this.message = message;
    this.code = code || 'SYNTAX_ERROR';
  }
  CalcError.prototype = Object.create(Error.prototype);
  CalcError.prototype.constructor = CalcError;

  /**
   * Tokenizes a mathematical expression string into an array of tokens.
   * @param {string} input
   * @returns {Array<{type: string, value: string}>}
   */
  function tokenize(input) {
    if (typeof input !== 'string') {
      throw new CalcError('Invalid expression', 'INVALID_INPUT');
    }

    var expr = input.trim();
    if (!expr) {
      throw new CalcError('Empty expression', 'EMPTY_INPUT');
    }

    var tokens = [];
    var i = 0;
    var len = expr.length;

    while (i < len) {
      var ch = expr[i];

      // Skip whitespace
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Normalize unicode math symbols
      if (ch === '×') ch = '*';
      else if (ch === '÷') ch = '/';
      else if (ch === '−') ch = '-';
      else if (ch === 'π') {
        tokens.push({ type: TokenType.CONSTANT, value: 'pi' });
        i++;
        continue;
      } else if (ch === '√') {
        tokens.push({ type: TokenType.FUNCTION, value: 'sqrt' });
        i++;
        continue;
      }

      // Numbers (including decimals and scientific notation like 1.5e+10)
      if ((ch >= '0' && ch <= '9') || ch === '.') {
        var numStart = i;
        var hasDot = false;
        var hasDigit = false;

        while (i < len) {
          var c = expr[i];
          if (c >= '0' && c <= '9') {
            hasDigit = true;
            i++;
          } else if (c === '.') {
            if (hasDot) {
              throw new CalcError('Invalid number format', 'SYNTAX_ERROR');
            }
            hasDot = true;
            i++;
          } else {
            break;
          }
        }

        if (!hasDigit) {
          throw new CalcError('Invalid number format', 'SYNTAX_ERROR');
        }

        // Optional scientific notation exponent (e.g. 1e+5, 2.3E-4)
        if (i < len && (expr[i] === 'e' || expr[i] === 'E')) {
          var expLookahead = i + 1;
          if (expLookahead < len && (expr[expLookahead] === '+' || expr[expLookahead] === '-')) {
            expLookahead++;
          }
          if (expLookahead < len && expr[expLookahead] >= '0' && expr[expLookahead] <= '9') {
            i = expLookahead;
            while (i < len && expr[i] >= '0' && expr[i] <= '9') {
              i++;
            }
          }
        }

        tokens.push({ type: TokenType.NUMBER, value: expr.slice(numStart, i) });
        continue;
      }

      // Identifiers: functions and constants
      if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
        var idStart = i;
        while (i < len && ((expr[i] >= 'a' && expr[i] <= 'z') || (expr[i] >= 'A' && expr[i] <= 'Z'))) {
          i++;
        }
        var word = expr.slice(idStart, i).toLowerCase();

        if (Object.prototype.hasOwnProperty.call(FUNCTIONS, word)) {
          tokens.push({ type: TokenType.FUNCTION, value: word });
        } else if (Object.prototype.hasOwnProperty.call(CONSTANTS, word)) {
          tokens.push({ type: TokenType.CONSTANT, value: word });
        } else {
          throw new CalcError('Unknown symbol: ' + expr.slice(idStart, i), 'UNKNOWN_SYMBOL');
        }
        continue;
      }

      // Binary / unary operators
      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
        tokens.push({ type: TokenType.OPERATOR, value: ch });
        i++;
        continue;
      }

      // Postfix operators
      if (ch === '%' || ch === '!') {
        tokens.push({ type: TokenType.POSTFIX, value: ch });
        i++;
        continue;
      }

      // Parentheses
      if (ch === '(') {
        tokens.push({ type: TokenType.LPAREN, value: '(' });
        i++;
        continue;
      }

      if (ch === ')') {
        tokens.push({ type: TokenType.RPAREN, value: ')' });
        i++;
        continue;
      }

      throw new CalcError('Unexpected character: ' + ch, 'SYNTAX_ERROR');
    }

    return tokens;
  }

  /**
   * Inserts implicit multiplication tokens where mathematically implied.
   * Examples: 2(3+4), 2pi, 3sin(30), (2)(3), 2Ans
   * @param {Array} tokens
   * @returns {Array}
   */
  function insertImplicitMultiplication(tokens) {
    var result = [];
    for (var i = 0; i < tokens.length; i++) {
      var curr = tokens[i];
      if (i > 0) {
        var prev = tokens[i - 1];
        var prevEndsOperand =
          prev.type === TokenType.NUMBER ||
          prev.type === TokenType.CONSTANT ||
          prev.type === TokenType.RPAREN ||
          prev.type === TokenType.POSTFIX;

        var currStartsOperand =
          curr.type === TokenType.NUMBER ||
          curr.type === TokenType.CONSTANT ||
          curr.type === TokenType.FUNCTION ||
          curr.type === TokenType.LPAREN;

        if (prevEndsOperand && currStartsOperand) {
          result.push({ type: TokenType.OPERATOR, value: '*' });
        }
      }
      result.push(curr);
    }
    return result;
  }

  /**
   * Optionally closes unmatched opening parentheses at the end of the token stream.
   * @param {Array} tokens
   * @returns {Array}
   */
  function autoCloseParentheses(tokens) {
    var balance = 0;
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i].type === TokenType.LPAREN) balance++;
      else if (tokens[i].type === TokenType.RPAREN) balance--;
      if (balance < 0) {
        throw new CalcError('Check your brackets', 'BRACKET_ERROR');
      }
    }

    if (balance === 0) return tokens;

    var last = tokens[tokens.length - 1];
    if (!last || last.type === TokenType.OPERATOR || last.type === TokenType.LPAREN || last.type === TokenType.FUNCTION) {
      throw new CalcError('Check your brackets', 'BRACKET_ERROR');
    }

    var closed = tokens.slice();
    for (var k = 0; k < balance; k++) {
      closed.push({ type: TokenType.RPAREN, value: ')' });
    }
    return closed;
  }

  /**
   * Recursive-descent parser converting tokens into an Abstract Syntax Tree (AST).
   * Precedence (lowest to highest):
   *   1. Addition / Subtraction (+, -)
   *   2. Multiplication / Division (*, /)
   *   3. Unary (+, -)
   *   4. Exponentiation (^, right-associative)
   *   5. Postfix (%, !)
   *   6. Primary (numbers, constants, functions, parenthesized expressions)
   */
  function parse(tokens, options) {
    var opts = options || {};
    var processed = insertImplicitMultiplication(tokens);
    if (opts.autoClose) {
      processed = autoCloseParentheses(processed);
    }

    var pos = 0;

    function peek() {
      return pos < processed.length ? processed[pos] : null;
    }

    function consume() {
      return processed[pos++];
    }

    function parseExpression() {
      return parseAdditive();
    }

    function parseAdditive() {
      var left = parseMultiplicative();
      while (peek() && peek().type === TokenType.OPERATOR && (peek().value === '+' || peek().value === '-')) {
        var op = consume().value;
        var right = parseMultiplicative();
        left = { type: 'BinaryOp', op: op, left: left, right: right };
      }
      return left;
    }

    function parseMultiplicative() {
      var left = parseUnary();
      while (peek() && peek().type === TokenType.OPERATOR && (peek().value === '*' || peek().value === '/')) {
        var op = consume().value;
        var right = parseUnary();
        left = { type: 'BinaryOp', op: op, left: left, right: right };
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === TokenType.OPERATOR && (peek().value === '+' || peek().value === '-')) {
        var op = consume().value;
        var operand = parseUnary();
        return { type: 'UnaryOp', op: op, operand: operand };
      }
      return parsePower();
    }

    function parsePower() {
      var base = parsePostfix();
      if (peek() && peek().type === TokenType.OPERATOR && peek().value === '^') {
        consume();
        // Right-associative: exponent can be unary (e.g. 2^-3) or another power (2^3^2)
        var exponent = parseUnary();
        return { type: 'BinaryOp', op: '^', left: base, right: exponent };
      }
      return base;
    }

    function parsePostfix() {
      var node = parsePrimary();
      while (peek() && peek().type === TokenType.POSTFIX) {
        var op = consume().value;
        node = { type: 'PostfixOp', op: op, operand: node };
      }
      return node;
    }

    function parsePrimary() {
      var tok = peek();
      if (!tok) {
        throw new CalcError('Incomplete expression', 'SYNTAX_ERROR');
      }

      if (tok.type === TokenType.NUMBER) {
        consume();
        return { type: 'NumberLiteral', value: Number(tok.value) };
      }

      if (tok.type === TokenType.CONSTANT) {
        consume();
        return { type: 'Constant', name: tok.value };
      }

      if (tok.type === TokenType.FUNCTION) {
        consume();
        var next = peek();
        if (next && next.type === TokenType.LPAREN) {
          consume();
          if (peek() && peek().type === TokenType.RPAREN) {
            throw new CalcError('Check your brackets', 'BRACKET_ERROR');
          }
          var arg = parseExpression();
          if (!peek() || peek().type !== TokenType.RPAREN) {
            throw new CalcError('Check your brackets', 'BRACKET_ERROR');
          }
          consume();
          return { type: 'FunctionCall', name: tok.value, arg: arg };
        }
        // Allow e.g. sin 30 or sqrt 9
        var inlineArg = parseUnary();
        return { type: 'FunctionCall', name: tok.value, arg: inlineArg };
      }

      if (tok.type === TokenType.LPAREN) {
        consume();
        if (peek() && peek().type === TokenType.RPAREN) {
          throw new CalcError('Check your brackets', 'BRACKET_ERROR');
        }
        var inner = parseExpression();
        if (!peek() || peek().type !== TokenType.RPAREN) {
          throw new CalcError('Check your brackets', 'BRACKET_ERROR');
        }
        consume();
        return inner;
      }

      if (tok.type === TokenType.RPAREN) {
        throw new CalcError('Check your brackets', 'BRACKET_ERROR');
      }

      throw new CalcError('Invalid expression', 'SYNTAX_ERROR');
    }

    var ast = parseExpression();
    if (pos < processed.length) {
      var leftover = processed[pos];
      if (leftover.type === TokenType.RPAREN) {
        throw new CalcError('Check your brackets', 'BRACKET_ERROR');
      }
      throw new CalcError('Invalid expression', 'SYNTAX_ERROR');
    }
    return ast;
  }

  /**
   * Computes n! for non-negative integers up to 170.
   * @param {number} n
   * @returns {number}
   */
  function factorial(n) {
    if (n < 0 || !Number.isInteger(n)) {
      throw new CalcError('Factorial requires a non-negative integer', 'DOMAIN_ERROR');
    }
    if (n > 170) {
      throw new CalcError('Factorial input too large (max 170)', 'DOMAIN_ERROR');
    }
    var result = 1;
    for (var i = 2; i <= n; i++) {
      result *= i;
    }
    return result;
  }

  /**
   * Evaluates a named scientific function.
   * @param {string} name
   * @param {number} arg
   * @param {Object} ctx
   * @returns {number}
   */
  function evaluateFunction(name, arg, ctx) {
    var isDeg = ctx.angleMode === 'deg';
    var rad = isDeg ? (arg * Math.PI) / 180 : arg;
    var res;

    switch (name) {
      case 'sin':
        res = Math.sin(rad);
        if (Math.abs(arg) > 1e-6 && Math.abs(res) < 1e-12) res = 0;
        return res;

      case 'cos':
        res = Math.cos(rad);
        if (Math.abs(arg) > 1e-6 && Math.abs(res) < 1e-12) res = 0;
        return res;

      case 'tan':
        if (isDeg) {
          var mod = ((arg % 180) + 180) % 180;
          if (Math.abs(mod - 90) < 1e-10) {
            throw new CalcError('Undefined for this angle', 'DOMAIN_ERROR');
          }
        } else {
          if (Math.abs(Math.cos(rad)) < 1e-12) {
            throw new CalcError('Undefined for this angle', 'DOMAIN_ERROR');
          }
        }
        res = Math.tan(rad);
        if (Math.abs(arg) > 1e-6 && Math.abs(res) < 1e-12) res = 0;
        return res;

      case 'asin':
        if (arg < -1 || arg > 1) {
          throw new CalcError('Input must be between -1 and 1', 'DOMAIN_ERROR');
        }
        res = Math.asin(arg);
        return isDeg ? (res * 180) / Math.PI : res;

      case 'acos':
        if (arg < -1 || arg > 1) {
          throw new CalcError('Input must be between -1 and 1', 'DOMAIN_ERROR');
        }
        res = Math.acos(arg);
        return isDeg ? (res * 180) / Math.PI : res;

      case 'atan':
        res = Math.atan(arg);
        return isDeg ? (res * 180) / Math.PI : res;

      case 'ln':
        if (arg <= 0) {
          throw new CalcError('Logarithm requires a positive number', 'DOMAIN_ERROR');
        }
        return Math.log(arg);

      case 'log':
        if (arg <= 0) {
          throw new CalcError('Logarithm requires a positive number', 'DOMAIN_ERROR');
        }
        return Math.log10(arg);

      case 'sqrt':
        if (arg < 0) {
          throw new CalcError('Cannot take square root of a negative number', 'DOMAIN_ERROR');
        }
        return Math.sqrt(arg);

      case 'abs':
        return Math.abs(arg);

      default:
        throw new CalcError('Unknown function: ' + name, 'UNKNOWN_SYMBOL');
    }
  }

  /**
   * Evaluates an AST node with the given context.
   * @param {Object} node
   * @param {Object} ctx - { angleMode: 'deg'|'rad', ans: number }
   * @returns {number}
   */
  function evaluateAst(node, ctx) {
    switch (node.type) {
      case 'NumberLiteral':
        if (!Number.isFinite(node.value)) {
          throw new CalcError('Number out of range', 'OVERFLOW');
        }
        return node.value;

      case 'Constant':
        if (node.name === 'pi') return Math.PI;
        if (node.name === 'e') return Math.E;
        if (node.name === 'ans') return ctx.ans;
        throw new CalcError('Unknown constant: ' + node.name, 'UNKNOWN_SYMBOL');

      case 'FunctionCall': {
        var fnArg = evaluateAst(node.arg, ctx);
        var fnRes = evaluateFunction(node.name, fnArg, ctx);
        if (!Number.isFinite(fnRes)) {
          throw new CalcError('Number out of range', 'OVERFLOW');
        }
        return fnRes;
      }

      case 'UnaryOp': {
        var val = evaluateAst(node.operand, ctx);
        return node.op === '-' ? -val : val;
      }

      case 'PostfixOp': {
        var operand = evaluateAst(node.operand, ctx);
        if (node.op === '%') {
          return operand / 100;
        }
        if (node.op === '!') {
          return factorial(operand);
        }
        throw new CalcError('Unsupported operator: ' + node.op, 'SYNTAX_ERROR');
      }

      case 'BinaryOp': {
        var left = evaluateAst(node.left, ctx);
        var right;

        // Phone-calculator percentage rule: A + B% = A + (A * B / 100), A - B% = A - (A * B / 100)
        if ((node.op === '+' || node.op === '-') && node.right.type === 'PostfixOp' && node.right.op === '%') {
          var pct = evaluateAst(node.right.operand, ctx);
          right = left * (pct / 100);
        } else {
          right = evaluateAst(node.right, ctx);
        }

        var res;
        if (node.op === '+') {
          res = left + right;
        } else if (node.op === '-') {
          res = left - right;
        } else if (node.op === '*') {
          res = left * right;
        } else if (node.op === '/') {
          if (right === 0) {
            throw new CalcError('Cannot divide by zero', 'DIV_ZERO');
          }
          res = left / right;
        } else if (node.op === '^') {
          res = Math.pow(left, right);
          if (Number.isNaN(res)) {
            throw new CalcError('Result is undefined', 'DOMAIN_ERROR');
          }
        } else {
          throw new CalcError('Unsupported operator: ' + node.op, 'SYNTAX_ERROR');
        }

        if (!Number.isFinite(res)) {
          throw new CalcError('Number out of range', 'OVERFLOW');
        }
        return res;
      }

      default:
        throw new CalcError('Unsupported expression', 'SYNTAX_ERROR');
    }
  }

  /**
   * Evaluates a mathematical expression string and returns the numeric result.
   * @param {string} expr
   * @param {Object} [options]
   * @returns {number}
   */
  function evaluate(expr, options) {
    var opts = options || {};
    var ctx = {
      angleMode: opts.angleMode === 'rad' ? 'rad' : 'deg',
      ans: typeof opts.ans === 'number' && Number.isFinite(opts.ans) ? opts.ans : 0
    };
    var tokens = tokenize(expr);
    var ast = parse(tokens, { autoClose: opts.autoClose !== false });
    return evaluateAst(ast, ctx);
  }

  /**
   * Rounds a number to 12 significant digits to eliminate IEEE-754 noise
   * (e.g., 0.1 + 0.2 -> 0.3) and normalizes -0 to 0.
   * @param {number} num
   * @returns {number}
   */
  function cleanFloat(num) {
    if (!Number.isFinite(num)) return num;
    if (num === 0) return 0;
    var rounded = Number(num.toPrecision(12));
    return rounded === 0 ? 0 : rounded;
  }

  /**
   * Formats a cleaned number for display with standard thousands separators
   * or scientific notation for very large / very small values.
   * Also returns the raw ungrouped string for copying.
   * @param {number} num
   * @returns {{ value: number, raw: string, formatted: string }}
   */
  function formatResult(num) {
    if (!Number.isFinite(num)) {
      throw new CalcError('Number out of range', 'OVERFLOW');
    }

    var cleaned = cleanFloat(num);
    var absVal = Math.abs(cleaned);
    var raw = String(cleaned);
    var formatted;

    if (cleaned !== 0 && (absVal >= 1e15 || absVal < 1e-6)) {
      var expStr = cleaned.toExponential(8);
      // Strip unnecessary trailing zeros in mantissa: 1.23450000e+21 -> 1.2345e+21
      expStr = expStr.replace(/(\.\d*?[1-9])0+e/, '$1e').replace(/\.0+e/, 'e');
      formatted = expStr;
      raw = expStr;
    } else {
      var parts = raw.split('.');
      var intPart = parts[0];
      var decPart = parts[1];
      var sign = '';
      if (intPart[0] === '-') {
        sign = '-';
        intPart = intPart.slice(1);
      }
      var grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      formatted = sign + grouped + (decPart !== undefined ? '.' + decPart : '');
    }

    return {
      value: cleaned,
      raw: raw,
      formatted: formatted
    };
  }

  /**
   * Evaluates an expression and returns the cleaned & formatted result object.
   * @param {string} expr
   * @param {Object} [options]
   * @returns {{ value: number, raw: string, formatted: string }}
   */
  function evaluateAndFormat(expr, options) {
    var val = evaluate(expr, options);
    return formatResult(val);
  }

  return {
    TokenType: TokenType,
    CalcError: CalcError,
    tokenize: tokenize,
    insertImplicitMultiplication: insertImplicitMultiplication,
    parse: parse,
    evaluateAst: evaluateAst,
    evaluate: evaluate,
    cleanFloat: cleanFloat,
    formatResult: formatResult,
    evaluateAndFormat: evaluateAndFormat
  };
}));
