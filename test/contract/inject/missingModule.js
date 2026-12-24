"use strict";

// Makes the module named by env variable MISSING_MODULE appear to not be installed

const Module = require("module");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function(request, ...rest) {
    if (request === process.env.MISSING_MODULE) {
        const err = new Error(`Cannot find module '${request}'`);
        err.code = "MODULE_NOT_FOUND";
        throw err;
    }
    return origResolve.call(this, request, ...rest);
};
