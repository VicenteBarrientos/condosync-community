// Registers ts-node so `node --test` can run the .ts files under /tests directly.
// Uses the same compiler-option overrides as the existing `verificar:*` / `probar:*`
// scripts in package.json (commonjs + esModuleInterop + moduleResolution node,
// skipping the app's own tsconfig.json which targets ESNext/bundler for Next.js) —
// keeps this consistent with how the team already runs one-off TS scripts.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CJS bootstrap loaded via `node --require`, before ts-node/ESM is available.
require("ts-node").register({
  transpileOnly: true,
  skipProject: true,
  compilerOptions: {
    module: "commonjs",
    esModuleInterop: true,
    moduleResolution: "node"
  }
});
