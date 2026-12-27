"use strict";

const { DEFAULT_RC, defineCases, isOneHtmlDoc } = require("../../contractRunner");

const MODERN = "sys_script_include/Good.js";
const MODERN_ARGS = ["-t", "sys_script_include", "-a", "scoped-es12"];
const GOOD_MODERN = `class Good {
    static total(...values) { return values.reduce((sum, value) => sum + (value ?? 0), 0); }
}
`;
const ONE_ERROR = /✖ 1 problem \(1 error, 0 warnings\)/;

defineCases("Accepted and rejected source", [
    {
        title: "R01 valid modern script",
        files: { [MODERN]: GOOD_MODERN },
        args: [...MODERN_ARGS, MODERN],
        expect: { status: 0, stdout: "" },
    }, {
        title: "R02 rule violation",
        files: { "sys_script/a.js": "gs.print(gs.now());\n" },
        args: ["sys_script/a.js"],
        expect: { status: 1, stdout: [/ 1:10 +error .*@admc\.com\/sn\/no-gs-now/, ONE_ERROR] },
    }, {
        title: "R03 warning only, not strict",
        files: { "sys_script/a.js": 'eval("1");\n' },
        args: ["sys_script/a.js"],
        expect: { status: 0, stdout: [/warning .*no-eval/, /1 problem \(0 errors, 1 warning\)/] },
    }, {
        title: "R03 warning only, strict",
        files: { "sys_script/a.js": 'eval("1");\n' },
        args: ["-r", "sys_script/a.js"],
        expect: { status: 1, stdout: /1 problem \(0 errors, 1 warning\)/ },
    }, {
        title: "R03 warnings with count, not strict",
        files: { "sys_script/a.js": 'eval("1");\neval("2");\n' },
        args: ["-c", "sys_script/a.js"],
        expect: { status: 0, stdout: /2 problems \(0 errors, 2 warnings\)/ },
    }, {
        title: "R03 warnings with count, strict",
        files: { "sys_script/a.js": 'eval("1");\neval("2");\n' },
        args: ["-c", "-r", "sys_script/a.js"],
        expect: { status: 2, stdout: /2 problems \(0 errors, 2 warnings\)/ },
    }, {
        title: "R13 valid and rejected files: counts failed files and continues",
        files: {
            "sys_script/a.js": "gs.print(gs.now());\ngs.print(gs.now());\n",
            "sys_script/b.js": 'gs.print("x");\n',
            "sys_script/c.js": "var = 1;\n",
        },
        args: ["sys_script"],
        expect: { status: 2, stdout: [/a\.js\n/, /c\.js\n/, text => !text.includes("b.js")] },
    }, {
        title: "R13 valid and rejected files: counts findings with -c",
        files: {
            "sys_script/a.js": "gs.print(gs.now());\ngs.print(gs.now());\n",
            "sys_script/b.js": 'gs.print("x");\n',
            "sys_script/c.js": "var = 1;\n",
        },
        args: ["-c", "sys_script"],
        expect: { status: 3, stdout: [/a\.js\n/, /c\.js\n/] },
    }, {
        title: "R23 legacy server script may use const, arrow functions and template literals",
        files: { "sys_script/a.js": "[1].forEach(v => {\n    const s = `v\n`;\n" +
          "    gs.print(s + v);\n});\n" },
        args: ["-a", "global", "sys_script/a.js"],
        expect: { status: 0 },
    }, {
        title: "R23 legacy server script may not use let",
        bug: true,
        files: { "sysauto_script/a.js": "let a = 1;\ngs.print(a);\n" },
        args: ["-a", "global", "sysauto_script/a.js"],
        expect: { status: 1, stdout: [/ES5 mode doesn't support let /, ONE_ERROR] },
    }, {
        title: "R25 custom table and alt",
        rc: { ...DEFAULT_RC, settings: { customTables: { "u_custom": ["global"] } } },
        files: { "u_custom/a.js": 'gs.print("x");\n' },
        args: ["u_custom/a.js"],
        expect: { status: 0, stdout: "" },
    }, {
        title: "R25 undefined global",
        files: { "sys_script/a.js": "gs.print(MyLocalGlobal);\n" },
        args: ["sys_script/a.js"],
        expect: { status: 1, stdout: /'MyLocalGlobal' is not defined/ },
    }, {
        title: "R25 the same global allowed by a -local globals file",
        files: {
            "sys_script/a.js": "gs.print(MyLocalGlobal);\n",
            "snglobals/globalSIs-local.txt": "# comment\nMyLocalGlobal\n",
        },
        args: ["sys_script/a.js"],
        expect: { status: 0, stdout: "" },
    }, {
        title: "R25 table-specific global from tableSpecifics-local.json",
        files: {
            "sysauto_script/a.js": "gs.print(tableGlobal);\n",
            "snglobals/tableSpecifics-local.json": '{ "sysauto_script": ["tableGlobal"] }',
        },
        args: ["sysauto_script/a.js"],
        expect: { status: 0, stdout: "" },
    }, {
        title: "R28 -I line count of ordinary source omits blank and block-comment lines",
        files: { "sys_script/a.js": '/* a\n * b */\ngs.print("x");\n\n/* c */\ngs.print("y");\n' },
        args: ["-I", "sys_script/a.js"],
        expect: { status: 0, stdout: "0\n0\n2\n" },
    }, {
        title: "R28 -I line count of empty source",
        bug: true,
        files: { "sys_script/a.js": "" },
        args: ["-I", "sys_script/a.js"],
        expect: { status: 0, stdout: "0\n0\n0\n" },
    }, {
        title: "R28 -I line count of comment-only source",
        bug: true,
        files: { "sys_script/a.js": "// nothing here\n" },
        args: ["-I", "sys_script/a.js"],
        expect: { status: 0, stdout: "0\n0\n0\n" },
    }, {
        title: "R28 -I line count omits lines with only a // comment, but not trailing comments",
        bug: true,
        files: {
            "sys_script/a.js":
              '// top\ngs.print("http://x");  // trailing\n    // indented\n// next\ngs.print("y");\n',
        },
        args: ["-I", "sys_script/a.js"],
        expect: { status: 0, stdout: "0\n0\n2\n" },
    },
]);

// Every mode must agree about source that can't be parsed.
const UNPARSABLE = {
    "R04 ES2016 syntax in legacy script": "gs.print(2 ** 3);\n",
    "R05 unterminated string": 'gs.print("x);\n',
    "R05 unterminated comment": "/* never ends\n",
    "R05 unfinished expression": "var a = ;\n",
    "R05 mismatched delimiters": "gs.print([1);\n",
};
const MODES = {
    text: { args: [], stdout: [/Parsing error/, ONE_ERROR] },
    html: { args: ["-H"], stdout: [isOneHtmlDoc, /Parsing error/, /1 problem \(1 error,/] },
    integer: { args: ["-I"], stdout: /^1\n0\n\d+\n$/ },
    count: { args: ["-c"], stdout: [/Parsing error/, ONE_ERROR] },
    "strict count": { args: ["-c", "-r"], stdout: [/Parsing error/, ONE_ERROR] },
    stdin: { args: ["-p"], stdout: [/Parsing error/, ONE_ERROR] },
};
const unparsableCases = [];
for (const [title, code] of Object.entries(UNPARSABLE))
    for (const [mode, { args, stdout }] of Object.entries(MODES)) {
        const isPipe = args.includes("-p");
        unparsableCases.push({
            title: `${title}: ${mode}`,
            files: isPipe ? {} : { "sys_script/a.js": code },
            stdin: isPipe ? code : "",
            args: [...args, "-a", "global", "sys_script/a.js"],
            expect: { status: 1, stdout },
        });
    }
defineCases("R06 unparsable source in every mode", unparsableCases);
