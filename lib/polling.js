"use strict";

// Single owner of scheduled reads. A manual refresh cannot bypass a portal pause.
class Polling {
    constructor(adapter) {
        this.a = adapter;
        this.running = false;
        this.stopped = false;
        this.timer = null;
        this.pending = false;
        this.scheduleDue = new Map();
    }

    stop() {
        this.stopped = true;
        clearTimeout(this.timer);
    }

    schedule(at) {
        if (this.stopped) return;
        clearTimeout(this.timer);
        const due = Math.max(at, this.a.blockedUntil);
        this.timer = setTimeout(() => this.run(), Math.min(2147483647, Math.max(0, due - Date.now())));
    }

    async run() {
        const a = this.a;
        if (this.stopped) return;
        if (this.running) {
            this.pending = true;
            return;
        }
        if (Date.now() < a.blockedUntil) return this.schedule(a.blockedUntil);
        clearTimeout(this.timer);
        this.running = true;
        const start = Date.now();
        const interval = Math.max(1, Number(a.config.interval) || 15) * 60000;
        try {
            await this.read("web", async () => {
                if (!a.webReady && !(await a.openWeb())) return;
                await a.getStatus();
            });
            if (a.config.useApp && !this.stopped && Date.now() >= a.blockedUntil) {
                await a.sleep(2000);
                if (this.stopped || Date.now() < a.blockedUntil) return;
                await this.read("app", async () => {
                    a.retriedAppLogin = false;
                    a.appPollFailed = false;
                    if (!a.appReady && !(await a.loginApp())) return;
                    if (!a.deviceArray.length) await a.getAppDevices();
                    if (a.deviceArray.some(d => d.Modules.some(m =>
                        !["System", "Test"].includes(m.Name.trim()) && !Array.isArray(m.parameters)))) {
                        await a.getParameters();
                    }
                    if (!a.appPollFailed && !this.stopped && Date.now() >= a.blockedUntil) await a.getAppStatus();
                });
            }
        } finally {
            this.running = false;
            const now = Date.now();
            const next = this.pending ? now + 10000 : Math.max(start + interval, now + 10000);
            this.pending = false;
            this.schedule(next);
        }
    }

    async read(source, fetch) {
        const before = this.a.lastRead[source];
        try {
            await fetch();
        } catch (e) {
            this.a.log.warn(source + " poll failed: " + e.message);
        } finally {
            if (!this.stopped && before === this.a.lastRead[source]) this.a.health(source, false);
        }
    }

    async schedules(device) {
        const mins = Number(this.a.config.scheduleMinutes);
        if (!(mins > 0) || this.stopped || Date.now() < this.a.blockedUntil) return;
        if (Date.now() < (this.scheduleDue.get(device.ID) || 0)) return;
        this.scheduleDue.set(device.ID, Date.now() + Math.max(15, mins) * 60000);
        await this.a.getCircuitTimes(device);
    }
}

module.exports = Polling;
