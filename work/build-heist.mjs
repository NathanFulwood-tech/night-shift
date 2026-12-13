import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const args = new Set(process.argv.slice(2));
const isTest = args.has("--test");
const sources = ["three.min.js", "materials3d.js", "christmas-decor.js", "characters-cast.js",
  "art-assets.js", "gameplay-xmas.js", "heist-mode.js", "art.js", "map-heist.js", "audio.js", "audio-xmas.js", "scene-heist.js", "assist-heist.js", "main-heist.js"];
const code = await Promise.all(sources.map(file => readFile("work/" + file, "utf8")));
const header = await readFile("work/THREE-LICENSE.txt", "utf8");
if (isTest) code[code.length - 1] = code.at(-1).replace("  const keys = new Set();", "  window.testRun = { game, art, sound, scene };\n  const keys = new Set();");
const scripts = code.map(script => "<script>\n" + script.replaceAll(/<\/script/gi, "<\\/script") + "\n</script>").join("\n");
const template = await readFile("work/index-heist.html", "utf8");
const portraits = await readFile("work/stratentran-portraits.jpg", "base64");
const html = template
  .replace("<!-- ASSETS -->", () => '<style>:root{--gang-portraits:url(data:image/jpeg;base64,' + portraits + ')}</style>')
  .replace("<!-- SCRIPTS -->", () => "<!-- Three.js license\n" + header + "\n-->\n" + scripts);
const file = isTest ? "work/test-build-heist.html" : args.has("--release") ? "outputs/Night Shift.html" : "work/Night Shift Heist.html";
await mkdir(dirname(file), { recursive: true });
await writeFile(file + ".building", html);
await rename(file + ".building", file);
console.log(file, Buffer.byteLength(html), "bytes");
