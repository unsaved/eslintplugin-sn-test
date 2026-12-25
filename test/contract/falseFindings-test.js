"use strict";

/**
 * Valid scripts for which eslint-plugin-sn 3.20.3 reports findings that its own preprocessing
 * causes, and similar scripts for which it must continue to report real problems
 */

const { defineCases } = require("../../contractRunner");

const FN_EXPRESSION = "(function(a) {\n    a.go();\n})";
const FN = "function(a) {\n    a.go();\n}";
const ARROW = "a => {\n    a.go();\n}";
const toCrLf = text => text.replace(/\n/g, "\r\n");

/**
 * Each item is [title, source, true if 3.20.3 is right]
 */
const defineValidCases = (table, args, items) => defineCases(`No false findings for ${table}`,
  items.map(([title, source, isRightAlready]) => ({
      title,
      bug: !isRightAlready,
      files: { [`${table}/a.js`]: source },
      args: ["-r", ...args, `${table}/a.js`],
      expect: { status: 0, stdout: "" },
  })));

const ARROW_ITEMS = [
    ["arrow function", `${ARROW}\n`, true],
    ["arrow function on one line", "a => { a.go(); }\n", true],
    ["arrow function on one line, then a comment", "a => { a.go(); } // end\n"],
    ["arrow function with comment on the first line", `${ARROW.replace("{", "{ // note")}\n`],
    ["arrow function whose first line ends with }", "a => { const b = {};\n    a.go(b); }\n", true],
    ["arrow function whose first line ends with } but isn't complete",
      "a => { if (a.b) { a.c(); }\n    a.go();\n}\n"],
    ["arrow function with expression of several lines", "(a) => a.go(\n    1\n)\n"],
    ["arrow function after a comment that contains one", `// b => b\n${ARROW}\n`],
];
const FN_ITEMS = [
    ["function", `${FN}\n`, true],
    ["function with CRLF", `${toCrLf(FN)}\r\n`, true],
    ["function with comment on the first line", `${FN.replace("{", "{ // note")}\n`],
    ["function on one line, then a comment", "function(a) { a.go(); } // end\n"],
    ["function after a comment that contains one", `// function(b)\n${FN}\n`],
];

defineValidCases("sys_ux_client_script", [], [
    ["function expression", `${FN_EXPRESSION}\n`, true],
    ["function expression on one line", "(function(a) { a.go(); })\n"],
    ["function expression without final newline", FN_EXPRESSION],
    ["function expression with CRLF", `${toCrLf(FN_EXPRESSION)}\r\n`],
    ["function expression, then a blank line", `${FN_EXPRESSION}\n\n`],
    ["function expression, then a comment", `${FN_EXPRESSION} // end\n`],
    ["function expression, then comment lines", `${FN_EXPRESSION}\n/* a\n b */\n// end })\n`],
    ["function expression with comment on the first line",
      `${FN_EXPRESSION.replace("{", "{ // note")}\n`],
    ["function expression whose first line ends with }",
      "(function(a) { if (a.b) { a.c(); }\n    a.go();\n})\n"],
    ...FN_ITEMS,
    ...ARROW_ITEMS,
]);
defineValidCases("sp_widget.link", [], [...FN_ITEMS, ...ARROW_ITEMS]);
defineValidCases("sp_widget.client_script", ["-L", "(--rule,no-var:0)"], [
    ["function", "function($scope) {\n    var c = this;\n    c.x = $scope.y;\n}\n", true],
    ["function, then a comment without final newline",
      "function($scope) {\n    var c = this;\n    c.x = $scope.y;\n} // end"],
]);
defineValidCases("sysauto_script", ["-a", "global"], [
    ["arrow function without params or braces", "gs.print([1].map(() => 1));\n"],
    ["two arrow functions without params or braces",
      "gs.print([1].map(() => 1).concat([2].map(() => ({ a: 2 }))));\n"],
    ["arrow function without params, assigned", "const f = () => 1;\ngs.print(f());\n"],
    ["arrow function with a space instead of params", "gs.print([1].map(( ) => 1));\n", true],
    ["arrow function with a param", "gs.print([1].map(a => a + 1));\n", true],
]);

const UI_ACTION = "function onClick() {\n    gsftSubmit(null, g_form.getFormElement(), 'x');\n}\n";
defineValidCases("sys_ui_action.script", ["-a", "iso"], [
    ["function", UI_ACTION, true],
    ["function after a line comment", `// function onClick()\n${UI_ACTION}`],
    ["function after a block comment", `/*\n * Handler\n */\n\n${UI_ACTION}`, true],
    ["function after a blank line", `\n${UI_ACTION}`, true],
]);
defineCases("Real findings remain for sys_ui_action.script", [{
    title: "second function that nothing calls, after a comment",
    bug: true,
    files: { "sys_ui_action.script/a.js": `// Handler\n${UI_ACTION}function other() {}\n` },
    args: ["-a", "iso", "sys_ui_action.script/a.js"],
    expect: { status: 1, stdout: [/^ +5:10 +error +'other' is defined but never used/m,
      text => !text.includes("onClick")] },
}, {
    title: "finding in the appended call has the position of the function",
    bug: true,
    files: { "sys_ui_action.script/a.js": `// function Click()\n${
        UI_ACTION.replace("onClick", "Click")}` },
    args: ["-a", "iso", "-L", "(--rule,new-cap:2)", "sys_ui_action.script/a.js"],
    expect: { status: 1, stdout: /^ +2:1 +error .*\[approximate position\] +new-cap$/m },
}]);

defineCases("Real findings remain", [
    ["missing semicolon inside a function expression",
      "(function(a) {\n    a.go()\n})\n", /^ +2:11 +warning +Missing semicolon +semi$/m],
    ["semicolon after a function expression",
      `${FN_EXPRESSION};\n`, /^ +1:1 +error .*single-fn$/m, true],
    ["unused expression inside a function expression",
      "(function(a) {\n    a.b;\n})\n", /^ +2:5 +error .*no-unused-expressions$/m],
    ["unused expression inside an arrow function",
      "a => {\n    a.b;\n}\n", /^ +2:5 +error .*no-unused-expressions$/m],
    ["unused expression inside a function",
      "function(a) {\n    a.b;\n}\n", /^ +2:5 +error .*no-unused-expressions$/m],
].map(([title, source, stdout, bug]) => ({
    title,
    bug,
    files: { "sys_ux_client_script/a.js": source },
    args: ["-r", "sys_ux_client_script/a.js"],
    expect: { status: 1, stdout: [stdout, /✖ 1 problem /] },
})));
