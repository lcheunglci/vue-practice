import {
  mdiBellOutline,
  mdiChartPie,
  mdiCheck,
  mdiDelete,
  mdiFileDelimited,
  mdiFileDocumentOutline,
  mdiHome,
  mdiPlus,
  mdiUndo,
} from '@mdi/js';

/**
 * App-specific icon aliases for the `mdi-svg` Vuetify icon set.
 * Referenced in templates as `$home`, `$plus`, etc.
 */
export const iconAliases = {
  home: mdiHome,
  plus: mdiPlus,
  delete: mdiDelete,
  check: mdiCheck,
  undo: mdiUndo,
  bellOutline: mdiBellOutline,
  chartPie: mdiChartPie,
  fileCsv: mdiFileDelimited,
  fileDocumentOutline: mdiFileDocumentOutline,
};
