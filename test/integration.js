const path = require("path");
const { tests } = require("@iobroker/testing");

// Run integration tests - See https://github.com/ioBroker/testing for a detailed explanation and further options
// The controller's dev build does not initialize a fresh test installation.
tests.integration(path.join(__dirname, ".."), { controllerVersion: "7.2.2" });
