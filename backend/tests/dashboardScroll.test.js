// The dashboards must not need a second swipe to reach the bottom (audit #140).
//
// Both dashboards pin their shell to the screen (`overflow-hidden`) and scroll <main> inside it.
// Tailwind's `h-screen` / `min-h-screen` are 100vh — on a phone, the height with the browser toolbar
// HIDDEN. While the toolbar shows that is taller than the visible screen, so (a) the last stretch of
// <main> sat under the toolbar and (b) the whole document became scrollable by the difference: you reach
// the end of <main>, think you are done, and the next swipe moves the page. The fix is `100dvh` — the
// visible height — with `100vh` kept as the fallback for browsers that lack it.
//
// THE TRAP this test exists for: putting `h-screen h-dvh` on one element looks right and does nothing.
// Tailwind compiles `.h-dvh` BEFORE `.h-screen`, so on the same element the vh rule wins. The fix is only
// real as ONE rule that declares vh then dvh, in that order. (Frontend files are read as text; the repo
// has no frontend test runner installed.)

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.join(here, '../../frontend');
const read = (rel) => fs.readFileSync(path.join(frontend, rel), 'utf8');
const css = read('src/styles/index.css');

// the declarations of a rule, in source order
const declarations = (selector) => {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return null;
  const body = css.slice(start, css.indexOf('}', start));
  return [...body.matchAll(/([a-z-]+):\s*([^;]+);/g)].map((m) => `${m[1]}: ${m[2].trim()}`);
};

describe('the shared full-screen classes declare vh first and dvh last', () => {
  it('.h-app-screen', () => {
    expect(declarations('.h-app-screen')).toEqual(['height: 100vh', 'height: 100dvh']);
  });

  it('.min-h-app-screen', () => {
    expect(declarations('.min-h-app-screen')).toEqual(['min-height: 100vh', 'min-height: 100dvh']);
  });

  it('the body: min-height 100vh then 100dvh (so the document itself never exceeds the visible screen)', () => {
    const body = declarations('body');
    const minHeights = body.filter((d) => d.startsWith('min-height'));
    expect(minHeights).toEqual(['min-height: 100vh', 'min-height: 100dvh']);
  });
});

describe('the dashboard shells use it', () => {
  it.each(['AdminLayout', 'ClientLayout'])('%s pins its shell with h-app-screen', (name) => {
    const layout = read(`src/layouts/${name}.jsx`);
    expect(layout).toMatch(/className="flex h-app-screen overflow-hidden/);
  });

  it.each(['AdminLayout', 'ClientLayout'])('%s still scrolls <main> inside the shell', (name) => {
    const layout = read(`src/layouts/${name}.jsx`);
    expect(layout).toMatch(/<main className="flex-1 min-h-0 overflow-y-auto/);
  });
});

describe('nothing reintroduces plain h-screen / min-h-screen on an element', () => {
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? walk(p) : [p];
    });

  it('no className uses h-screen or min-h-screen (use h-app-screen / min-h-app-screen)', () => {
    const offenders = [];
    for (const file of walk(path.join(frontend, 'src')).filter((f) => f.endsWith('.jsx'))) {
      const source = fs.readFileSync(file, 'utf8');
      for (const m of source.matchAll(/className=("[^"]*"|\{`[^`]*`\})/g)) {
        if (/(^|[\s"`])(min-)?h-screen([\s"`]|$)/.test(m[1])) {
          const line = source.slice(0, m.index).split('\n').length;
          offenders.push(`${path.relative(frontend, file)}:${line}  ${m[1].slice(0, 60)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('and no element carries the ineffective pair (h-screen + h-dvh)', () => {
    const pair = [];
    for (const file of walk(path.join(frontend, 'src')).filter((f) => f.endsWith('.jsx'))) {
      const source = fs.readFileSync(file, 'utf8');
      for (const m of source.matchAll(/className="([^"]*)"/g)) {
        if (/\b(min-)?h-screen\b/.test(m[1]) && /\b(min-)?h-dvh\b/.test(m[1])) pair.push(path.relative(frontend, file));
      }
    }
    expect(pair).toEqual([]);
  });
});
