![Logo](admin/weishaupt-wem.png)

# ioBroker.weishaupt-wem

[![NPM version](http://img.shields.io/npm/v/iobroker.weishaupt-wem.svg)](https://www.npmjs.com/package/iobroker.weishaupt-wem)
[![Downloads](https://img.shields.io/npm/dm/iobroker.weishaupt-wem.svg)](https://www.npmjs.com/package/iobroker.weishaupt-wem)
[![Dependency Status](https://img.shields.io/david/ta2k/iobroker.weishaupt-wem.svg)](https://david-dm.org/ta2k/iobroker.weishaupt-wem)
[![Known Vulnerabilities](https://snyk.io/test/github/ta2k/ioBroker.weishaupt-wem/badge.svg)](https://snyk.io/test/github/ta2k/ioBroker.weishaupt-wem)

[![NPM](https://nodei.co/npm/iobroker.weishaupt-wem.png?downloads=true)](https://nodei.co/npm/iobroker.weishaupt-wem/)

**Tests:**: [![Travis-CI](http://img.shields.io/travis/ta2k/ioBroker.weishaupt-wem/master.svg)](https://travis-ci.org/ta2k/ioBroker.weishaupt-wem)

## weishaupt-wem adapter for ioBroker

Adapter for weishaupt WEM Portal

## WEM Portal Domain

The WEM Portal uses different domains by region (`www.wemportal.com` or `www.wemportal.de`). If signing in through a browser takes you to `www.wemportal.de`, or if the first adapter login step returns `403 Forbidden` from Azure Application Gateway, select the matching domain in the adapter settings. The default is `www.wemportal.com`.

## Custom Commands

A custom command needs the parameter URL and the desired value. Open the setting in the WEM Portal and inspect the page in your browser. Find the iframe named `RDWWriteParameter` and copy its `src` URL. Find the desired option and use its `value` attribute as the state value.

## App Support

The adapter can also read data from the app API. App devices appear under paths such as `weishaupt-wem.0.20999`. Under `weishaupt-wem.0.20999.1-3.parameters` you can read the current values and update writable parameters through `NumericValue` or `StringValue`. The parameter states also show the allowed range and descriptions for enumerated values under `EnumValues`.

## Polling and Connection Status

Independent web and app polling could overlap and send more requests after one source encountered a portal block. The adapter now reads the web portal first, waits two seconds, then reads the app API when enabled. An HTTP 403 pauses both sources for at least five minutes. A longer `Retry-After` takes precedence. Manual commands during this pause are rejected. Check the actual setting on the device before retrying.

If the app session expires, the adapter tries to sign in again once per polling cycle. If that attempt fails, polling resumes on the next cycle. Rejected heating schedule writes are never replayed automatically.

- `info.connection` indicates that at least one source successfully delivered data. HTTP 403 clears both source connection flags.
- `info.webConnected` and `info.appConnected` show whether the latest data read for each source succeeded.
- `info.webLastSuccess` and `info.appLastSuccess` store the last successful read as Unix timestamps in milliseconds. Use each state's `ts` to check the freshness of an individual value.

## Heating Schedule Reads

The **Schedule polling** setting (`scheduleMinutes`) defaults to `0`, which disables schedule reads. Set it to at least 15 minutes to enable polling. Existing schedule states may contain old values while polling is disabled. Changing this setting leaves the schedules on the heating controller intact.

## Testing the Adapter

Use Node.js 24 and run `npm ci`, `npm test`, `npm run lint`, and `npm run test:integration`. To test the packaged adapter, run `npm pack` and install the archive in an isolated ioBroker instance. Back up the current adapter version and instance settings before a live test. Use one instance per portal account during testing, and compare the reported values and timestamps with the portal over several polling intervals.

## Changelog

### 0.0.23

* (volkerpc) Serialize portal polling, share cooldowns, report source health, and make heating schedule reads optional.
* (jhoos70) Store switched-off power requests (Aus/off/-- without a unit) as numeric zero.
* (jhoos70) Keep the last value of numeric datapoints when the portal shows "--" (e.g. JAZ Jahr after New Year).

### 0.0.22

* (ta2k) App-Statistics an APK v3.0.1 angeglichen: Statistics/Read ohne JobID, Type als Zeitbereich (1 Tag, 2 Monat, 3 Jahr), Energie für Tag/Monat/Jahr; Debug-Ausgabe zur Diagnose

### 0.0.21

* (ta2k) Fix Statistics/Read 400 "Mindestens ein Parameter ist ungültig" (JobID aus Statistics/Refresh wird jetzt mitgesendet, verifiziert gegen APK v3.0.1)
* (ta2k) Optionale App-Endpunkte (Statistics) loggen Fehler nur noch als debug statt error

### 0.0.20

* (ta2k) Abgeschaltete Leistungs-/Prozentwerte (Aus/off/--) werden als numerische 0 gespeichert (kWh-Zähler bleiben unberührt)

### 0.0.19

* (ta2k) Fix Absturz "Canvas.Image is not a constructor" mit jsdom 30 / Node 24 (Canvas-Stub meldet sich jetzt als nicht installiert)

### 0.0.18

* (ta2k) Backoff bei 403 vom Azure Gateway (Rate-Limit / Bot-Schutz) statt Relogin-Sturm
* (ta2k) Anfragen entzerrt (Throttling zwischen App-Requests) analog hass-WEM-Portal
* (ta2k) Zentrale App-API-Anfrage mit einmaligem Relogin-Retry und Session-Ablauf-Erkennung
* (ta2k) Neue App-Daten: Geräte-Status/Fehler (DeviceStatus), Energiestatistik (Statistics, stündlich), Heizzeiten (CircuitTimes)
* (ta2k) Heizzeiten schreibbar über `circuitTimes.PARAMETERID.setSchedule` (CircuitTimes/Write)
* (ta2k) App-Header und Login gegen die App-APK v3.0.1 verifiziert (X-Api-Version 2.0.0.0, AppVersion 3.0.1, Android)
* (ta2k) Auswählbare Portal-Domain (.com / .de)
* (ta2k) Login/Status-Fehler beenden nicht mehr die Instanz (kein Crash bei fehlenden Parametern oder Status)

### 0.0.16

* (ta2k) Improve error and login handling
  
### 0.0.15

* (ta2k) add app support

### 0.0.14

* (ta2k) fix command sends
### 0.0.13

* (ta2k) update dependencies

### 0.0.9

* (ta2k) fix for Status label

### 0.0.5

* (ta2k) fix remote for WWP

### 0.0.4

* (ta2k) remove spaces in ids

### 0.0.3

* (ta2k) Fix remote control

### 0.0.2

* (ta2k) Möglichkeit Parameter zu ändern
* Nummerische Werte als Zahlen in ioBroker geschrieben

### 0.0.1

* (ta2k) initial release

## License

MIT License

Copyright (c) 2019 ta2k <tombox2020@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
