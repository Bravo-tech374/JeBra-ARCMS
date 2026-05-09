const router = require('express').Router();
const ExcelJS = require('exceljs');
const { db } = require('../db');
const { verifyToken } = require('../auth');

// ── Excel export for a single report ─────────────────────────────────────────
router.get('/report/:id/excel', verifyToken, async (req, res) => {
  const report = db.prepare(`
    SELECT r.*, s.full_name as student_name, s.admission_no, s.gender, s.parent_name, s.pathway as student_pathway,
           c.name as class_name, c.section,
           u.full_name as teacher_name
    FROM reports r
    JOIN students s ON r.student_id=s.id
    JOIN classes  c ON r.class_id=c.id
    JOIN users    u ON r.teacher_id=u.id
    WHERE r.id=?
  `).get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Not found' });

  const marks = db.prepare(`
    SELECT m.*, sub.name as subject_name FROM marks m
    JOIN subjects sub ON m.subject_id=sub.id WHERE m.report_id=? ORDER BY sub.name
  `).all(req.params.id);

  const school = db.prepare('SELECT * FROM school_info WHERE id=1').get() || {};

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Student Report');

  // Header styling helper
  const hStyle = { font: { bold: true, size: 12 }, alignment: { horizontal: 'center' } };
  const labelStyle = { font: { bold: true }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } } };

  ws.mergeCells('A1:G1');
  ws.getCell('A1').value = school.name || 'School Report';
  ws.getCell('A1').style = { font: { bold: true, size: 16 }, alignment: { horizontal: 'center' } };

  ws.mergeCells('A2:G2');
  ws.getCell('A2').value = `${school.address || ''} | ${school.phone || ''} | ${school.email || ''}`;
  ws.getCell('A2').style = { alignment: { horizontal: 'center' } };

  ws.addRow([]);

  // Student info
  const infoRows = [
    ['Student Name', report.student_name, '', 'Admission No', report.admission_no],
    ['Class', `${report.class_name} ${report.section}`, '', 'Pathway', report.student_pathway || ''],
    ['Term', report.term, '', 'Academic Year', report.academic_year],
    ['Gender', report.gender || '', '', 'Parent/Guardian', report.parent_name || ''],
  ];
  infoRows.forEach(row => {
    const r = ws.addRow(row);
    r.getCell(1).style = labelStyle;
    r.getCell(4).style = labelStyle;
  });

  ws.addRow([]);

  // Marks table header
  const headerRow = ws.addRow(['Subject', 'Marks', 'Max', 'Percentage', 'Grade', 'Points', 'Performance Level', 'Comment', 'Alert']);
  headerRow.eachCell(cell => {
    cell.style = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E4057' } } };
  });

  marks.forEach(m => {
    const row = ws.addRow([
      m.subject_name, m.marks_obtained, m.max_marks,
      `${m.percentage}%`, m.grade, m.points, m.performance_level,
      m.teacher_comment || '', m.needs_improvement ? '⚠ Needs Improvement' : ''
    ]);
    if (m.needs_improvement) {
      row.getCell(9).style = { font: { color: { argb: 'FFFF0000' }, bold: true } };
    }
  });

  ws.addRow([]);

  // Summary
  const summaryData = [
    ['Total Marks', `${report.total_marks} / ${report.total_max_marks}`],
    ['Overall Percentage', `${report.overall_percentage}%`],
    ['Overall Grade', report.overall_grade],
    ['Mean Points', report.mean_points],
    ['Performance Level', report.overall_level],
    ['Normalised (out of 600)', report.norm_out_of_600],
    ['Normalised (out of 56)', report.norm_out_of_56],
    ['Normalised (out of 8)', report.norm_out_of_8],
  ];
  summaryData.forEach(([label, val]) => {
    const r = ws.addRow([label, val]);
    r.getCell(1).style = labelStyle;
  });

  ws.addRow([]);

  // Principal remarks
  ws.addRow(['Principal Remarks']).getCell(1).style = labelStyle;
  ws.addRow([report.principal_remarks || '(Pending approval)']);
  ws.addRow(['Principal', report.principal_name || '', '', 'Date', report.principal_date || '']);
  ws.addRow(['Term End Date', report.term_end_date || '', '', 'Next Term Starts', report.next_term_start || '']);

  // Column widths
  ws.columns = [
    { width: 22 }, { width: 14 }, { width: 8 }, { width: 14 },
    { width: 8 }, { width: 8 }, { width: 26 }, { width: 30 }, { width: 20 }
  ];

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="report_${report.admission_no}_${report.term}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ── Excel export for class (all approved reports) ─────────────────────────────
router.get('/class/excel', verifyToken, async (req, res) => {
  const { class_id, term, academic_year } = req.query;
  const p = [];
  let q = `SELECT r.*, s.full_name as student_name, s.admission_no
    FROM reports r JOIN students s ON r.student_id=s.id
    WHERE r.status='approved'`;
  if (class_id)      { q += ' AND r.class_id=?';      p.push(class_id); }
  if (term)          { q += ' AND r.term=?';          p.push(term); }
  if (academic_year) { q += ' AND r.academic_year=?'; p.push(academic_year); }
  q += ' ORDER BY r.overall_percentage DESC';

  const reports = db.prepare(q).all(...p);
  const school = db.prepare('SELECT * FROM school_info WHERE id=1').get() || {};

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Class Results');

  ws.mergeCells('A1:J1');
  ws.getCell('A1').value = `${school.name} — Class Results`;
  ws.getCell('A1').style = { font: { bold: true, size: 14 }, alignment: { horizontal: 'center' } };

  ws.addRow([]);
  const hdr = ws.addRow(['Rank','Admission No','Student Name','Total Marks','Max Marks','Percentage','Grade','Points','Level','Norm/600']);
  hdr.eachCell(c => { c.style = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E4057' } } }; });

  reports.forEach((r, i) => {
    ws.addRow([i+1, r.admission_no, r.student_name, r.total_marks, r.total_max_marks,
      `${r.overall_percentage}%`, r.overall_grade, r.mean_points, r.overall_level, r.norm_out_of_600]);
  });

  ws.columns = Array(10).fill({ width: 18 });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="class_results.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

module.exports = router;
