"use strict";
/* global describe, it */

/**
 * Checks that reports give positions and file names of the user's source, not of the preprocessed
 * code.  Every case runs twice, to check both the text and the HTML report.
 *
 * Each expected finding is [position, rule, source text at that position].  Positions here are
 * counted by hand from the sample.  NEVER get them from snLint output.  The source text protects
 * against counting mistakes, because it must be present in the sample at that position.
 * Rule "none" is for syntax errors and other findings that ESLint makes without a rule.
 * Prefix "~" to the position means that the report must say that the position is approximate.
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { BUG_TAG, PLUGIN_DIR, Workspace, checkResult, execute, isOneHtmlDoc } =
  require("../../contractRunner");

const APPROXIMATE_NOTE = "[approximate position]";
const BOM = "\ufeff";
const withRule = name => ["-L", `(--rule,${name}:2)`];

const plainRule = ruleId => ruleId.replace("@admc.com/sn/", "");
const formatFinding = (position, message, ruleId) =>
    `${message.includes(APPROXIMATE_NOTE) ? "~" : ""}${position} ${plainRule(ruleId) || "none"}`;
const decodeHtml = html => html.replace(/&lt;/g, "<").replace(/&gt;/g, ">").
  replace(/&quot;/g, '"').
  replace(/&#(\d+);/g, (_dummy, code) => String.fromCharCode(code)).replace(/&amp;/g, "&");

/**
 * @returns Array of { name, findings }, one for each file reported
 */
function parseTextReport(text) {
    const files = [];
    for (const line of text.split("\n")) {
        const ex = /^ +(\d+:\d+) +(?:error|warning) +(.*?)(?: {2,}(\S+))?$/.exec(line);
        if (ex)
            files.at(-1).findings.push(formatFinding(ex[1], ex[2], ex[3] || ""));
        else if (/^\S/.test(line) && !/^✖|^Generated code:|^\d+: |^=+$/.test(line))
            files.push({ name: line.replace(/^=+/, ""), findings: [] });
    }
    return files.filter(file => file.findings.length > 0);
}

function parseHtmlReport(html) {
    const files = [];
    const rowPat = new RegExp("<th colspan=\"4\">\\s*\\[\\+\\] (.*)\\n|<td>(\\d+:\\d+)</td>\\s*"
      + "<td class=\"clr-\\d\">\\w+</td>\\s*<td>(.*)</td>\\s*<td>\\s*<a [^>]*>(.*)</a>", "g");
    for (const [, name, position, message, ruleId] of html.matchAll(rowPat))
        if (name === undefined)
            files.at(-1).findings.push(formatFinding(position, decodeHtml(message), ruleId));
        else
            files.push({ name: decodeHtml(name), findings: [] });
    return files;
}

function checkSampleText(source, [position, , sourceText]) {
    const [lineNum, colNum] = position.replace("~", "").split(":").map(Number);
    const lines = source.replace(BOM, "").split(/\r?\n/);
    assert.ok(lines[lineNum - 1].slice(colNum - 1).startsWith(sourceText),
      `Mistake in test: '${sourceText}' is not at ${position} of the sample`);
}

const byPosition = (a, b) => a.localeCompare(b, "en", { numeric: true });

/**
 * @param source  Content of input file 'file'
 * @param findings  All of the findings expected
 * @param name  If set, then the file name expected in the report
 */
async function runCase({ file, source, args = [], stdin, findings, name, status = 1 }, isHtml) {
    for (const finding of findings) checkSampleText(source, finding);
    const workspace = new Workspace({ files: stdin ? {} : { [file]: source } });
    try {
        const result = await workspace.snLint([...isHtml ? ["-H"] : [], ...args, file],
          { stdin: stdin ? source : undefined });
        checkResult(result, { status, stdout: isHtml ? isOneHtmlDoc : undefined });
        const files = (isHtml ? parseHtmlReport : parseTextReport)(result.stdout);
        assert.strictEqual(files.length, 1, result.stdout.slice(0, 1500));
        assert.deepStrictEqual(files[0].findings.sort(byPosition),
          findings.map(([position, rule]) => `${position} ${rule}`).sort(byPosition),
          result.stdout.slice(0, 1500));
        if (name) assert.strictEqual(files[0].name, name);
        if (!stdin) assert.strictEqual(workspace.read(file), source, "Source was modified");
    } finally {
        workspace.remove();
    }
}

function defineCoordinateCases(suiteTitle, cases) {
    describe(suiteTitle, () => {
        for (const testCase of cases)
            for (const format of ["text", "HTML"])
                it(`${testCase.title}, ${format}${testCase.bug ? ` ${BUG_TAG}` : ""}`,
                  () => runCase(testCase, format === "HTML"));
    });
}

const SI = "sys_script_include/Testing.js";
const SI_MODERN = ["-a", "scoped-es12"];
const UX = "sys_ux_client_script/a.js";
// Preprocessing causes a false 'semi' warning for some function expressions
const NO_SEMI = ["-L", "(--rule,semi:0)"];
const LINK = "sp_widget.link/a.js";
const WIDGET = "sp_widget.client_script/a.js";
const JOB = "sysauto_script/a.js";
const LEGACY = ["-a", "global"];
const PATTERN = "sa_pattern/a.txt";

defineCoordinateCases("Positions in code that is not preprocessed", [
    {
        title: "C01 modern server script",
        file: "background/a.js",
        args: SI_MODERN,
        source: "(() => { bogus1();\n    const x = `a\n`; bogus2(x);\n})();\n",
        findings: [["1:10", "no-undef", "bogus1"], ["3:4", "no-undef", "bogus2"]],
    }, {
        title: "C01 legacy server script with nothing to rewrite",
        file: JOB,
        args: LEGACY,
        source: "var x = 1; bogus1(x);\n  bogus2();\n",
        findings: [["1:12", "no-undef", "bogus1"], ["2:3", "no-undef", "bogus2"]],
    },
]);

defineCoordinateCases("Positions around inserted comment directives", [
    {
        title: "C02 Script Include class, before and after the insertion",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "bogus1(); class Testing { static a() { return bogus2; } }\n",
        findings: [["1:1", "no-undef", "bogus1"], ["1:47", "no-undef", "bogus2"]],
    }, {
        title: "C02 Script Include class with 'extends'",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "class Testing extends Bogus1 { static a() { return bogus2; } }\n",
        findings: [["1:23", "no-undef", "Bogus1"], ["1:52", "no-undef", "bogus2"]],
    }, {
        title: "C02 Script Include object",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "const Testing = { a: bogus1 };\n",
        findings: [["1:22", "no-undef", "bogus1"]],
    }, {
        title: "C02 Script Include function",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "function Testing(a) { return a + bogus1; }\n",
        findings: [["1:34", "no-undef", "bogus1"]],
    }, {
        title: "C02 client script",
        bug: true,
        file: "sys_script_client/a.js",
        args: ["-a", "iso"],
        source: "function onLoad() { bogus1(); }\n",
        findings: [["1:21", "no-undef", "bogus1"]],
    }, {
        title: "C03 lines after a Script Include insertion",
        file: SI,
        args: SI_MODERN,
        source: "class Testing {\n    static a() { return bogus1; }\n}\nbogus2();\n",
        findings: [["2:25", "no-undef", "bogus1"], ["4:1", "no-undef", "bogus2"]],
    }, {
        title: "C03 lines after a client script insertion",
        file: "sys_script_client/a.js",
        args: ["-a", "iso"],
        source: "function onLoad() {\n    bogus1();\n}\n",
        findings: [["2:5", "no-undef", "bogus1"]],
    },
]);

defineCoordinateCases("Positions in wrapped client functions", [
    {
        title: "C04 widget client script",
        bug: true,
        file: WIDGET,
        source: "function($scope) { bogus1($scope);\n    bogus2();\n}\n",
        findings: [["1:20", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
    }, {
        title: "C04 widget client script, with a space that preprocessing removes",
        bug: true,
        file: WIDGET,
        source: "function ($scope) { bogus1($scope);\n    bogus2();\n}\n",
        findings: [["1:21", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
    },
    ...[UX, LINK].flatMap(file => [
        {
            title: `C04 ${path.dirname(file)} incomplete function`,
            bug: true,
            file,
            source: "function(a) { bogus1(a);\n    bogus2();\n}\n",
            findings: [["1:15", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
        }, {
            title: `C04 ${path.dirname(file)} arrow function`,
            bug: true,
            file,
            source: "a => { bogus1(a);\n    bogus2();\n}\n",
            findings: [["1:8", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
        }, {
            title: `C04 ${path.dirname(file)} arrow function on one line`,
            file,
            source: "a => { bogus1(a); }\n",
            findings: [["1:8", "no-undef", "bogus1"]],
        },
    ]), {
        title: "C04 sys_ux_client_script function expression on one line",
        bug: true,
        file: UX,
        args: NO_SEMI,
        source: "(function(a) { bogus1(a); })\n",
        findings: [["1:16", "no-undef", "bogus1"]],
    }, {
        title: "C04 sys_ux_client_script function expression",
        file: UX,
        source: "(function(a) { bogus1(a);\n    bogus2();\n})\n",
        findings: [["1:16", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
    }, {
        title: "C04 sys_ux_client_script function expression without final newline",
        bug: true,
        file: UX,
        args: NO_SEMI,
        source: "(function(a) { bogus1(a);\n    bogus2();\n})",
        findings: [["1:16", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
    }, {
        title: "C04 client UI Action, with a function call appended",
        file: "sys_ui_action.script/a.js",
        args: ["-a", "iso"],
        source: "function onClick() { bogus1();\n    bogus2();\n}\n",
        findings: [["1:22", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
    },
]);

defineCoordinateCases("Positions in legacy code with ES6 features", [
    {
        title: "C14 after 'const'",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "const a = 1; const b = 2; bogus1(a, b);\n  bogus2();\n",
        findings: [["1:27", "no-undef", "bogus1"], ["2:3", "no-undef", "bogus2"]],
    }, {
        title: "C14 after a template literal of one line",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "gs.print(`x`); bogus1();\n",
        findings: [["1:16", "no-undef", "bogus1"]],
    }, {
        title: "C14 after a template literal of several lines",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "gs.print(`x\ny\n  z`); bogus1();\nbogus2();\n",
        findings: [["3:8", "no-undef", "bogus1"], ["4:1", "no-undef", "bogus2"]],
    }, {
        title: "C14 inside and after an arrow function with braces",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "[1].forEach(v => { bogus1(v); }); bogus2();\n",
        findings: [["1:20", "no-undef", "bogus1"], ["1:35", "no-undef", "bogus2"]],
    }, {
        title: "C14 inside and after an arrow function with parentheses and braces",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "[1].forEach((v, i) => { bogus1(v, i); }); bogus2();\n",
        findings: [["1:25", "no-undef", "bogus1"], ["1:43", "no-undef", "bogus2"]],
    }, {
        title: "C14 inside and after an arrow function without braces",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "[1].map(v => bogus1(v)); bogus2();\n",
        findings: [["1:14", "no-undef", "bogus1"], ["1:26", "no-undef", "bogus2"]],
    }, {
        title: "C14 inside and after an arrow function body on the next line",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "[1].map(v =>\n    bogus1(v)); bogus2();\n  bogus3();\n",
        findings: [["2:5", "no-undef", "bogus1"], ["2:17", "no-undef", "bogus2"],
          ["3:3", "no-undef", "bogus3"]],
    }, {
        title: "C04 legacy Script Include with an insertion and ES6 features",
        bug: true,
        file: SI,
        args: LEGACY,
        source: "const Testing = [`a\nb`].map(v => bogus1(v)); bogus2();\nbogus3();\n",
        findings: [["2:14", "no-undef", "bogus1"], ["2:26", "no-undef", "bogus2"],
          ["3:1", "no-undef", "bogus3"]],
    },
]);

defineCoordinateCases("Positions of syntax errors", [
    {
        title: "C08 syntax error after an insertion",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "class Testing { static a() { return 1 +; } }\n",
        findings: [["1:40", "none", ";"]],
    }, {
        title: "C08 syntax that the ES level doesn't allow, after a rewrite",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "const a = 1; gs.print(a ** 2);\n",
        findings: [["1:26", "none", "* 2"]],
    }, {
        title: "C05 unexpected end of file after an insertion on the last line",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "class Testing { static a() {",
        findings: [["1:29", "none", ""]],
    }, {
        title: "C05 unexpected end of file where code was appended",
        bug: true,
        file: "sys_ui_action.script/a.js",
        args: ["-a", "iso"],
        source: "function onClick() {\n    gsftSubmit();\n",
        findings: [["3:1", "none", ""]],
    },
]);

defineCoordinateCases("Positions of findings in generated code", [
    {
        title: "C09 inserted comment directive",
        bug: true,
        file: SI,
        args: [...SI_MODERN, "-L", "(--report-unused-disable-directives)"],
        source: "\nclass Testing { static a() { return 1; } }\n",
        findings: [["~2:1", "none", "class Testing"], ["~2:1", "none", "class Testing"]],
    }, {
        title: "C09 inserted assignment",
        bug: true,
        file: WIDGET,
        args: withRule("space-infix-ops"),
        source: "\nfunction($scope) { $scope.x = 1; }\n",
        // The first is for the entire statement, which starts exactly where text is inserted
        findings: [["2:1", "controller-fn", "function("],
          ["~2:1", "space-infix-ops", "function("]],
    }, {
        title: "C09 appended function call",
        bug: true,
        file: "sys_ui_action.script/a.js",
        args: ["-a", "iso", ...withRule("new-cap")],
        source: "\nfunction Click() { gsftSubmit(); }\n",
        findings: [["~2:1", "new-cap", "function Click"]],
    }, {
        title: "C09 parentheses around a rewritten template literal",
        bug: true,
        file: JOB,
        args: [...LEGACY, ...withRule("no-extra-parens")],
        source: "const a = 1; gs.print((`x\n`), a);\n",
        findings: [["1:23", "no-extra-parens", "(`x"]],
    }, {
        title: "C09 template literal, which was formerly replaced",
        bug: true,
        file: JOB,
        args: [...LEGACY, "-L", "(--rule,quotes:[2,single])"],
        source: "const a = 1; gs.print(`x`, a);\n",
        findings: [["1:23", "quotes", "`x`"]],
    }, {
        title: "C09 arrow function, which was formerly replaced",
        bug: true,
        file: JOB,
        args: [...LEGACY, "-L", "(--rule,arrow-parens:[2,always])"],
        source: "const a = 1; [a].forEach(v => { gs.print(v); });\n",
        findings: [["1:26", "arrow-parens", "v =>"]],
    },
]);

defineCoordinateCases("Positions with special characters", [
    {
        title: "C06 CRLF after an insertion",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "class Testing { static a() { return bogus1; }\r\n"
          + "    static b() { return bogus2; }\r\n}\r\n",
        findings: [["1:37", "no-undef", "bogus1"], ["2:25", "no-undef", "bogus2"]],
    }, {
        title: "C06 CRLF with rewritten syntax",
        bug: true,
        file: JOB,
        args: LEGACY,
        source: "const a = `x\r\ny`; bogus1(a);\r\n[a].map(v =>\r\n  bogus2(v)); bogus3();\r\n",
        findings: [["2:5", "no-undef", "bogus1"], ["4:3", "no-undef", "bogus2"],
          ["4:15", "no-undef", "bogus3"]],
    }, {
        title: "C06 no final newline",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "class Testing { static a() { return bogus1; } }",
        findings: [["1:37", "no-undef", "bogus1"]],
    }, {
        title: "C07 astral characters count as two columns",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: "class Testing { static a() { return ['😀', bogus1]; } }\n",
        findings: [["1:44", "no-undef", "bogus1"]],
    }, {
        title: "C07 tabs count as one column",
        bug: true,
        file: SI,
        args: [...SI_MODERN, "-L", "(--rule,no-tabs:0,--rule,no-mixed-spaces-and-tabs:0)"],
        source: "class Testing {\tstatic a() {\treturn bogus1; } }\n",
        findings: [["1:37", "no-undef", "bogus1"]],
    }, {
        title: "C07 BOM doesn't count as a column",
        bug: true,
        file: SI,
        args: SI_MODERN,
        source: `${BOM}class Testing { static a() { return bogus1; } }\n`,
        findings: [["1:37", "no-undef", "bogus1"]],
    }, {
        title: "C07 BOM where text is inserted before the first character",
        bug: true,
        file: UX,
        source: `${BOM}a => { bogus1(a);\n    bogus2();\n}\n`,
        findings: [["1:8", "no-undef", "bogus1"], ["2:5", "no-undef", "bogus2"]],
    },
]);

const PATTERN_SOURCE = `pattern {
\tname = "First step"
\teval {"javascript: var a = \\"x\\"; bogus1(a);
\tbogus2();"}
\tname = "Second"
\teval {"javascript: bogus3();"}
}
`;
defineCoordinateCases("Positions in sa_pattern files", [
    {
        title: "C14 code blocks",
        bug: true,
        file: PATTERN,
        source: PATTERN_SOURCE,
        findings: [["3:36", "no-undef", "bogus1"], ["4:2", "no-undef", "bogus2"],
          ["6:21", "no-undef", "bogus3"]],
        name: path.normalize("sa_pattern/all/a.js"),
    },
]);

const NAME_SOURCE = "bogus1();\n";
const NAME_FINDINGS = [["1:1", "no-undef", "bogus1"]];
// Reports must show the pseudopath, because users need to see the table and alt
defineCoordinateCases("Names in reports", [
    ["default alt", "sys_script/a.js", "sys_script/global/a.js"],
    ["explicit table and alt", "fm/si.d/a.js", "sys_script/scoped-es12/a.js",
      ["-t", "sys_script", "-a", "scoped-es12"]],
    ["name with spaces", "my dir/sys_script/a b.js", "sys_script/global/a b.js"],
    ["name that HTML must escape", "sys_script/a & b.js", "sys_script/global/a & b.js"],
    ["leading ./", "./sys_script/a.js", "sys_script/global/a.js"],
    ["-p label", "no/such/sys_script/label.js", "sys_script/global/label.js", ["-p"], true],
    ["-p label for a MID script", "label.js", "ecc_agent_script_include/all/label.js",
      ["-p", "-t", "ecc_agent_script_include"], true],
].map(([title, file, name, args, stdin]) => ({
    title: `C10 ${title}`,
    file,
    args,
    stdin,
    source: NAME_SOURCE,
    findings: NAME_FINDINGS,
    name: path.normalize(name),
})));

describe("Names in HTML reports without findings", () => {
    for (const [title, file, name, args = [], stdin = false] of [
        ["file", "x/sys_script/a.js", "sys_script/global/a.js"],
        ["-p label", "label.js", "sys_script/scoped-es12/label.js",
          ["-p", "-t", "sys_script", "-a", "scoped-es12"], true],
    ]) it(`C10 ${title}`, () => runCase({
        file, args, stdin, source: 'gs.nil("x");\n', findings: [], status: 0,
        name: path.normalize(name),
    }, true));
});

describe("Reports of several files", () => {
    const withWorkspace = async (files, callback) => {
        const workspace = new Workspace({ files });
        try {
            await callback(workspace);
        } finally {
            workspace.remove();
        }
    };
    // The length of the insertion differs between these, and the last has none
    const FILES = {
        "x/sys_script_include/Testing.js": "class Testing { static a() { return bogus1; } }\n",
        "y/sys_script_include/Testing.js": "\nclass Testing { static bb() { return bogus1; } }\n",
        "z/sys_script_include/Other.js": "bogus1();\n",
    };
    const EXPECTED = [
        ["Testing.js", "1:37 no-undef"],
        ["Testing.js", "2:38 no-undef"],
        ["Other.js", "1:1 no-undef"],
    ].map(([baseName, finding]) => ({
        name: path.join("sys_script_include/scoped-es12", baseName),
        findings: [finding],
    }));

    it(`C12 each has its own name and positions ${BUG_TAG}`, () =>
        withWorkspace(FILES, async workspace => {
            const result = await workspace.snLint([...SI_MODERN, "-c", ...Object.keys(FILES)]);
            checkResult(result, { status: 3 });
            assert.deepStrictEqual(parseTextReport(result.stdout), EXPECTED);
        }));

    it("C12 -I totals are not affected", () =>
        withWorkspace(FILES, async workspace => checkResult(
          await workspace.snLint([...SI_MODERN, "-I", ...Object.keys(FILES)]),
          { status: 3, stdout: "3\n0\n3\n" })));

    it("C10 an absolute path", () =>
        withWorkspace(FILES, async workspace => {
            const file = workspace.path("z/sys_script_include/Other.js");
            const { stdout } = await workspace.snLint([...SI_MODERN, file]);
            assert.deepStrictEqual(parseTextReport(stdout), [EXPECTED[2]]);
        }));

    it(`C11 merged HTML has every name and position ${BUG_TAG}`, () =>
        withWorkspace(FILES, async workspace => {
            const htmlFiles = await Promise.all(Object.keys(FILES).map(async (file, i) => {
                const { stdout } = await workspace.snLint([...SI_MODERN, "-H", file]);
                fs.writeFileSync(workspace.path(`${i}.html`), stdout);
                return `${i}.html`;
            }));
            const { status, stdout } = await execute(process.execPath,
              [path.join(PLUGIN_DIR, "mergeEslintHtml.js"), ...htmlFiles], { cwd: workspace.dir });
            assert.strictEqual(status, 0);
            assert.ok(isOneHtmlDoc(stdout));
            assert.deepStrictEqual(parseHtmlReport(stdout), EXPECTED);
        }));

    it(`C14 generated code listing for sa_pattern has the original line numbers ${BUG_TAG}`, () =>
        withWorkspace({ [PATTERN]: PATTERN_SOURCE }, async workspace => {
            const { stdout } = await workspace.snLint([PATTERN]);
            assert.match(stdout, /^3: +var a = "x"; bogus1\(a\);$/m);
            assert.match(stdout, /^4: +bogus2\(\);$/m);
            assert.match(stdout, /^6: +bogus3\(\);$/m);
        }));

    it(`C14 generated code listing in HTML shows special characters ${BUG_TAG}`, () =>
        withWorkspace({ [PATTERN]: PATTERN_SOURCE.replace("bogus3()", "bogus3('</pre><b>&lt;')") },
          async workspace => {
              const { stdout } = await workspace.snLint(["-H", PATTERN]);
              assert.ok(isOneHtmlDoc(stdout));
              assert.match(stdout, /^6: +bogus3\('&lt;\/pre&gt;&lt;b&gt;&amp;lt;'\);$/m);
          }));

    it(`does not advertise the --fix switch, which snLint does not have ${BUG_TAG}`, () =>
        withWorkspace({ [SI]: "class Testing { static a() { return 1 } }\n" }, async workspace => {
            const { stdout } = await workspace.snLint([...SI_MODERN, SI]);
            assert.match(stdout, /1:38 +warning +Missing semicolon +semi/);
            assert.ok(!stdout.includes("--fix"), stdout);
        }));

    it("C10 debug output still gives the path that selects the configuration", () =>
        withWorkspace(FILES, async workspace => {
            const { stdout, stderr } =
              await workspace.snLint([...SI_MODERN, "-d", "x/sys_script_include/Testing.js"]);
            assert.match(stdout + stderr, /pseudoPath: sys_script_include\/scoped-es12\/Testing/);
        }));
});
