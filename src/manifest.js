import { defineManifest } from '@crxjs/vite-plugin';
import packageData from '../package.json';

const isDev = process.env.NODE_ENV == 'development';

export default defineManifest({
  name: isDev ? 'Tavre ➡️ Dev' : '__MSG_extName__',
  short_name: '__MSG_extShortName__',
  description: '__MSG_extDescription__',
  default_locale: 'en',
  version: packageData.version,
  manifest_version: 3,
  icons: {
    16: 'img/logo-16.png',
    48: 'img/logo-48.png',
    128: 'img/logo-128.png',
  },
  action: {
    default_icon: 'img/logo-48.png',
    default_title: 'Tavre',
  },
  background: {
    service_worker: 'src/background/index.js',
    type: 'module',
  },
  permissions: ['storage', 'bookmarks', 'alarms', 'tabs'],
  optional_host_permissions: ['https://*/*', 'http://*/*'],
  chrome_url_overrides: {
    newtab: 'newtab.html',
  },
});
