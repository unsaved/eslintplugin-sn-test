"use strict";
/* eslint-disable no-template-curly-in-string */

/**
 * ServiceNow's ES5 mode runs some features of ES6, and its 'const' differs from that of ES6.
 * eslint-plugin-sn 3.20.3 substitutes ES5 syntax for some of these, which causes false findings
 * and hides real ones.
 */

const { DEFAULT_RC, defineCases } = require("../../contractRunner");

const JOB = "sysauto_script/a.js";
const LEGACY = ["-r", "-a", "global"];
const RULE = "@admc.com/sn/es5-mode-syntax";
const IIFE_RULE = "@admc.com/sn/sn-workaround-iife";
const COMBINED = "sys_ui_action.script/a.js";
const MID = "ecc_agent_script_include/a.js";
const CONST_IN_LOOP = "while (gs.nil(null)) {\n    const a = 1;\n    gs.print(a);\n}\n";
const LOOP_FINDING = /^ +2:5 +error +In ES5 mode a const in a loop .*es5-mode-syntax$/m;
const ONE_ERROR = /✖ 1 problem \(1 error, 0 warnings\)/;

/**
 * Each item is [title, source, true if 3.20.3 is right]
 */
defineCases("ES6 features that ES5 mode has", [
    ["const, template literal and arrow function",
      "const a = [1].map(v => `${v}`);\ngs.print(a.join());\n"],
    ["variable used only in a template literal", "var a = gs.getUserName();\ngs.print(`${a}`);\n"],
    ["tagged template literal", "gs.print(String.raw`x`);\n"],
    ["backticks inside of ordinary strings", "gs.print(\"`\");\ngs.print(\"`\");\n"],
    ["'const' and '=>' inside of strings", "gs.print(\"a const x, (b) => c\");\n"],
    ["arrow function with nested calls", "gs.print([1].map(() => gs.nil(gs.nil(1))));\n"],
    ["method shorthand", "gs.print({ a() { return 1; } }.a());\n"],
    ["regular expression flag 'y'", "gs.print(/a/y.test(\"a\"));\n"],
    ["\\u{...} in a string", "gs.print(\"\\u{61}\");\n"],
    ["const in a switch case",
      "switch (gs.nil(1)) {\n  case true: const a = 1; gs.print(a); break;\n}\n", true],
    ["const in a function in a loop",
      "for (var i = 0; i < 3; i++) gs.print([i].map(v => {\n"
        + "    const a = v;\n    return a;\n}));\n", true],
].map(([title, source, isRightAlready]) => ({
    title,
    bug: !isRightAlready,
    files: { [JOB]: source },
    args: [...LEGACY, JOB],
    expect: { status: 0, stdout: "" },
})));

/**
 * Each item is [title, source, finding, true if 3.20.3 is right]
 */
defineCases("Problems with ES6 features in ES5 mode", [
    ["undefined variable in a template literal", "gs.print(`${bogus}`);\n",
      /^ +1:13 +error +'bogus' is not defined +no-undef$/m],
    ["reassigned const", "const a = 1;\na = 2;\ngs.print(a);\n",
      /^ +2:1 +error +'a' is constant +no-const-assign$/m],
    ["const in a loop", CONST_IN_LOOP, LOOP_FINDING],
    ["const in for...in", "for (const k in { a: 1 }) gs.print(k);\n",
      /^ +1:6 +error +ES5 mode doesn't support const in for\.\.\.in/m],
    ["const of the same name in two blocks",
      "if (gs.nil(1)) {\n    const a = 1;\n    gs.print(a);\n} else {\n"
        + "    const a = 2;\n    gs.print(a);\n}\n",
      /^ +5:11 +error +'a' is already declared in this function/m],
    ...[
        ["let", "let a = 1;\ngs.print(a);\n"],
        ["for...of", "for (var a of [1]) gs.print(a);\n"],
        ["destructuring", "var { a } = { a: 1 };\ngs.print(a);\n"],
        ["spread syntax", "gs.print([...[1]]);\n"],
        ["default parameters", "gs.print([1].map((a = 1) => a));\n"],
        ["shorthand properties", "var a = 1;\ngs.print({ a });\n"],
    ].map(([name, source]) => [name, source,
      new RegExp(`^ +\\d+:\\d+ +error +ES5 mode doesn't support ${name.replace(/[.]/g, "[.]")} `,
        "m")]),
    ["ES2016 syntax", "gs.print(2 ** 3);\n", /^ +1:13 +error +Parsing error: Unexpected token/m,
      true],
].map(([title, source, stdout, isRightAlready]) => ({
    title,
    bug: !isRightAlready,
    files: { [JOB]: source },
    args: [...LEGACY, JOB],
    expect: { status: 1, stdout: [stdout, ONE_ERROR] },
})));

const customRc = override => ({
    ...DEFAULT_RC,
    settings: { customTables: { u_custom: ["my_alt"] } },
    overrides: [{ files: ["**/u_custom/my_alt/*.js"], ...override }],
});
const CUSTOM = "u_custom/a.js";
const GS = { gs: "readonly" };

defineCases("Which scripts get the ES5 mode checks", [
    {
        title: "MID script may use const and template literals",
        bug: true,
        files: { [MID]: "const a = 1;\nms.log(`${a}`);\n" },
        args: ["-r", "-L", "(--rule,{no-undef:0,no-unused-vars:0})", MID],
        expect: { status: 0, stdout: "" },
    },
    ...[
        ["sys_ui_page.processing_script", "global"],
        ["sys_ui_page.processing_script", "scoped-es5"],
        ["sys_variable_value", "sss_global"],
        ["sys_variable_value", "sss_scoped-es5"],
        ["sys_variable_value", "sin_global"],
        ["sys_variable_value", "sin_scoped-es5"],
    ].flatMap(([table, alt]) => [{
        title: `${table} ${alt} may use const, template literals and arrow functions`,
        bug: true,
        files: { [`${table}/a.js`]:
          "(function() {\n    const a = [1].map(v => `${v}`);\n    gs.nil(a);\n})();\n" },
        args: ["-r", "-a", alt, "-L", `(--rule,${IIFE_RULE}:0)`, `${table}/a.js`],
        expect: { status: 0, stdout: "" },
    }, {
        title: `${table} ${alt} may not use const in a loop`,
        bug: true,
        files: { [`${table}/a.js`]: "(function() {\n    while (gs.nil(null)) {\n"
          + "        const a = 1;\n        gs.nil(a);\n    }\n})();\n" },
        args: ["-a", alt, "-L", `(--rule,${IIFE_RULE}:0)`, `${table}/a.js`],
        expect: { status: 1, stdout: [/^ +3:9 +error +In ES5 mode a const in a loop/m, ONE_ERROR] },
    }]), {
        title: "MID script may not use let",
        bug: true,
        files: { [MID]: "let a = 1;\nms.log(a);\n" },
        args: ["-L", "(--rule,{no-undef:0,no-unused-vars:0})", MID],
        expect: { status: 1, stdout: [/ES5 mode doesn't support let /, ONE_ERROR] },
    }, {
        title: "custom table without an ES level may use const",
        rc: customRc({ globals: GS }),
        files: { [CUSTOM]: "const a = 1;\ngs.print(`${a}`);\n" },
        args: ["-r", CUSTOM],
        bug: true,
        expect: { status: 0, stdout: "" },
    }, {
        title: "custom table without an ES level may not use let",
        bug: true,
        rc: customRc({ globals: GS }),
        files: { [CUSTOM]: "let a = 1;\ngs.print(a);\n" },
        args: [CUSTOM],
        expect: { status: 1, stdout: [/ES5 mode doesn't support let /, ONE_ERROR] },
    }, {
        title: "custom table with explicit ES5 may use const",
        rc: customRc({ globals: GS, parserOptions: { ecmaVersion: 5 } }),
        files: { [CUSTOM]: "const a = 1;\ngs.print(a);\n" },
        args: ["-r", CUSTOM],
        expect: { status: 0, stdout: "" },
    }, {
        title: "custom table with modern environment",
        rc: customRc({ globals: GS, env: { es2022: true } }),
        files: { [CUSTOM]: "let a = 2 ** 3;\na++;\ngs.print(a);\n" },
        args: ["-r", CUSTOM],
        expect: { status: 0, stdout: "" },
    }, {
        title: "custom table with modern parser option",
        rc: customRc({ globals: GS, parserOptions: { ecmaVersion: "latest" } }),
        files: { [CUSTOM]: "for (const a of [1]) gs.print(a ?? 1);\n" },
        args: ["-r", CUSTOM],
        expect: { status: 0, stdout: "" },
    }, {
        title: "modern server script may use const in a loop",
        files: { [JOB]: CONST_IN_LOOP },
        args: ["-r", "-a", "global-es12", JOB],
        expect: { status: 0, stdout: "" },
    }, {
        title: "script that runs on both client and server may use let",
        files: { [COMBINED]: "let a = 1;\na++;\ngs.print(a);\n" },
        args: ["-r", "-a", "iso_global", COMBINED],
        expect: { status: 0, stdout: "" },
    }, {
        title: "script that runs on both client and server may not use const in a loop",
        bug: true,
        files: { [COMBINED]: CONST_IN_LOOP },
        args: ["-a", "iso_global", COMBINED],
        expect: { status: 1, stdout: [LOOP_FINDING, ONE_ERROR] },
    },
    ...["iso_global-es12", "iso_scoped-es12", "noniso_scoped-es12"].map(alt => ({
        title: `modern script for client and server: ${alt}`,
        bug: true,
        files: { [COMBINED]: "const a = [1];\nfor (const b of a) action.setRedirectURL(b);\n" },
        args: ["-r", "-a", alt, COMBINED],
        expect: { status: 0, stdout: "" },
    })), {
        title: "user can disable the rule in the config file",
        rc: { ...DEFAULT_RC, rules: { [RULE]: "off" } },
        files: { [JOB]: CONST_IN_LOOP },
        args: [...LEGACY, JOB],
        expect: { status: 0, stdout: "" },
    }, {
        title: "user can disable the rule with an inline comment",
        bug: true,
        files: { [JOB]: `/* eslint-disable ${RULE} */\n${CONST_IN_LOOP}` },
        args: [...LEGACY, JOB],
        expect: { status: 0, stdout: "" },
    },
]);
