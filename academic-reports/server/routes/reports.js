const router = require('express').Router();
const { db, classify, recalcReport } = require('../db');
const { verifyToken, requireRole } = require('../auth');

// ── List reports ──────────────────────────────────────────────────────────────
router.get('/', verifyToken, (req, res) => {
  const { term, academic_year, class_id, status } = req.query;
  let q = `
    SELECT r.id, r.term, r.academic_year, r.status,
           r.overall_percentage, r.overall_grade, r.overall_level, r.mean_points,
           r.total_marks, r.total_max_marks,
           s.full_name as student_name, s.admission_no,
           c.name as class_name, c.section,
           u.full_name as teacher_name
    FROM reports r
    JOIN students s ON r.student_id=s.id
    JOIN classes  c ON r.class_id=c.id
    JOIN users    u ON r.teacher_id=u.id
    WHERE 1=1
  `;
  const p = [];
  if (req.user.role === 'teacher') { q += ' AND r.teacher_id=?'; p.push(req.user.id); }
  if (term)          { q += ' AND r.term=?';          p.push(term); }
  if (academic_year) { q += ' AND r.academic_year=?'; p.push(academic_year); }
  if (class_id)      { q += ' AND r.class_id=?';      p.push(class_id); }
  if (status)        { q += ' AND r.status=?';        p.push(status); }
  q += ' ORDER BY s.full_name';
  res.json(db.prepare(q).all(...p));
});

// ── Full report detail ────────────────────────────────────────────────────────
router.get('/:id', verifyToken, (req, res) => {
  const report = db.prepare(`
    SELECT r.*,
           s.full_name as student_name, s.admission_no, s.gender, s.parent_name, s.pathway as student_pathway,
           c.name as class_name, c.section, c.pathway as class_pathway,
           u.full_name as teacher_name
    FROM reports r
    JOIN students s ON r.student_id=s.id
    JOIN classes  c ON r.class_id=c.id
    JOIN users    u ON r.teacher_id=u.id
    WHERE r.id=?
  `).get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Not found' });

  const marks = db.prepare(`
    SELECT m.*, sub.name as subject_name, sub.code
    FROM marks m JOIN subjects sub ON m.subject_id=sub.id
    WHERE m.report_id=? ORDER BY sub.name
  `).all(req.params.id);

  const school = db.prepare('SELECT * FROM school_info WHERE id=1').get() || {};
  res.json({ ...report, marks, school });
});

// ── Create / update report (teacher) ─────────────────────────────────────────
router.post('/', verifyToken, requireRole('teacher'), (req, res) => {
  const {
    student_id, class_id, term, academic_year,
    teacher_comment, marks
  } = req.body;

  if (!student_id || !class_id || !term || !academic_year)
    return res.status(400).json({ error: 'Missing required fields' });

  // Pull term dates from calendar
  const cal = db.prepare('SELECT * FROM academic_calendar WHERE academic_year=? AND term=?').get(academic_year, term);

  const existing = db.prepare('SELECT id,status FROM reports WHERE student_id=? AND term=? AND academic_year=?')
    .get(student_id, term, academic_year);

  if (existing && existing.status === 'approved')
    return res.status(400).json({ error: 'Cannot edit an approved report' });

  let reportId;
  if (existing) {
    db.prepare(`UPDATE reports SET class_id=?,teacher_comment=?,status='draft',
      term_end_date=?,next_term_start=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(class_id, teacher_comment, cal?.term_end_date || null, cal?.next_term_start || null, existing.id);
    reportId = existing.id;
    // Remove old marks so we can re-insert cleanly
    db.prepare('DELETE FROM marks WHERE report_id=?').run(reportId);
  } else {
    const r = db.prepare(`
      INSERT INTO reports (student_id,class_id,term,academic_year,teacher_id,teacher_comment,term_end_date,next_term_start)
      VALUES (?,?,?,?,?,?,?,?)
    `).run(student_id, class_id, term, academic_year, req.user.id, teacher_comment,
           cal?.term_end_date || null, cal?.next_term_start || null);
    reportId = r.lastInsertRowid;
  }

  // Insert marks with auto-classification
  if (Array.isArray(marks) && marks.length) {
    const ins = db.prepare(`
      INSERT INTO marks (report_id,subject_id,marks_obtained,max_marks,percentage,grade,points,performance_level,teacher_comment,needs_improvement)
      VALUES (?,?,?,?,?,?,?,?,?,?)
    `);
    marks.forEach(m => {
      const pct = m.max_marks > 0 ? (m.marks_obtained / m.max_marks) * 100 : 0;
      const cls = classify(pct);
      ins.run(
        reportId, m.subject_id, m.marks_obtained, m.max_marks,
        parseFloat(pct.toFixed(2)), cls.grade, cls.points, cls.level,
        m.teacher_comment || null,
        pct < 50 ? 1 : 0
      );
    });
  }

  recalcReport(reportId);
  res.json({ id: reportId });
});

// ── Update marks on existing report (teacher) ────────────────────────────────
router.put('/:id', verifyToken, requireRole('teacher'), (req, res) => {
  const { teacher_comment, marks } = req.body;

  const report = db.prepare('SELECT * FROM reports WHERE id=? AND teacher_id=?').get(req.params.id, req.user.id);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  if (report.status === 'approved') return res.status(400).json({ error: 'Cannot edit an approved report' });

  // Reset to draft on edit
  db.prepare(`UPDATE reports SET teacher_comment=?, status='draft', updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(teacher_comment, req.params.id);

  // Replace all marks
  db.prepare('DELETE FROM marks WHERE report_id=?').run(req.params.id);

  if (Array.isArray(marks) && marks.length) {
    const ins = db.prepare(`
      INSERT INTO marks (report_id,subject_id,marks_obtained,max_marks,percentage,grade,points,performance_level,teacher_comment,needs_improvement)
      VALUES (?,?,?,?,?,?,?,?,?,?)
    `);
    marks.forEach(m => {
      const pct = m.max_marks > 0 ? (m.marks_obtained / m.max_marks) * 100 : 0;
      const cls = classify(pct);
      ins.run(
        req.params.id, m.subject_id, m.marks_obtained, m.max_marks,
        parseFloat(pct.toFixed(2)), cls.grade, cls.points, cls.level,
        m.teacher_comment || null,
        pct < 50 ? 1 : 0
      );
    });
  }

  recalcReport(parseInt(req.params.id));
  res.json({ id: parseInt(req.params.id) });
});

// ── Submit for approval ───────────────────────────────────────────────────────
router.post('/:id/submit', verifyToken, requireRole('teacher'), (req, res) => {
  const report = db.prepare('SELECT * FROM reports WHERE id=? AND teacher_id=?').get(req.params.id, req.user.id);
  if (!report) return res.status(404).json({ error: 'Not found' });
  if (report.status === 'approved') return res.status(400).json({ error: 'Already approved' });
  db.prepare("UPDATE reports SET status='submitted',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
  res.json({ success: true });
});

// ── Approve / reject (principal) ──────────────────────────────────────────────
router.post('/:id/approve', verifyToken, requireRole('principal'), (req, res) => {
  const { action, principal_remarks, principal_name, principal_signature, principal_stamp } = req.body;
  const report = db.prepare('SELECT * FROM reports WHERE id=?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Not found' });
  if (report.status !== 'submitted') return res.status(400).json({ error: 'Report must be submitted first' });

  const status = action === 'approve' ? 'approved' : 'rejected';
  db.prepare(`
    UPDATE reports SET status=?,
      principal_name=?, principal_remarks=?, principal_signature=?, principal_stamp=?,
      principal_date=date('now'), approved_by=?, approved_at=CURRENT_TIMESTAMP,
      updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(status, principal_name || req.user.full_name, principal_remarks,
         principal_signature || null, principal_stamp || null, req.user.id, req.params.id);
  res.json({ success: true });
});

module.exports = router;
