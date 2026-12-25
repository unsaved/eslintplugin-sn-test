"use strict";
/* global it, describe */

const fs = require("fs");
const { DEFAULT_RC, defineCases, inject } = require("../../contractRunner");

const FILES = { "sys_script/a.js": 'gs.print("x");\n' };
const ARGS = ["sys_script/a.js"];

/* The failures.  'bugs' lists the modes where 3.20.3 misbehaves. */
const ALL = ["plain", "count", "integer", "integer count", "html", "stdin"];
const FAILURES = [
    { title: "R07 unsupported table", args: ["-t", "nosuch_table"], stderr: /nosuch_table/ },
    { title: "R07 unsupported alt", args: ["-a", "nosuch-alt"], stderr: /nosuch-alt/ },
    { title: "R08 missing RC file", rc: null, stderr: /sneslintrc\.json/ },
    { title: "R08 malformed RC file", rc: "{ nonsense", stderr: /sneslintrc\.json/ },
    { title: "R08 missing snglobals directory", globals: false, stderr: /snglobals/ },
    {
        title: "R08 missing globals file",
        prepare: workspace => fs.rmSync(workspace.path("snglobals/SIScopes.txt")),
        stderr: /SIScopes/,
    }, {
        title: "R09 RC file extends a missing config",
        rc: { ...DEFAULT_RC, extends: ["plugin:nosuchplugin/x"] },
        stderr: /nosuchplugin/,
        bugs: ALL,
    }, {
        title: "R09 RC file names a missing parser",
        rc: { ...DEFAULT_RC, parser: "nosuchparser" },
        stderr: /nosuchparser/,
        bugs: ALL,
    }, {
        title: "R09 RC file has an invalid rule setting",
        rc: { ...DEFAULT_RC, rules: { eqeqeq: "nosuchlevel" } },
        stderr: /eqeqeq/,
        bugs: ALL,
    }, {
        title: "R09 RC file names a missing rule",
        rc: { ...DEFAULT_RC, rules: { "nosuch-rule": "error" } },
        stderr: /nosuch-rule/,
        bugs: ALL,
    }, {
        title: "R09 RC file has an invalid ecmaVersion",
        rc: { ...DEFAULT_RC, overrides: [
            { files: ["**/*.js"], parserOptions: { ecmaVersion: 1999 } }
        ] },
        stderr: /ecmaVersion/,
        bugs: ALL,
    }, {
        title: "R09 ESLint is not installed",
        env: { NODE_OPTIONS: inject("missingModule.js"), MISSING_MODULE: "eslint" },
        stderr: /'eslint'/,
    }, {
        title: "R09 a module that snLint loads at startup is not installed",
        env: { NODE_OPTIONS: inject("missingModule.js"), MISSING_MODULE: "strip-comments" },
        stderr: /strip-comments/,
        bugs: ALL,
    }, {
        title: "R12 a rule throws",
        env: { NODE_OPTIONS: inject("throwingRule.js") },
        stderr: /injected rule failure/,
        bugs: ALL,
    }, {
        title: "R12 preprocessing throws",
        env: { NODE_OPTIONS: inject("throwingStrip.js") },
        stderr: /injected preprocessing failure/,
    },
];
const MODES = {
    plain: [],
    count: ["-c"],
    integer: ["-I"],
    "integer count": ["-I", "-c"],
    html: ["-H"],
    stdin: ["-p"],
};

for (const [mode, modeArgs] of Object.entries(MODES))
    defineCases(`Operational failures, ${mode} mode`, FAILURES.map(failure => ({
        ...failure,
        title: `${failure.title}: ${mode}`,
        bug: Boolean(failure.bugs && failure.bugs.includes(mode)),
        files: mode === "stdin" ? {} : FILES,
        stdin: mode === "stdin" ? FILES["sys_script/a.js"] : "",
        args: [...modeArgs, ...failure.args || [], ...ARGS],
        expect: { status: 254, stdout: "", stderr: failure.stderr },
    })));

defineCases("Input failures", [
    {
        title: "R10 missing file",
        args: ["sys_script/none.js"],
        expect: { status: 254, stdout: "", stderr: /sys_script\/none\.js/ },
    }, {
        title: "R10 missing file with -c -I",
        args: ["-c", "-I", "sys_script/none.js"],
        expect: { status: 254, stdout: "", stderr: /sys_script\/none\.js/ },
    }, {
        title: "R10 directory with nothing to lint",
        bug: true,
        files: { "sys_script/notes.txt": "" },
        args: ["sys_script"],
        expect: { status: 254, stdout: "", stderr: /sys_script/ },
    }, {
        title: "R10 directory with nothing to lint with -c -I",
        bug: true,
        files: { "sys_script/notes.txt": "" },
        args: ["-c", "-I", "sys_script"],
        expect: { status: 254, stdout: "", stderr: /sys_script/ },
    }, {
        title: "R10 an empty directory along with a file",
        files: { "sys_script/a.js": 'gs.print("x");\n', "empty/notes.txt": "" },
        args: ["empty", "sys_script"],
        expect: { status: 0, stdout: "" },
    }, {
        title: "R10 file disappears before it is read",
        files: { "sys_script/vanish.js": 'gs.print("x");\n' },
        env: { NODE_OPTIONS: inject("vanishingFile.js") },
        args: ["-c", "sys_script"],
        expect: { status: 254, stdout: "", stderr: /sys_script\/vanish\.js/ },
    }, {
        title: "R14 failure after rejected and accepted files",
        bug: true,
        files: {
            "sys_script/a.js": "gs.print(gs.now());\n",
            "sys_script/b.js": 'gs.print("x");\n',
            "nosuch_table/c.js": 'gs.print("x");\n',
        },
        args: ["sys_script", "nosuch_table"],
        expect: { status: 254, stderr: [/nosuch_table\/c\.js/, /incomplete/i] },
    }, {
        title: "R14 no totals after a failure",
        files: {
            "sys_script/a.js": "gs.print(gs.now());\n",
            "nosuch_table/c.js": 'gs.print("x");\n',
        },
        args: ["-c", "-I", "sys_script", "nosuch_table"],
        expect: { status: 254, stdout: "", stderr: /nosuch_table/ },
    },
]);

const isPrivileged = process.platform === "win32" || process.getuid() === 0;
if (isPrivileged) describe("Unreadable input", () => {
    it("R10 unreadable file (can't be tested by this user)");
});
else defineCases("Unreadable input", [{
    title: "R10 unreadable file",
    files: { "sys_script/b.js": 'gs.print("x");\n' },
    prepare: workspace => {
        fs.writeFileSync(workspace.path("sys_script/a.js"), "", { mode: 0 });
    },
    args: ["-c", "sys_script/a.js"],
    expect: { status: 254, stdout: "", stderr: /sys_script\/a\.js/ },
}]);
