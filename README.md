# eslint-plugin sn Tester

## Description
External tests for ESLint plugin @admc.com/eslint-plugin-sn

## Installation
```
    npm i @admc.com/sn
```

## Setup
```
    npm run setup
```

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
Titles containing `[bug in 3.20.3]` are expected to fail until eslint-plugin-sn 3.21.0.
Set env variable `SN_PLUGIN_DIR` to run these against some other copy of the plugin.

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
To develop tests for eslint-plugin-sn changes that aren't yet published, you can use the npm
link (non-global) link feature, but this has side-effects since the intermediate links is set up
at a shared location on your computer.
Less invasive is to just manually wipe the subdirectory node_modules/@admc.com/eslint-plugin-sn/
and replace it with a symlink (or copy) of the development eslint-plugin-sn project directory.
Be aware that "npm update" will wipe the sym link and replace it with what is found from a
regular module resolution.
