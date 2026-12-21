import { createBlockDrawer, registerUnitOverride } from '@abdsynths/shared/components/unit-kit';
import { t } from '../i18n/index.js';

export const MT32_STANDALONE_UNIT_ID = 'abdrmt32_standalone';

registerUnitOverride(MT32_STANDALONE_UNIT_ID, {
  skin: 'pg1000',
  expandMode: 'drawer',
  instanceLayout: 'switcher',
  controlMap: { continuous: 'fader', choice: 'segmented', discrete: 'segmented', select: 'segmented' },
  expandedControlMap: { continuous: 'fader', choice: 'segmented', discrete: 'segmented', select: 'segmented' },
  knobSizes: { xs: 26, sm: 30, md: 38, lg: 46 },
  faderSizes: { sm: 54, md: 64, lg: 86 },
});

export function createMt32BlockDrawer(bridge, getLocale = () => 'es', onParamChange = null) {
  return createBlockDrawer({
    id: 'mt32-block-drawer',
    unitId: MT32_STANDALONE_UNIT_ID,
    side: 'right',
    surfaceClass: 'abd-kit-surface--framed abd-theme-bg abd-theme-bg--metallic',
    bridge,
    getLocale,
    t,
    onParamChange,
  });
}
