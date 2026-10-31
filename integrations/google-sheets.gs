/** Deploy as a Web App executing as owner. Configure Script Properties:
 * INTAKE_TOKEN (random shared secret), SPREADSHEET_ID (destination sheet).
 * Never add mail, SMS or automatic send operations to this integration.
 */
function doPost(e) {
  const json = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
  const lock = LockService.getScriptLock();
  try {
    const body = JSON.parse(e.postData.contents);
    const properties = PropertiesService.getScriptProperties();
    const secret = properties.getProperty('INTAKE_TOKEN');
    if (!secret || body.token !== secret) return json({ ok: false, error: 'Unauthorized' });
    if (!Array.isArray(body.records) || body.records.some(record => !record || typeof record.id !== 'string' || !/^(lead|draft|event):[a-zA-Z0-9_:-]+$/.test(record.id) || !['lead', 'draft', 'audit'].includes(record.kind) || !record.data)) return json({ ok: false, error: 'Invalid records' });
    lock.waitLock(20000);
    const book = SpreadsheetApp.openById(properties.getProperty('SPREADSHEET_ID'));
    const sheet = book.getSheetByName('Intake records') || book.insertSheet('Intake records');
    if (sheet.getLastRow() === 0) sheet.appendRow(['Record ID', 'Kind', 'JSON payload']);
    const existing = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().map(row => row[0]) : [];
    const ids = new Set(existing);
    const rows = [];
    for (const record of body.records) {
      if (!ids.has(record.id)) {
        // JSON objects begin with {, so customer strings cannot become formulas.
        rows.push([record.id, record.kind, JSON.stringify(record.data)]);
        ids.add(record.id);
      }
    }
    if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
    SpreadsheetApp.flush();
    return json({ ok: true, inserted: rows.length });
  } catch (error) {
    return json({ ok: false, error: 'Write failed; retry with the same record IDs' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
