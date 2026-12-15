'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');

function evalNum(expr, opts) {
  return Engine.cleanFloat(Engine.evaluate(expr, opts));
}

function assertCalcError(expr, expectedCodeOrMsg, opts) {
  assert.throws(
    () => Engine.evaluate(expr, opts),
    (err) => {
      assert.ok(err instanceof Engine.CalcError, `Expected CalcError, got ${err}`);
      if (expectedCodeOrMsg instanceof RegExp) {
        assert.match(err.message, expectedCodeOrMsg);
      } else if (typeof expectedCodeOrMsg === 'string') {
        assert.equal(err.code, expectedCodeOrMsg);
      }
      return true;
    }
  );
}

test('Basic arithmetic and operator precedence', () => {
  assert.equal(evalNum('2 + 3 * 4'), 14);
  assert.equal(evalNum('(2 + 3) * 4'), 20);
  assert.equal(evalNum('10 - 3 - 2'), 5);
  assert.equal(evalNum('20 / 4 * 2'), 10);
  assert.equal(evalNum('2 × 3 ÷ 2'), 3);
  assert.equal(evalNum('10 − 4 + 2'), 8);
});

test('Right-associative exponentiation and unary minus', () => {
  assert.equal(evalNum('2 ^ 3 ^ 2'), 512);
  assert.equal(evalNum('-2 ^ 2'), -4);
  assert.equal(evalNum('(-2) ^ 2'), 4);
  assert.equal(evalNum('2 ^ -2'), 0.25);
  assert.equal(evalNum('--5'), 5);
  assert.equal(evalNum('-3 + 5'), 2);
});

test('Implicit multiplication', () => {
  assert.equal(evalNum('2(3 + 4)'), 14);
  assert.equal(evalNum('(2 + 1)(3 + 2)'), 15);
  assert.equal(evalNum('2pi', { angleMode: 'rad' }), Engine.cleanFloat(2 * Math.PI));
  assert.equal(evalNum('3sin(30)', { angleMode: 'deg' }), 1.5);
  assert.equal(evalNum('2Ans', { ans: 7 }), 14);
  assert.equal(evalNum('2(3)(4)'), 24);
});

test('Percent rules (standalone and phone-style +/-)', () => {
  assert.equal(evalNum('50%'), 0.5);
  assert.equal(evalNum('200 + 10%'), 220);
  assert.equal(evalNum('200 - 10%'), 180);
  assert.equal(evalNum('200 * 10%'), 20);
  assert.equal(evalNum('200 / 10%'), 2000);
});

test('Parentheses and auto-closing on evaluate', () => {
  assert.equal(evalNum('((2 + 3) * (4 - 1))'), 15);
  assert.equal(evalNum('2 * (3 + 4', { autoClose: true }), 14);
  assertCalcError('2 * (3 + 4', 'BRACKET_ERROR', { autoClose: false });
  assertCalcError('2 + 3)', 'BRACKET_ERROR');
  assertCalcError('()', 'BRACKET_ERROR');
  assertCalcError('sin()', 'BRACKET_ERROR');
});

test('Scientific functions in Degree and Radian modes', () => {
  // Degree mode (default)
  assert.equal(evalNum('sin(30)', { angleMode: 'deg' }), 0.5);
  assert.equal(evalNum('cos(60)', { angleMode: 'deg' }), 0.5);
  assert.equal(evalNum('tan(45)', { angleMode: 'deg' }), 1);
  assert.equal(evalNum('sin(180)', { angleMode: 'deg' }), 0);
  assert.equal(evalNum('cos(90)', { angleMode: 'deg' }), 0);
  assert.equal(evalNum('asin(0.5)', { angleMode: 'deg' }), 30);
  assert.equal(evalNum('acos(0.5)', { angleMode: 'deg' }), 60);
  assert.equal(evalNum('atan(1)', { angleMode: 'deg' }), 45);

  // Radian mode
  assert.equal(evalNum('cos(pi)', { angleMode: 'rad' }), -1);
  assert.equal(evalNum('sin(pi / 2)', { angleMode: 'rad' }), 1);
  assert.equal(evalNum('tan(0)', { angleMode: 'rad' }), 0);
  assert.equal(evalNum('asin(1)', { angleMode: 'rad' }), Engine.cleanFloat(Math.PI / 2));
  assert.equal(evalNum('acos(-1)', { angleMode: 'rad' }), Engine.cleanFloat(Math.PI));
  assert.equal(evalNum('atan(0)', { angleMode: 'rad' }), 0);

  // Non-trig functions & constants
  assert.equal(evalNum('ln(e)'), 1);
  assert.equal(evalNum('log(1000)'), 3);
  assert.equal(evalNum('sqrt(144)'), 12);
  assert.equal(evalNum('abs(-42.5)'), 42.5);
  assert.equal(evalNum('Ans + 5', { ans: 10 }), 15);
});

test('Factorial and factorial limits', () => {
  assert.equal(evalNum('0!'), 1);
  assert.equal(evalNum('1!'), 1);
  assert.equal(evalNum('5!'), 120);
  assert.equal(evalNum('3! + 4!'), 30);
  assertCalcError('(-1)!', 'DOMAIN_ERROR');
  assertCalcError('1.5!', 'DOMAIN_ERROR');
  assertCalcError('171!', 'DOMAIN_ERROR');
});

test('Division by zero and domain errors', () => {
  assertCalcError('1 / 0', /Cannot divide by zero/);
  assertCalcError('10 / (5 - 5)', 'DIV_ZERO');
  assertCalcError('sqrt(-1)', /square root of a negative/i);
  assertCalcError('log(0)', 'DOMAIN_ERROR');
  assertCalcError('ln(-5)', 'DOMAIN_ERROR');
  assertCalcError('asin(2)', 'DOMAIN_ERROR');
  assertCalcError('acos(-1.5)', 'DOMAIN_ERROR');
  assertCalcError('tan(90)', 'DOMAIN_ERROR', { angleMode: 'deg' });
});

test('Floating point cleanup and result formatting', () => {
  const sum = Engine.evaluateAndFormat('0.1 + 0.2');
  assert.equal(sum.value, 0.3);
  assert.equal(sum.formatted, '0.3');
  assert.equal(sum.raw, '0.3');

  const grouped = Engine.formatResult(1234567.89);
  assert.equal(grouped.formatted, '1,234,567.89');
  assert.equal(grouped.raw, '1234567.89');

  const negZero = Engine.cleanFloat(-0);
  assert.equal(Object.is(negZero, 0), true);

  const huge = Engine.formatResult(1.2345e21);
  assert.equal(huge.formatted, '1.2345e+21');

  const tiny = Engine.formatResult(1e-8);
  assert.equal(tiny.formatted, '1e-8');
});

test('Invalid inputs return CalcError without throwing unhandled errors', () => {
  assertCalcError('', 'EMPTY_INPUT');
  assertCalcError('   ', 'EMPTY_INPUT');
  assertCalcError('2 + * 3', 'SYNTAX_ERROR');
  assertCalcError('1.2.3', 'SYNTAX_ERROR');
  assertCalcError('2 +', 'SYNTAX_ERROR');
  assertCalcError('@@@', 'SYNTAX_ERROR');
});

test('Security: arbitrary code injection strings are rejected safely', () => {
  assertCalcError('alert(1)', 'UNKNOWN_SYMBOL');
  assertCalcError('constructor', 'UNKNOWN_SYMBOL');
  assertCalcError('__proto__', 'SYNTAX_ERROR');
  assertCalcError('1;process.exit()', 'SYNTAX_ERROR');
  assertCalcError('eval("2+2")', 'UNKNOWN_SYMBOL');
  assertCalcError('Function("return 1")()', 'UNKNOWN_SYMBOL');
});
