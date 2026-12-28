// Сборка АВТОНОМНОГО однофайлового приложения: standalone/guitar-wiring.html
//
//   npm run build:standalone
//
// Никакого сервера и интернета: один HTML-файл, внутри которого лежат
// весь JS (React + приложение), CSS (Tailwind) и шрифт. Открывается двойным
// кликом (file://), настройки хранятся в localStorage браузера.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(root, 'standalone', '.tmp');
fs.mkdirSync(tmp, { recursive: true });

// 1) CSS — Tailwind собирает только классы, которые реально использует приложение
const cssFile = path.join(tmp, 'app.css');
execFileSync(
  process.execPath,
  [
    path.join(root, 'node_modules', 'tailwindcss', 'lib', 'cli.js'),
    '-i', path.join(root, 'app', 'globals.css'),
    '-o', cssFile,
    '--minify',
    '--content', './components/guitar-wiring-app.tsx,./standalone/main.tsx',
  ],
  { cwd: root, stdio: 'inherit' },
);
let css = fs.readFileSync(cssFile, 'utf8');

// 2) Шрифт DM Sans (тот же, что в Next-версии) — внутрь файла, без внешних запросов
const fontFace = (file, range) => {
  const b64 = fs
    .readFileSync(path.join(root, 'standalone', 'fonts', file))
    .toString('base64');
  return `@font-face{font-family:'DM Sans';font-style:normal;font-weight:100 1000;font-display:swap;src:url(data:font/woff2;base64,${b64}) format('woff2');unicode-range:${range}}`;
};
const fontsCss = [
  fontFace(
    'dm-sans-latin-ext.woff2',
    'U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF',
  ),
  fontFace(
    'dm-sans-latin.woff2',
    'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  ),
].join('\n');
css += `\n${fontsCss}\nhtml,body{font-family:'DM Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}\n`;

// 3) JS — React + приложение одним бандлом
const jsFile = path.join(tmp, 'app.js');
await build({
  entryPoints: [path.join(root, 'standalone', 'main.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  outfile: jsFile,
  jsx: 'automatic',
  charset: 'utf8',
  define: { 'process.env.NODE_ENV': '"production"' },
  tsconfig: path.join(root, 'tsconfig.json'),
  logLevel: 'warning',
});
const js = fs.readFileSync(jsFile, 'utf8').replace(/<\/script/gi, '<\\/script');

// 4) Один самодостаточный HTML
const favicon = fs.readFileSync(path.join(root, 'public', 'favicon.svg'));
const icon = 'data:image/svg+xml;base64,' + favicon.toString('base64');
const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="description" content="Схема проводки гитары: интерактивный конструктор распайки">
<title>Схема проводки гитары</title>
<link rel="icon" href="${icon}">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<noscript>Для работы схемы нужен включённый JavaScript.</noscript>
<script>${js}</script>
</body>
</html>
`;

const outFile = path.join(root, 'standalone', 'guitar-wiring.html');
fs.writeFileSync(outFile, html, 'utf8');
fs.rmSync(tmp, { recursive: true, force: true });

console.log(
  `standalone: ${path.relative(root, outFile)} — ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`,
);
