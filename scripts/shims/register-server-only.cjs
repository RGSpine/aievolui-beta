/**
 * Pré-carrega um stub de `server-only` para testes Node (tsx --test).
 * Em produção/Next, a condição `react-server` resolve para empty.js;
 * no runner de testes a condição default aponta para index.js, que lança.
 */
const Module = require("node:module");
const path = require("node:path");

const stubPath = path.join(__dirname, "server-only-stub.js");
const originalResolveFilename = Module._resolveFilename;

Module._resolveFilename = function resolveFilename(request, parent, isMain, options) {
  if (request === "server-only") {
    return stubPath;
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};
