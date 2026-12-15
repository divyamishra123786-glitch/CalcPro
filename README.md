# CalcPro

A modern, neumorphic basic and scientific calculator powered by a custom, safe mathematical expression engine.

## Features

- **Basic & Scientific Modes**: Switch seamlessly between a clean 4-column basic keypad and a full scientific keypad (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `ln`, `log`, `√`, `x²`, `x^y`, `1/x`, `n!`, `|x|`, `π`, `e`, `Ans`, `10^x`).
- **Angle Modes**: Toggle between **DEG** (default) and **RAD** with persistent preference.
- **Live Preview & Smart Input**: Real-time muted result preview while typing, chained operations after `=`, automatic parenthesis closing on evaluate, and consecutive operator replacement.
- **Memory Functions**: `MC`, `MR`, `M+`, `M-` with an active `M` indicator badge.
- **Saved History**: Stores the last 50 calculations in `localStorage`; click any entry to reuse it, or clear all with an in-page confirmation bar.
- **Neumorphic Light & Dark Themes**: Soft-clay neumorphism with WCAG AA contrast, system `prefers-color-scheme` detection on first visit, and persistent theme toggle.
- **Full Keyboard Support & Copy**: Keyboard shortcuts for all operations, visual key press feedback, and one-click copy with a `"Copied!"` toast.
- **Accessible & Responsive**: Semantic `<button>` elements with `aria-label`s, `aria-live="polite"` result announcements, visible 2px focus rings, `prefers-reduced-motion` support, and responsive layout down to `320px`.

## Tech Stack

- **HTML5**
- **CSS3** (Custom Properties, Grid, Flexbox, Soft-Clay Neumorphism)
- **Vanilla JavaScript** (Classic `<script>` tags + UMD math engine — works via `file://` without any build step or dependencies)
- **Node.js `node:test` & `node:assert`** for zero-dependency unit testing

## How the Math Engine Works

`js/engine.js` is a standalone, zero-dependency module (`window.CalcEngine` in the browser, `module.exports` in Node.js) that **never** uses `eval()`, `new Function()`, or dynamic code execution:

1. **Tokenizer (`tokenize`)**: Scans the expression string character-by-character into typed tokens (`NUMBER`, `CONSTANT`, `FUNCTION`, `OPERATOR`, `POSTFIX`, `LPAREN`, `RPAREN`), rejecting unknown symbols or malformed numbers with friendly `CalcError` messages.
2. **Implicit Multiplication (`insertImplicitMultiplication`)**: Inserts `*` where mathematically implied (e.g., `2(3+4)`, `2pi`, `3sin(30)`, `2Ans`).
3. **Recursive-Descent Parser (`parse`)**: Builds an Abstract Syntax Tree (AST) respecting standard mathematical precedence and associativity:
   - Parentheses & functions (highest)
   - Postfix (`%`, `!`)
   - Right-associative exponentiation (`^`)
   - Unary `+` / `-`
   - Multiplication / Division (`*`, `/`)
   - Addition / Subtraction (`+`, `-`) (lowest)
4. **Evaluator & Formatter (`evaluateAst`, `formatResult`)**: Evaluates the AST safely with domain checks (division by zero, negative square roots, factorial bounds `0..170`, phone-style `A ± B%`), rounds to 12 significant digits (`0.1 + 0.2 -> 0.3`), and formats with thousands separators or scientific notation.

## Folder Structure

```text
CalcPro/
├── css/
│   └── style.css        # Neumorphic light/dark themes, animations, responsive rules
├── js/
│   ├── engine.js        # Pure tokenizer, parser, evaluator, and formatter (UMD)
│   ├── storage.js       # Safe localStorage wrapper with in-memory fallback
│   ├── ui.js            # DOM rendering, display formatting, and keypad events
│   └── app.js           # State wiring, keyboard shortcuts, theme & history
├── tests/
│   └── engine.test.js   # Unit tests using node:test and node:assert
├── index.html           # Main application (works directly via file://)
├── package.json         # Test script only (no dependencies)
├── README.md
└── LICENSE
```

## How to Run

No build tools or server required — simply double-click `index.html` to open it in any modern browser.

## How to Run Tests

Requires Node.js (v18+):

```bash
npm test
```

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `0`–`9`, `.` | Enter digits / decimal point |
| `+`, `-`, `*`, `/`, `^` | Arithmetic & power operators |
| `(`, `)` | Parentheses |
| `%`, `!` | Percent / Factorial |
| `Enter` or `=` | Evaluate expression |
| `Backspace` | Delete last character or function |
| `Escape` | Clear all (`AC`) or close mobile history |
| `s` | Toggle Scientific mode |
| `h` | Toggle History panel |
| `Ctrl+C` | Copy raw result (when no text is selected) |

## Screenshots

- Light Mode: `assets/screenshot-light.png`
- Dark Mode: `assets/screenshot-dark.png`
- Scientific Mode: `assets/screenshot-scientific.png`
- Mobile (320px): `assets/screenshot-mobile.png`

## Future Improvements

- Unit converter (length, weight, temperature, currency)
- Interactive function graphing canvas
- Expression history search and pinning

## Author

**Divya Mishra** — GitHub: [@divyamishra123786-glitch](https://github.com/divyamishra123786-glitch)
