"use strict";
/* global describe, it */

const { DEFAULT_RC, PLUGIN_VERSION, Workspace, checkResult, defineCases, isOneHtmlDoc } =
  require("../../contractRunner");

const MAX_COUNT = 250;
const RC = { ...DEFAULT_RC, rules: { "no-eval": "error" } };
const findings = count => 'eval("1");\n'.repeat(count);
const cases = [];

for (const count of [249, 250, 251, 254, 255, 256, 257, 512])
    cases.push({
        title: `R15 -c with ${count} findings`,
        bug: count > MAX_COUNT,
        rc: RC,
        files: { "sys_script/a.js": findings(count) },
        args: ["-c", "sys_script/a.js"],
        expect: {
            status: Math.min(count, MAX_COUNT),
            stdout: new RegExp(`✖ ${count} problems \\(${count} errors, 0 warnings\\)`),
        },
    });
cases.push({
    title: "R15 -c -I gives exact totals above the exit value limit",
    bug: true,
    rc: RC,
    files: { "sys_script/a.js": findings(200), "sys_script/b.js": findings(100) },
    args: ["-c", "-I", "sys_script"],
    expect: { status: MAX_COUNT, stdout: "300\n0\n300\n" },
}, {
    title: "R15 -p with 256 findings",
    bug: true,
    rc: RC,
    stdin: findings(256),
    args: ["-p", "sys_script/a.js"],
    expect: { status: MAX_COUNT, stdout: /256 problems/ },
}, {
    title: "R15 -c -r counts 256 warnings",
    bug: true,
    files: { "sys_script/a.js": findings(256) },
    args: ["-c", "-r", "sys_script/a.js"],
    expect: { status: MAX_COUNT, stdout: /256 problems \(0 errors, 256 warnings\)/ },
}, {
    title: "R15 -c counts warnings that --max-warnings rejects",
    bug: true,
    files: { "sys_script/a.js": findings(3) },
    args: ["-c", "-L", "(--max-warnings,2)", "sys_script/a.js"],
    expect: { status: 3, stdout: /0 errors, 3 warnings/ },
}, {
    title: "R15 -c doesn't count warnings that --max-warnings allows",
    files: { "sys_script/a.js": findings(3) },
    args: ["-c", "-L", "(--max-warnings,3)", "sys_script/a.js"],
    expect: { status: 0, stdout: /0 errors, 3 warnings/ },
}, {
    title: "R15 256 findings in one file without -c",
    rc: RC,
    files: { "sys_script/a.js": findings(256) },
    args: ["sys_script/a.js"],
    expect: { status: 1, stdout: /256 problems/ },
}, {
    title: "R17 large piped report is complete",
    bug: true,
    rc: RC,
    files: { "sys_script/a.js": findings(5000) },
    args: ["sys_script/a.js"],
    expect: { status: 1, stdout: [/ 5000:1 /, /✖ 5000 problems \(5000 errors, 0 warnings\)\n/] },
}, {
    title: "R17 large piped HTML report is complete",
    bug: true,
    rc: RC,
    files: { "sys_script/a.js": findings(5000) },
    args: ["-H", "sys_script/a.js"],
    expect: { status: 1, stdout: [isOneHtmlDoc, /5000 problems/] },
}, {
    title: "R17 -I prints only three numbers",
    files: { "sys_script/a.js": 'gs.print(gs.now());\neval("1");\n' },
    args: ["-I", "sys_script/a.js"],
    expect: { status: 1, stdout: "1\n1\n2\n" },
});
defineCases("Counts", cases);

describe("Failed-file count", () => {
    // Older versions start a process for each file, so this would take minutes
    const isTooSlow = /^3\.([0-9]|1\d|20)\./.test(PLUGIN_VERSION);
    (isTooSlow ? it.skip : it)("R15 256 rejected files", async () => {
        const files = {};
        for (let i = 0; i < 256; i++) files[`sys_script/f${i}.js`] = "var = 1;\n";
        const workspace = new Workspace({ files });
        try {
            checkResult(await workspace.snLint(["-I", "sys_script"]),
              { status: MAX_COUNT, stdout: "256\n0\n256\n" });
        } finally {
            workspace.remove();
        }
    });
});
