import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/js/routes.js', import.meta.url), 'utf8');

// Reuse the browser's canonical route rules without initializing any UI.
export function routeState(baseUrl, range) {
  const context = {
    URL, URLSearchParams,
    window:{KirunaArchiveData:{RANGE:range},addEventListener(){}},
    document:{baseURI:baseUrl,addEventListener(){}}
  };
  vm.runInNewContext(source, context, {filename:'routes.js',timeout:1000});
  return context.window.KirunaRoutes;
}
