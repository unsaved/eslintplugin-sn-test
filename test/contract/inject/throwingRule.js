"use strict";

// Replaces rule no-gs-now with one that throws while linting

const Module = require("module");
const origLoad = Module._load;
Module._load = function(request, ...rest) {
    if (!/[\\/]rules[\\/]no-gs-now([.]js)?$/.test(request))
        return origLoad.call(this, request, ...rest);
    return {
        meta: { type: "problem", schema: [], messages: {} },
        create: () => ({ Program: () => { throw new Error("injected rule failure"); } }),
    };
};
