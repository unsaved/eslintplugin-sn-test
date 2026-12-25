"use strict";
/* global describe, it */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { DEFAULT_RC, PLUGIN_DIR, PLUGIN_VERSION, Workspace, checkResult, defineCases, execute,
  isOneHtmlDoc } = require("../../contractRunner");

const GOOD = 'gs.print("x");\n';
const BAD = "gs.print(gs.now());\n";
const WARN = 'eval("1");\n';
const good = { "sys_script/a.js": GOOD };
const bad = { "sys_script/a.js": BAD };
const warn = { "sys_script/a.js": WARN };

defineCases("Stdin", [
    {
        title: "R16 -p label need not exist",
        stdin: BAD,
        args: ["-p", "nosuch dir/sys_script/label.js"],
        expect: { status: 1, stdout: /label\.js\n/ },
    }, {
        title: "R16 -p accepted source",
        stdin: GOOD,
        args: ["-p", "-t", "sys_script", "anything/label.js"],
        expect: { status: 0, stdout: "" },
    }, {
        title: "R16 -p does not read a file with the label's name",
        files: bad,
        stdin: GOOD,
        args: ["-p", "sys_script/a.js"],
        expect: { status: 0, stdout: "" },
    }, {
        title: "R16 -p accepts just one label",
        args: ["-p", "sys_script/a.js", "sys_script/b.js"],
        expect: { status: 255, stdout: "" },
    },
]);

defineCases("HTML", [
    {
        title: "R18 -H with a finding",
        files: bad,
        args: ["-H", "sys_script/a.js"],
        expect: { status: 1, stdout: [isOneHtmlDoc, /no-gs-now/, /1 problem \(1 error,/] },
    }, {
        title: "R18 -H with no findings",
        files: good,
        args: ["-H", "sys_script/a.js"],
        expect: { status: 0, stdout: [isOneHtmlDoc, /0 problems/] },
    }, {
        title: "R19 -H with a directory of one file",
        files: bad,
        args: ["-H", "sys_script"],
        expect: { status: 1, stdout: isOneHtmlDoc },
    }, {
        title: "R19 -H with a directory of two files",
        bug: true,
        files: { "sys_script/a.js": BAD, "sys_script/b.js": BAD },
        args: ["-H", "sys_script"],
        expect: { status: 255, stdout: "", stderr: /HTML/ },
    }, {
        title: "R19 -H with two files",
        files: { "sys_script/a.js": BAD, "sys_script/b.js": BAD },
        args: ["-H", "sys_script/a.js", "sys_script/b.js"],
        expect: { status: 255, stdout: "" },
    }, {
        title: "R19 -L '(-f,html)' with a directory of two files",
        bug: true,
        files: { "sys_script/a.js": BAD, "sys_script/b.js": BAD },
        args: ["-L", "(-f,html)", "sys_script"],
        expect: { status: 255, stdout: "", stderr: /HTML/ },
    }, {
        title: "-H conflicts with -I",
        files: good,
        args: ["-H", "-I", "sys_script/a.js"],
        expect: { status: 255, stdout: "" },
    },
]);

const passThru = (value, files, expect, extra = {}) => ({
    title: `R20 -L '${value}'${extra.args ? ` ${extra.args.join(" ")}` : ""}`,
    files,
    ...extra,
    args: [...extra.args || [], "-L", value, "sys_script/a.js"],
    expect,
});
const usageError = option => ({ status: 255, stdout: "", stderr: new RegExp(option) });
defineCases("Supported ESLint pass-through options", [
    passThru("(--rule,no-eval: 2)", warn, { status: 1, stdout: /error .*no-eval/ }),
    passThru('(--rule,{"no-eval": "off"})', warn, { status: 0, stdout: "" }),
    passThru("(--rule,no-eval: 2,--rule,eqeqeq: 0)", warn, { status: 1, stdout: /1 error/ }),
    passThru("(-f,stylish)", bad, { status: 1, stdout: /✖ 1 problem/ }),
    passThru("(--format,stylish)", bad, { status: 1, stdout: /✖ 1 problem/ }),
    passThru("(-f,html)", bad, { status: 1, stdout: isOneHtmlDoc }),
    passThru("(--max-warnings,0)", warn, { status: 1, stdout: /0 errors, 1 warning/ }),
    passThru("(--max-warnings,1)", warn, { status: 0, stdout: /0 errors, 1 warning/ }),
    passThru("(--no-inline-config)",
      { "sys_script/a.js": `/* eslint-disable */ ${BAD}` }, { status: 1, stdout: /no-gs-now/ }),
    passThru("(--report-unused-disable-directives)",
      { "sys_script/a.js": `${GOOD.trimEnd()}  // eslint-disable-line no-eval\n` },
      { status: 1, stdout: /Unused eslint-disable directive/ }),
]);
const UNSUPPORTED = {
    "(-f,json)": "json",
    "(-f,nosuch)": "nosuch",
    "(--bogus)": "--bogus",
    "(--fix)": "--fix",
    "(--cache)": "--cache",
    "(--ext,.ts)": "--ext",
    "(-c,other.json)": "-c",
    "(--rule)": "--rule",
    "(--rule,nonsense)": "nonsense",
    "(--max-warnings,many)": "--max-warnings",
    "(extra.js)": "extra\\.js",
};
defineCases("Unsupported ESLint pass-through options",
  [[], ["-c"], ["-I", "-c"]].flatMap(args => Object.entries(UNSUPPORTED).map(([value, option]) =>
      passThru(value, good, usageError(option), { bug: true, args }))));
defineCases("Malformed -L value", [
    passThru("no-eval", good, { status: 255, stdout: "" }),
    {
        title: "R20 unsupported option with -p",
        bug: true,
        stdin: GOOD,
        args: ["-p", "-L", "(--bogus)", "sys_script/a.js"],
        expect: usageError("--bogus"),
    },
]);

defineCases("Independence from other configuration", [
    {
        title: "R26 .eslintrc.json is not used",
        files: { ...bad, ".eslintrc.json": '{ "root": true, "parser": "nosuch" }' },
        args: ["sys_script/a.js"],
        expect: { status: 1, stdout: /no-gs-now/ },
    }, {
        title: "R26 eslint.config.js is not used",
        bug: true,
        files: {
            ...bad,
            "eslint.config.js": 'throw new Error("eslint.config.js was loaded");\n',
        },
        args: ["sys_script/a.js"],
        expect: { status: 1, stdout: /no-gs-now/ },
    }, {
        title: "R26 other ESLint installations are not used",
        files: {
            ...bad,
            "node_modules/eslint/package.json": '{ "name": "eslint", "main": "index.js" }',
            "node_modules/eslint/index.js": 'throw new Error("wrong ESLint was loaded");\n',
        },
        env: { PATH: "/nonexistent" },
        args: ["sys_script/a.js"],
        expect: { status: 1, stdout: /no-gs-now/ },
    }, {
        title: "R26 .eslintignore can't make rejected source succeed",
        bug: true,
        files: { ...bad, ".eslintignore": "*\n" },
        args: ["sys_script/a.js"],
        expect: { status: 1, stdout: /no-gs-now/ },
    }, {
        title: "R26 ignorePatterns in the RC file can't make rejected source succeed",
        bug: true,
        rc: { ...DEFAULT_RC, ignorePatterns: ["*.js"] },
        files: bad,
        args: ["sys_script/a.js"],
        expect: { status: 1, stdout: /no-gs-now/ },
    }, {
        title: "R26 a dot file, which ESLint always ignores, can't succeed",
        bug: true,
        files: { "sys_script/.a.js": BAD },
        args: ["-c", "sys_script/.a.js"],
        expect: { status: 254, stdout: "", stderr: /\.a\.js/ },
    },
]);

defineCases("Logging", [
    {
        title: "R27 -q has the same result",
        files: bad,
        args: ["-q", "sys_script/a.js"],
        expect: { status: 1, stdout: /✖ 1 problem \(1 error/ },
    }, {
        title: "R27 -d does not write to stdout",
        bug: true,
        files: good,
        args: ["-d", "sys_script/a.js"],
        expect: { status: 0, stdout: "", stderr: /sys_script\/global\/a\.js/ },
    }, {
        title: "R27 -d does not corrupt -I output",
        bug: true,
        files: bad,
        args: ["-d", "-I", "sys_script/a.js"],
        expect: { status: 1, stdout: "1\n0\n1\n" },
    }, {
        title: "R27 env variable DEBUG does not corrupt -I output",
        files: bad,
        env: { DEBUG: "true" },
        args: ["-I", "sys_script/a.js"],
        expect: { status: 1, stdout: "1\n0\n1\n" },
    },
]);

describe("Terminal output", () => {
    // Uses the Linux 'script' command to provide a terminal
    const canTest = process.platform === "linux" && fs.existsSync("/usr/bin/script");
    (canTest ? it : it.skip)("R27 same status and counts when stdout is a terminal", async () => {
        const workspace = new Workspace({ files: bad });
        try {
            const snLint = path.join(PLUGIN_DIR, "snLint.js");
            checkResult(await execute("/usr/bin/script",
              ["-qec", `'${process.execPath}' '${snLint}' -c sys_script/a.js`, "/dev/null"],
              { cwd: workspace.dir, env: { TERM: "xterm" } }),
            // eslint-disable-next-line no-control-regex
              { status: 1, stdout: [/1 problem \(1 error, 0 warnings\)/, /\u001b\[/] });
        } finally {
            workspace.remove();
        }
    });
});

const LOCAL_GLOBALS = "snglobals/globalSIs-local.txt";
defineCases("Help and setup", [
    {
        title: "R29 -h needs no configuration",
        rc: null,
        globals: false,
        args: ["-h"],
        expect: { status: 0, stdout: /SYNTAX/ },
    }, {
        title: "R29 --version needs no configuration",
        rc: null,
        globals: false,
        args: ["--version"],
        expect: { status: 0, stdout: `${PLUGIN_VERSION}\n` },
    }, {
        title: "R29 no parameters",
        args: [],
        expect: { status: 255, stdout: "" },
    }, {
        title: "R29 unknown switch",
        args: ["-Z", "sys_script/a.js"],
        expect: { status: 251, stdout: "", stderr: /Z/ },
    }, {
        title: "R29 -s refuses to overwrite",
        args: ["-s"],
        rc: '{ "mine": true }',
        expect: { status: 255, stdout: "", stderr: /sneslintrc\.json/ },
    },
]);
describe("Setup results", () => {
    const using = (options, test) => async () => {
        const workspace = new Workspace(options);
        try {
            await test(workspace);
        } finally {
            workspace.remove();
        }
    };
    it("R29 -s creates a working RC file", using({ rc: null, files: bad }, async workspace => {
        checkResult(await workspace.snLint(["-s"]), { status: 0 });
        checkResult(await workspace.snLint(["sys_script/a.js"]),
          { status: 1, stdout: /no-gs-now/ });
    }));
    it("R29 -s leaves an existing RC file alone", using({ rc: "{ }" }, async workspace => {
        checkResult(await workspace.snLint(["-s"]), { status: 255 });
        assert.strictEqual(workspace.read("sneslintrc.json"), "{ }");
    }));
    it("R29 -g keeps local globals and restores others", using({
        files: { [LOCAL_GLOBALS]: "Mine\n", "snglobals/globalSIs.txt": "Old\n" },
    }, async workspace => {
        checkResult(await workspace.snLint(["-g"]), { status: 0 });
        assert.strictEqual(workspace.read(LOCAL_GLOBALS), "Mine\n");
        assert.strictEqual(workspace.read("snglobals/globalSIs.txt"),
          fs.readFileSync(path.join(PLUGIN_DIR, "resources/snglobals/globalSIs.txt"), "utf8"));
    }));
    it("R30 reports with findings can be merged", using({
        rc: DEFAULT_RC,
        files: { "sys_script/a.js": BAD, "sys_script/b.js": `${BAD}${WARN}` },
    }, async workspace => {
        for (const name of ["a", "b"]) {
            const result = await workspace.snLint(["-H", `sys_script/${name}.js`]);
            checkResult(result, { status: 1, stdout: isOneHtmlDoc });
            fs.writeFileSync(workspace.path(`${name}.html`), result.stdout);
        }
        const merger = path.join(PLUGIN_DIR, "mergeEslintHtml.js");
        checkResult(await execute(process.execPath, [merger, "a.html", "b.html"],
          { cwd: workspace.dir }), { status: 0, stdout: [isOneHtmlDoc, /a\.js/, /b\.js/] });
        fs.writeFileSync(workspace.path("broken.html"), "");
        const mergeBroken = await execute(process.execPath, [merger, "a.html", "broken.html"],
          { cwd: workspace.dir });
        assert.notStrictEqual(mergeBroken.status, 0, "Merge of a missing report succeeded");
        assert.match(mergeBroken.stderr, /broken\.html/);
    }));
});
