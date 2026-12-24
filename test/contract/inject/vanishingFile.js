"use strict";

// Input files named vanish.js exist when snLint looks for them but not when it reads them

const fs = require("fs");
const origReadFileSync = fs.readFileSync;
fs.readFileSync = function(file, ...rest) {
    if (typeof file === "string" && /(^|[\\/])vanish[.]js$/.test(file)) {
        const err = new Error(`ENOENT: no such file or directory, open '${file}'`);
        err.code = "ENOENT";
        throw err;
    }
    return origReadFileSync.call(this, file, ...rest);
};
