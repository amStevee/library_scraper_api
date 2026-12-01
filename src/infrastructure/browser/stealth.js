import puppeteerCore from "puppeteer-core";
import { addExtra } from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import userPreferences from "puppeteer-extra-plugin-user-preferences";
import userDataDir from "puppeteer-extra-plugin-user-data-dir";

import chromeApp from "puppeteer-extra-plugin-stealth/evasions/chrome.app/index.js";
import chromeCsi from "puppeteer-extra-plugin-stealth/evasions/chrome.csi/index.js";
import chromeLoadTimes from "puppeteer-extra-plugin-stealth/evasions/chrome.loadTimes/index.js";
import chromeRuntime from "puppeteer-extra-plugin-stealth/evasions/chrome.runtime/index.js";
import defaultArgs from "puppeteer-extra-plugin-stealth/evasions/defaultArgs/index.js";
import iframeContentWindow from "puppeteer-extra-plugin-stealth/evasions/iframe.contentWindow/index.js";
import mediaCodecs from "puppeteer-extra-plugin-stealth/evasions/media.codecs/index.js";
import navigatorHardwareConcurrency from "puppeteer-extra-plugin-stealth/evasions/navigator.hardwareConcurrency/index.js";
import navigatorLanguages from "puppeteer-extra-plugin-stealth/evasions/navigator.languages/index.js";
import navigatorPermissions from "puppeteer-extra-plugin-stealth/evasions/navigator.permissions/index.js";
import navigatorPlugins from "puppeteer-extra-plugin-stealth/evasions/navigator.plugins/index.js";
import navigatorWebdriver from "puppeteer-extra-plugin-stealth/evasions/navigator.webdriver/index.js";
import sourceurl from "puppeteer-extra-plugin-stealth/evasions/sourceurl/index.js";
import userAgentOverride from "puppeteer-extra-plugin-stealth/evasions/user-agent-override/index.js";
import webglVendor from "puppeteer-extra-plugin-stealth/evasions/webgl.vendor/index.js";
import windowOuterdimensions from "puppeteer-extra-plugin-stealth/evasions/window.outerdimensions/index.js";

const puppeteer = addExtra(puppeteerCore);

const plugins = [
  userPreferences(),
  userDataDir(),
  StealthPlugin({ enabledEvasions: new Set() }),
  chromeApp(),
  chromeCsi(),
  chromeLoadTimes(),
  chromeRuntime(),
  defaultArgs(),
  iframeContentWindow(),
  mediaCodecs(),
  navigatorHardwareConcurrency(),
  navigatorLanguages(),
  navigatorPermissions(),
  navigatorPlugins(),
  navigatorWebdriver(),
  sourceurl(),
  userAgentOverride(),
  webglVendor(),
  windowOuterdimensions(),
];

for (const plugin of plugins) {
  puppeteer.use(plugin);
}

export default puppeteer;
