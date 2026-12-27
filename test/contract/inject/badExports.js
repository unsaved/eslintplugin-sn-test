"use strict";

// Makes the plugin's own exports.js provide no table list

const Module = require("module");
const origLoad = Module._load;
Module._load = function(request, ...rest) {
    return request === "./exports" ? { configs: {} } : origLoad.call(this, request, ...rest);
};
