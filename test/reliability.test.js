"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const core = require.resolve("@iobroker/adapter-core");
class FakeAdapter extends EventEmitter {
    constructor() {
        super();
        this.config = { interval: 5, useApp: true };
        this.states = {};
        this.log = { info() {}, warn() {}, error() {}, debug() {} };
    }
    setState(k, v) { this.states[k] = v; }
    setObjectNotExists() {}
    async setObjectNotExistsAsync() {}
    subscribeStates() {}
}
require.cache[core] = { exports: { Adapter: FakeAdapter }, loaded: true };
const create = require("../main.js");
function fixture(t) {
    const a = create();
    a.sleep = async () => {};
    a.requestClient = async () => { throw Error("Unexpected request"); };
    a.json2iob = { parse() {} };
    t.after(() => a.onUnload(() => {}));
    return a;
}
function forbidden(retry) {
    return { response: { status: 403, headers: { "retry-after": retry } } };
}

test("403 at +12s moves next cycle to +312s, not +600s", async t => {
    t.mock.timers.enable({ apis:["Date","setTimeout"], now: 1000000 });
    const a = fixture(t);
    const calls = [];
    a.openWeb = async () => true;
    a.getStatus = async () => { calls.push("web"); a.health("web",true); };
    a.loginApp = async () => true;
    a.getAppDevices = async () => {};
    a.getAppStatus = async () => {
        calls.push("app");
        t.mock.timers.tick(12000);
        a.handle403(forbidden());
    };
    await a.poll.run();
    assert.deepEqual(calls, ["web","app"]);
    assert.equal(a.states["info.connection"], false);
    await a.poll.run();
    t.mock.timers.tick(299999);
    assert.equal(calls.length, 2);
    t.mock.timers.tick(1);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ["web","app","web","app"]);
});

test("longer Retry-After wins and unload cancels polling", async t => {
    const a = fixture(t);
    const now = Date.now();
    a.handle403(forbidden("900"));
    assert.ok(a.blockedUntil >= now + 900000);
    await a.poll.run();
    a.poll.stop();
    assert.equal(a.poll.stopped,true);
});

test("concurrent refreshes cannot overlap and app disabled stays off", async t => {
    const a = fixture(t);
    a.webReady = true; a.config.useApp = false;
    let count = 0;
    a.getStatus = async () => { count++; };
    a.loginApp = async () => assert.fail();
    await Promise.all([a.poll.run(), a.poll.run()]);
    assert.equal(count,1);
});

test("parallel login requests share one attempt", async t => {
    const a = fixture(t);
    let count = 0;
    a.doLoginApp = async () => { count++; return true; };
    await Promise.all([a.loginApp(), a.loginApp()]);
    assert.equal(count,1);
    assert.equal(a.jobs.size,0);
});

test("401 allows only one login retry", async t => {
    const a = fixture(t);
    let attempts = 0, logins = 0;
    a.requestClient = async () => { attempts++; throw {response:{status:401}}; };
    a.doLoginApp = async () => { logins++; return true; };
    assert.equal(await a.apiRequest("https://example.invalid/read"), null);
    assert.equal(logins,1);
    assert.equal(attempts,2);
});

test("empty web session logs in once and reads again in same cycle", async t => {
    const a = fixture(t);
    let reads = 0, logins = 0;
    a.openWeb = async () => { logins++; return true; };
    a.requestClient = async () => ({ data: ++reads === 1 ? "<html></html>" :
        '<div class="DeviceInfo">Test</div><div class="simpleDataIconCell"></div><div>Vorlauf</div><div>29,8 °C</div>' });
    await a.getStatus();
    assert.equal(logins,1);
    assert.equal(a.states["Test.Vorlauf"],29.8);
    assert.equal(a.states["info.webConnected"],true);
    assert.ok(a.states["info.webLastSuccess"] > 0);
});

test("failed refresh cannot mark cached app data fresh", async t => {
    const a = fixture(t);
    a.deviceArray = [{ID:1, Modules:[{Name:"WE", parameters:[{ParameterID:2}]}]}];
    a.getDeviceStatus = a.getStatistics = async () => {};
    const calls = [];
    a.apiRequest = async url => { calls.push(url); return null; };
    await a.getAppStatus();
    assert.equal(calls.length,1);
    assert.equal(a.lastRead.app,0);
});

test("actual data sets health independently, missing data preserves last success", async t => {
    const a = fixture(t);
    a.deviceArray = [{ID:1, Modules:[{Name:"WE",parameters:[{ParameterID:2}]}]}];
    a.getDeviceStatus = a.getStatistics = async () => {};
    a.apiRequest = async () => ({data:{ Modules:[{Values:[{ParameterID:2,NumericValue:0}]}]}});
    await a.getAppStatus();
    a.health("web",false);
    assert.equal(a.states["info.connection"],true);
    const last = a.states["info.appLastSuccess"];
    assert.ok(last > 0);
    await a.poll.read("app", async () => {});
    assert.equal(a.states["info.connection"],false);
    assert.equal(a.states["info.appLastSuccess"],last);
});

test("schedules default off and optional reads are bounded per device", async t => {
    const a = fixture(t);
    let calls = 0;
    a.getCircuitTimes = async () => { calls++; };
    await a.poll.schedules({ID:1});
    assert.equal(calls,0);
    a.config.scheduleMinutes = 60;
    await a.poll.schedules({ID:1});
    await a.poll.schedules({ID:1});
    await a.poll.schedules({ID:2});
    assert.equal(calls,2);
});

test("persistent 401 stops the entire app pass and recovers on next poll", async t => {
    const a = fixture(t);
    a.webReady = a.appReady = true;
    a.getStatus = async () => a.health("web",true);
    a.deviceArray = [{ ID:1, Modules:[{Name:"WE",parameters:[{ParameterID:2}]}] }];
    let attempts = 0, logins = 0;
    a.doLoginApp = async () => { logins++; return true; };
    a.requestClient = async () => { attempts++; throw {response:{status:401}}; };
    await a.poll.run();
    assert.equal(logins,1);
    assert.equal(attempts,2);
    assert.equal(a.states["info.appConnected"],false);
    assert.equal(a.states["info.webConnected"],true);
    a.getStatistics = async () => {};
    a.requestClient = async () => ({data:{ Modules:[{ Values:[{NumericValue:23}] }] }});
    await a.poll.run();
    assert.equal(a.states["info.appConnected"],true);
});

test("periodic reads wait for web and the stagger delay before app", async t => {
    const a = fixture(t);
    a.webReady = a.appReady = true;
    const steps = [];
    a.sleep = async ms => steps.push(ms);
    a.getStatus = async () => { await Promise.resolve(); steps.push("web"); };
    a.getAppDevices = async () => {};
    a.getAppStatus = async () => steps.push("app");
    await a.poll.run();
    assert.deepEqual(steps,["web",2000,"app"]);
});

test("rejected schedule write is never replayed", async t => {
    const a = fixture(t);
    let writes = 0;
    a.requestClient = async () => { writes++; throw {response:{status:401}}; };
    assert.equal(await a.apiRequest("https://example.invalid/app/CircuitTimes/Write",{}),null);
    assert.equal(writes,1);
});

test("portal login alone cannot set connection true", async t => {
    const a = fixture(t);
    a.requestClient = async () => ({data:"ctl00_btnLogout"});
    assert.equal(await a.login(),true);
    assert.notEqual(a.states["info.connection"],true);
});

test("status without data after a retry cannot recurse", async t => {
    const a = fixture(t);
    let calls = 0;
    a.requestClient = async () => { calls++; return {data:"<html></html>"}; };
    a.openWeb = async () => true;
    await a.getStatus();
    assert.equal(calls,2);
    assert.equal(a.webReady,false);
});

test("controller sets connected before ready without overwriting source health", t => {
    const a = fixture(t);
    a.connected = true;
    a.health("web", false);
    a.health("app", true);
    assert.equal(a.states["info.connection"], true);
    a.health("app", false);
    assert.equal(a.states["info.connection"], false);
    assert.equal(a.connected, true);
});

test("placeholder -- keeps the last number but resets text", async t => {
    const a = fixture(t);
    a.states["Test.JAZJahr"] = 4.19;
    a.states["Test.EnergieTag"] = 27.6;
    a.states["Test.Störmeldung"] = "Fehler 12";
    a.getStateAsync = async id => id in a.states ? { val: a.states[id] } : null;
    const cell = (label, value) =>
        `<div class="simpleDataIconCell"></div><div>${label}</div><div>${value}</div>`;
    a.requestClient = async () => ({ data: '<div class="DeviceInfo">Test</div>' +
        cell("JAZ Jahr", "--") + cell("Energie Tag", "-- kWh") +
        cell("Störmeldung", "--") + cell("Leistungsanforderung", "--") + cell("Vorlauf", "29,8 °C") });
    await a.getStatus();
    assert.equal(a.states["Test.JAZJahr"], 4.19);
    assert.equal(a.states["Test.EnergieTag"], 27.6);
    assert.equal(a.states["Test.Störmeldung"], "--");
    assert.equal(a.states["Test.Leistungsanforderung"], 0);
    assert.equal(a.states["Test.Vorlauf"], 29.8);
});
