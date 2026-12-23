import { existsSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function resolve(specifier, context, nextResolve) {
  if (
    (specifier.startsWith('./') || specifier.startsWith('../')) &&
    extname(specifier) === '' &&
    context.parentURL
  ) {
    const parentDir = dirname(fileURLToPath(context.parentURL));
    const tsPath = join(parentDir, `${specifier}.ts`);
    if (existsSync(tsPath)) {
      return nextResolve(pathToFileURL(tsPath).href, context);
    }
  }
  return nextResolve(specifier, context);
}
