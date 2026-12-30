import { createActionButton } from './createActionButton';

export const GenerateButton = createActionButton('generate');
export const GenerateReportButton = GenerateButton;
export const RefreshReportButton = createActionButton('refresh');
export const DownloadReportButton = createActionButton('download');
export const ExportPdfButton = createActionButton('exportPdf');
export const ExportExcelButton = createActionButton('exportExcel');
export const ExportCsvButton = createActionButton('exportCsv');
export const PrintReportButton = createActionButton('print');
export const ScheduleButton = createActionButton('schedule');
export const ScheduleReportButton = ScheduleButton;
export const ShareReportButton = createActionButton('share');
export const FilterButton = createActionButton('filter');
export const SearchButton = createActionButton('search');
export const SortButton = createActionButton('sort');
export const CompareButton = createActionButton('compare');
