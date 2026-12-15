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

      case 'UnaryOp': {
        var val = evaluateAst(node.operand, ctx);
        return node.op === '-' ? -val : val;
      }

      case 'PostfixOp': {
        var operand = evaluateAst(node.operand, ctx);
        if (node.op === '%') {
          return operand / 100;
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

  return {
    TokenType: TokenType,
    CalcError: CalcError,
    tokenize: tokenize,
    insertImplicitMultiplication: insertImplicitMultiplication,
    parse: parse,
    evaluateAst: evaluateAst,
    evaluate: evaluate
  };
}));
