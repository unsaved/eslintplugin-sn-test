"use strict";

/**
 * Due to PRB1971520, the platform runs some global scripts in ES5 mode even if their ES12 toggle is
 * on.  Linting those as 'global-es12' would accept code that the platform can't run.
 */

const { DEFAULT_RC, defineCases } = require("../../contractRunner");

const VARIABLE = "SN_LINT_RESTRICT_ES_OVERRIDE";
const RESTRICT = { [VARIABLE]: "1" };
const NEVER_WORKS = ["sys_processor", "sys_atf_step_config.step_execution_generator"];
const FIXED_IN_BRAZIL = ["cert_audit", "sysauto_script", "sys_script_fix"];
const UNAFFECTED = ["sysauto_script.condition", "sys_script_include", "sys_script"];
// So that these cases depend only upon whether the alt is accepted
const LENIENT_RC = {
    ...DEFAULT_RC,
    overrides: [{ files: ["**/*.js"], rules: {
        "no-undef": "off",
        "no-unused-vars": "off",
        "@admc.com/sn/sn-workaround-iife": "off",
        "@admc.com/sn/validate-gliderecord-calls": "off",
    } }],
};
const MODERN = "(function() {\n    let a = 1;\n    a++;\n    return a;\n})();\n";
const LEGACY = "(function() {\n    var a = 1;\n    a++;\n    return a;\n})();\n";

const accepted = { status: 0, stdout: "" };
const rejected = (table, ...patterns) => ({
    status: 254,
    stdout: "",
    stderr: [
        text => text.startsWith("AppErr: "),
        text => text.includes(`table ${table} `),
        /'global-es12'/, /PRB1971520/, /Use alt 'global'/, ...patterns,
    ],
});
const lintCase = (table, alt, env, expect, title, bug) => ({
    title: `${table} ${alt} ${title}`,
    bug,
    env,
    rc: LENIENT_RC,
    files: { [`${table}/a.js`]: alt.endsWith("es12") ? MODERN : LEGACY },
    args: ["-a", alt, `${table}/a.js`],
    expect,
});
const isSilentAboutVariable = text => !text.includes(VARIABLE);

defineCases("Tables where the global ES12 toggle never works", NEVER_WORKS.flatMap(table => [
    lintCase(table, "global-es12", {}, rejected(table, isSilentAboutVariable), "is rejected", true),
    lintCase(table, "global-es12", RESTRICT, rejected(table, isSilentAboutVariable),
      `is rejected with ${VARIABLE}`, true),
]));

defineCases("Tables where the global ES12 toggle works since Brazil", FIXED_IN_BRAZIL.flatMap(
  table => [
      lintCase(table, "global-es12", {}, accepted, "is accepted"),
      lintCase(table, "global-es12", { [VARIABLE]: "" }, accepted,
        `is accepted with empty ${VARIABLE}`),
      lintCase(table, "global-es12", RESTRICT, rejected(table, /SN_LINT_RESTRICT_ES_OVERRIDE/),
        `is rejected with ${VARIABLE}`, true),
  ]));

defineCases("What the ES12 toggle problem does not affect", [
    ...[...NEVER_WORKS, ...FIXED_IN_BRAZIL].flatMap(table =>
        ["global", "scoped-es5", "scoped-es12"].map(alt =>
            lintCase(table, alt, RESTRICT, accepted, `is accepted with ${VARIABLE}`))),
    ...UNAFFECTED.map(table =>
        lintCase(table, "global-es12", RESTRICT, accepted, `is accepted with ${VARIABLE}`)),
]);

defineCases("Other ways to specify the input", [
    {
        title: "code from stdin is rejected too",
        bug: true,
        stdin: LEGACY,
        args: ["-p", "-t", "sys_processor", "-a", "global-es12", "label.js"],
        expect: rejected("sys_processor"),
    }, {
        title: "rejected even if the code would run in ES5 mode",
        bug: true,
        rc: LENIENT_RC,
        files: { "sys_processor/a.js": LEGACY },
        args: ["-a", "global-es12", "sys_processor"],
        expect: rejected("sys_processor"),
    },
]);
