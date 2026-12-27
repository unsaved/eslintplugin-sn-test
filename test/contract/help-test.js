"use strict";

const { DEFAULT_RC, defineCases, inject } = require("../../contractRunner");

// The help text has thin spaces, and line breaks that depend on the width
const flat = text => text.replace(/[\s\u2009]+/g, " ");
const shows = (...items) => items.map(item => text => flat(text).includes(item));
const lacks = pattern => text => !pattern.test(flat(text));

defineCases("Help text", [
    ["mentions no nonexistent switch", [lacks(/-T\b/)]],
    ["describes the exit values", shows(
      "Exit values:", " 0 ", " 1-250 ", " 251 ", " 254 ", " 255 ")],
    ["gives the pseudo-path format that snLint uses", [
        lacks(/TABLENAME\/BASENAME/), ...shows("'TABLENAME/ALTSCOPE/BASENAME.js'")]],
    ["says that -v has no effect", shows("-v No effect")],
    ["lists --version with the switches that need no input", shows("-h|-s|-g|--version")],
    ["describes the ESLint switches for -L", shows(
      "--rule", "--format", "--max-warnings", "--no-inline-config",
      "--report-unused-disable-directives")],
    ["describes the environment variables", shows(
      "SN_LINT_DUMPCODE", "SN_LINT_RESTRICT_ES_OVERRIDE")],
].map(([title, stdout]) => ({
    title,
    bug: true,
    args: ["-h"],
    expect: { status: 0, stdout },
})));

defineCases("Messages", [
    {
        title: "name the right module if its exports are bad",
        bug: true,
        files: { "sys_script/a.js": 'gs.print("x");\n' },
        rc: DEFAULT_RC,
        env: { NODE_OPTIONS: inject("badExports.js") },
        args: ["sys_script/a.js"],
        expect: {
            status: 254,
            stdout: "",
            stderr: [/@admc\.com\/eslint-plugin-sn/, /ootbTables/, text => !/plugin-rc/.test(text)],
        },
    },
]);
