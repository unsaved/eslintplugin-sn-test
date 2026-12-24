"use strict";

// Makes comment-stripping, which is part of snLint's preprocessing, throw

const Module = require("module");
const origLoad = Module._load;
Module._load = function(request, ...rest) {
    if (request === "strip-comments")
        return () => { throw new Error("injected preprocessing failure"); };
    return origLoad.call(this, request, ...rest);
};
