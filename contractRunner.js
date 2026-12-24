"use strict";
/* global describe, it */

/**
 * Support for the contract tests in test/contract/.
 * Each case executes the installed snLint in its own temp directory, and checks exit value, stdout
 * and stderr.  Every case also verifies that snLint did not change any input file.
 *
 * To test some other copy of the plugin, set env variable SN_PLUGIN_DIR to its directory.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { spawn } = require("child_process");

const PLUGIN_DIR = path.resolve(process.env.SN_PLUGIN_DIR ||
  path.join(__dirname, "node_modules/@admc.com/eslint-plugin-sn"));
const SNLINT = path.join(PLUGIN_DIR, "snLint.js");
const INJECT_DIR = path.join(__dirname, "test/contract/inject");
const PLUGIN_VERSION =
  JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8")).version;
// Titles of cases that 3.20.3 fails contain this, to distinguish them from regressions
const BUG_TAG = "[bug in 3.20.3]";

const DEFAULT_RC = {
    root: true,
    plugins: ["@admc.com/sn"],
    extends: ["plugin:@admc.com/sn/servicenow"],
};

const cleanEnv = overrides => {
    const env = { ...process.env, HOME: "/nonexistent", ...overrides };
    for (const name of ["DEBUG", "SN_LINT_DUMPCODE", "SN_LINT_RESTRICT_ES_OVERRIDE", "FORCE_COLOR"])
        if (!overrides || !(name in overrides)) delete env[name];
    return env;
};

/**
 * NODE_OPTIONS value to load a fault-injecting script before snLint
 */
const inject = scriptName => `--require ${JSON.stringify(path.join(INJECT_DIR, scriptName))}`;

const writeFiles = (dir, files) => {
    for (const [relPath, content] of Object.entries(files)) {
        const filePath = path.join(dir, relPath);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, content);
    }
};

function execute(command, args, { cwd, env, stdin = "" }) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, { cwd, env: cleanEnv(env) });
        const stdout = [], stderr = [];
        child.stdout.on("data", chunk => stdout.push(chunk));
        child.stderr.on("data", chunk => stderr.push(chunk));
        child.on("error", reject);
        child.on("close", (status, signal) => resolve({
            status,
            signal,
            stdout: Buffer.concat(stdout).toString("utf8").replace(/\r/g, ""),
            stderr: Buffer.concat(stderr).toString("utf8").replace(/\r/g, ""),
        }));
        child.stdin.on("error", () => {});  // Child may exit without reading stdin
        child.stdin.end(stdin);
    });
}

/**
 * A temp directory set up for running snLint
 */
class Workspace {
    /**
     * @param rc is an object, literal file content, or null for no RC file
     * @param globals false for no 'snglobals' directory
     */
    constructor({ files = {}, rc = DEFAULT_RC, globals = true } = {}) {
        this.dir = fs.mkdtempSync(path.join(os.tmpdir(), "snLintContract."));
        if (globals) fs.cpSync(
          path.join(PLUGIN_DIR, "resources/snglobals"), path.join(this.dir, "snglobals"),
          { recursive: true });
        if (rc !== null) fs.writeFileSync(path.join(this.dir, "sneslintrc.json"),
          typeof rc === "string" ? rc : JSON.stringify(rc));
        writeFiles(this.dir, files);
    }

    snLint(args, { env, stdin } = {}) {
        return execute(process.execPath, [SNLINT, ...args], { cwd: this.dir, env, stdin });
    }

    path(relPath) { return path.join(this.dir, relPath); }

    read(relPath) { return fs.readFileSync(this.path(relPath), "utf8"); }

    remove() { fs.rmSync(this.dir, { recursive: true, force: true }); }
}

const describeResult = result =>
    `\n--- status ${result.status} signal ${result.signal}\n--- stdout\n` +
      `${result.stdout.slice(0, 1500)}\n--- stderr\n${result.stderr.slice(0, 1500)}`;

function checkText(label, text, expected, result) {
    if (expected === undefined) return;
    for (const item of Array.isArray(expected) ? expected : [expected])
        if (item instanceof RegExp)
            assert.match(text, item, `${label} does not match ${item}${describeResult(result)}`);
        else if (typeof item === "function")
            assert.ok(item(text), `${label} fails check ${item}${describeResult(result)}`);
        else
            assert.strictEqual(text, item, `Wrong ${label}${describeResult(result)}`);
}

/**
 * Strings must match the entire output.  RegExps and functions check it.  Arrays apply every item.
 */
function checkResult(result, { status, stdout, stderr }) {
    assert.strictEqual(result.status, status,
      `Exit value ${result.status}, expected ${status}${describeResult(result)}`);
    checkText("stdout", result.stdout, stdout, result);
    checkText("stderr", result.stderr, stderr, result);
}

async function runCase({ files = {}, rc, globals, prepare, args, stdin, env, expect }) {
    const workspace = new Workspace({ files, rc, globals });
    try {
        if (prepare) prepare(workspace);
        checkResult(await workspace.snLint(args, { stdin, env }), expect);
        for (const relPath in files) if (fs.existsSync(workspace.path(relPath)))
            assert.strictEqual(workspace.read(relPath), files[relPath], `${relPath} was modified`);
    } finally {
        workspace.remove();
    }
}

/**
 * @param cases: Objects with 'title' and the 'runCase' params.
 *               Set 'bug' to true if 3.20.3 fails the case.
 */
function defineCases(suiteTitle, cases) {
    describe(suiteTitle, () => {
        for (const testCase of cases)
            it(testCase.title + (testCase.bug ? ` ${BUG_TAG}` : ""), () => runCase(testCase));
    });
}

const htmlDocCount = text => (text.match(/<!DOCTYPE html>/gi) || []).length;
const isOneHtmlDoc = text => htmlDocCount(text) === 1 && text.trimEnd().endsWith("</html>");

module.exports = {
    PLUGIN_DIR, PLUGIN_VERSION, BUG_TAG, DEFAULT_RC, Workspace,
    checkResult, defineCases, execute, inject, isOneHtmlDoc,
};
