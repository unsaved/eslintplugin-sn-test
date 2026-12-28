# eslint-plugin sn Tester

## Description
External tests for ESLint plugin @admc.com/eslint-plugin-sn

## Installation
```
    npm install
```

## Setup
```
    npm run setup
```
This updates directory `snglobals` from the installed eslint-plugin-sn, and generates a test for
each sample script in the `*scripts` directories.  The number in the directory name is the expected
exit value.  Run it again after adding samples.

## Execute tests
```
    npm test
```

## Contract tests
Tests in `test/contract/` check exit values, stdout and stderr for all output modes and for failure
conditions.  They are included in `npm test`.  To run only these:
```
    npm run test:contract
```
Titles containing `[bug in 3.20.3]` mark the cases that eslint-plugin-sn 3.20.3 fails.  They must
pass with 3.21.0 and later.
Set env variable `SN_PLUGIN_DIR` to run these against some other copy of the plugin.  For example
```
    SN_PLUGIN_DIR=/path/to/eslint-plugin-sn npm run test:contract
```
Each case runs snLint in its own temp directory.  `contractRunner.js` documents how to define cases.
The scripts in `test/contract/inject/` simulate failures, such as a missing module.

## Compare reports to the baseline
The tests check only exit values.  To also reveal changed messages, line numbers or preprocessing:
```
    npm run baseline
```
This compares the installed eslint-plugin-sn (or the copy in `SN_PLUGIN_DIR`) to
`reportBaseline.json`, and exits with 1 if anything differs.  After reviewing intended differences,
or adding samples, save new results with
`npm run baseline:update`.

## Development
There are two ways to test eslint-plugin-sn changes that aren't yet published.

While developing, set `SN_PLUGIN_DIR` to the eslint-plugin-sn project directory, as described above.
That applies to the contract tests and the baseline, but not to the tests of the sample scripts,
which always use the installed plugin.

Before publishing, install the package that would be published, and run all of the tests:
```
    (cd /path/to/eslint-plugin-sn && npm pack --pack-destination /tmp)
    npm install --no-save /tmp/admc.com-eslint-plugin-sn-VERSION.tgz
    npm test
```
This also reveals files that are missing from the package.  To go back to the published version, run
`npm ci`.

Don't use `npm link` or a symlink in `node_modules`.  These test the project directory rather than
the package, and Node.js then finds the plugin's dependencies in the plugin's own project instead of
here.
