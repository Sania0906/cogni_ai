import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SUITE_CONFIG } from './runSuite.js';
import { readSheetRowsFromXlsx, writeWorkbook } from '../utilities/xlsxHelper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const EXCEL_DIR = path.resolve(__dirname, '../excel');

function findFileRecursive(rootDir, targetFileName) {
  if (!fs.existsSync(rootDir)) return null;
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(rootDir, entry.name);
    if (entry.isFile() && entry.name === targetFileName) {
      return full;
    }
    if (entry.isDirectory()) {
      const found = findFileRecursive(full, targetFileName);
      if (found) return found;
    }
  }
  return null;
}

export function compileMasterReport(searchRoot) {
  const suitesDir = path.join(EXCEL_DIR, 'suites');
  const resolvedRoot = searchRoot || (fs.existsSync(suitesDir) ? suitesDir : EXCEL_DIR);
  const suiteEntries = Object.values(SUITE_CONFIG);
  const executionDate = new Date().toISOString().split('T')[0];

  let grandTotal = 0;
  let grandPassed = 0;
  let grandFailed = 0;

  const breakdownRows = [
    [
      { v: 'Test Suite', s: 1 },
      { v: 'Execution Date', s: 1 },
      { v: 'Target', s: 1 },
      { v: 'Total Tests', s: 1 },
      { v: 'Passed', s: 1 },
      { v: 'Failed', s: 1 },
      { v: 'Skipped', s: 1 },
      { v: 'Pass Rate', s: 1 },
      { v: 'Execution Duration', s: 1 },
    ],
  ];

  const suiteSheets = [];

  for (const cfg of suiteEntries) {
    const xlsxPath = findFileRecursive(resolvedRoot, cfg.artifactFile);
    if (!xlsxPath) {
      throw new Error(`Missing suite Excel report: ${cfg.artifactFile} under ${resolvedRoot}`);
    }

    const summarySheetRows = readSheetRowsFromXlsx(xlsxPath, 1);
    const testCaseRows = readSheetRowsFromXlsx(xlsxPath, 2);

    const dataSummary = summarySheetRows[1];
    if (!dataSummary) {
      throw new Error(`Invalid Summary sheet in ${xlsxPath}`);
    }

    const total = Number(dataSummary[3]?.v ?? 0);
    const passed = Number(dataSummary[4]?.v ?? 0);
    const failed = Number(dataSummary[5]?.v ?? 0);
    const skipped = Number(dataSummary[6]?.v ?? 0);
    const passRate = String(dataSummary[7]?.v ?? '0.0%');
    const duration = String(dataSummary[8]?.v ?? '0.00s');

    grandTotal += total;
    grandPassed += passed;
    grandFailed += failed;

    breakdownRows.push([
      { v: cfg.title, s: 2 },
      { v: String(dataSummary[1]?.v || executionDate), s: 2 },
      { v: cfg.target, s: 2 },
      { v: total, s: 2 },
      { v: passed, s: 3 },
      { v: failed, s: 2 },
      { v: skipped, s: 2 },
      { v: passRate, s: 3 },
      { v: duration, s: 2 },
    ]);

    suiteSheets.push({
      name: cfg.sheetLabel,
      rows: testCaseRows,
      colWidths: [14, 24, 58, 28, 12, 14, 14, 14],
    });
  }

  const grandPassPct = grandTotal > 0 ? `${((grandPassed / grandTotal) * 100).toFixed(1)}%` : '0.0%';

  const masterSummaryRows = [
    [
      { v: 'Report Title', s: 1 },
      { v: 'Execution Date', s: 1 },
      { v: 'Total Suites', s: 1 },
      { v: 'Total Tests', s: 1 },
      { v: 'Passed', s: 1 },
      { v: 'Failed', s: 1 },
      { v: 'Skipped', s: 1 },
      { v: 'Pass Rate', s: 1 },
      { v: 'Status', s: 1 },
    ],
    [
      { v: 'CognifyAI Master E2E Automation Report', s: 2 },
      { v: executionDate, s: 2 },
      { v: suiteEntries.length, s: 2 },
      { v: grandTotal, s: 2 },
      { v: grandPassed, s: 3 },
      { v: grandFailed, s: 2 },
      { v: 0, s: 2 },
      { v: grandPassPct, s: 3 },
      { v: grandFailed === 0 ? 'PASSED' : 'FAILED', s: grandFailed === 0 ? 3 : 2 },
    ],
    [],
    ...breakdownRows,
  ];

  const failedHeaderRows = [
    [
      { v: 'Suite', s: 1 },
      { v: 'Test ID', s: 1 },
      { v: 'Module', s: 1 },
      { v: 'Failure Reason', s: 1 },
      { v: 'Target', s: 1 },
    ],
  ];

  const masterOutPath = path.join(EXCEL_DIR, 'E2E_Master_Report.xlsx');
  writeWorkbook(masterOutPath, [
    { name: 'Master Summary', rows: masterSummaryRows, colWidths: [34, 16, 28, 14, 12, 12, 12, 14, 18] },
    ...suiteSheets,
    { name: 'Failed Tests', rows: failedHeaderRows, colWidths: [24, 14, 24, 48, 28] },
  ]);

  console.log(
    `[Master Report] Compiled ${suiteEntries.length} suites (${grandTotal} tests, ${grandPassed} passed, ${grandFailed} failed) -> ${masterOutPath}`
  );
  return masterOutPath;
}

const isDirectEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectEntry) {
  compileMasterReport();
}
