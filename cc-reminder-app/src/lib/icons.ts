import {
  mdiBellOutline,
  mdiChartPie,
  mdiCheck,
  mdiClockPlusOutline,
  mdiContentCopy,
  mdiDatabaseOutline,
  mdiDelete,
  mdiDownload,
  mdiFileDelimited,
  mdiFileDocumentOutline,
  mdiHome,
  mdiPencilOutline,
  mdiPlus,
  mdiUndo,
  mdiUpload,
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
  pencil: mdiPencilOutline,
  clockPlusOutline: mdiClockPlusOutline,
  contentCopy: mdiContentCopy,
  bellOutline: mdiBellOutline,
  chartPie: mdiChartPie,
  fileCsv: mdiFileDelimited,
  fileDocumentOutline: mdiFileDocumentOutline,
  databaseOutline: mdiDatabaseOutline,
  download: mdiDownload,
  upload: mdiUpload,
};
