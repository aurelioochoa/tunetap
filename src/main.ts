// Boot (design doc §12): load the saves → language → build the field and shell →
// hand control to the controller. Audio is created lazily on the first gesture by
// the controller (`audio.ensure()`), never here.

import { Controller } from './core/controller';
import { loadProgress, loadSettings } from './core/save';
import { detectLang, i18n } from './i18n/i18n';

const root = document.getElementById('app');
if (!root) throw new Error('missing #app root');

const progress = loadProgress();
const settings = loadSettings();
i18n.setLang(detectLang());

new Controller(root, progress, settings);