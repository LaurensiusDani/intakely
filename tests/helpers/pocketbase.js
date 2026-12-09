const { readFileSync } = require("node:fs");
const path = require("node:path");
const { runInNewContext } = require("node:vm");

/**
 * Runs a PocketBase JSVM file (hook or module) inside a sandbox, the way PocketBase does:
 * globals such as $app, $http and routerAdd come from `context`, and `require` resolves
 * other backend files relative to the tests folder.
 */
function createLoader(context) {
  return function load(file, additions = {}) {
    const module = { exports: {} };
    const source = readFileSync(path.join(__dirname, "..", file), "utf8");
    runInNewContext(source, { __hooks: "../backend/pb_hooks", ...context, ...additions, module, require: load });
    return module.exports;
  };
}

/** Returns the error thrown by `fn`, so its fields (status, message) can be checked with expect. */
function thrown(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("Expected the call to throw");
}

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = { ApiError, createLoader, thrown };
