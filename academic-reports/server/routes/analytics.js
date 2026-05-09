const router = require('express').Router();
const { db, classify, meanPointsLevel } = require('../db');
const { verifyToken } = require('../auth');

function filter(base, { class_id, term, academic_year }, params) {
  if (class_id)      { base += ' AND r.class_id=?';      params.push(class_id); }
  if (term)          { base += ' AND r.term=?';          params.push(term); }
  if (academic_year) { base += ' AND r.academic_year=?'; params.push(academic_year); }
  return base;
}

// Class performance ranking
router.get('/class-summary', verifyToken, (req, res) => {
  const p = [];
  let q = `SELECT r.id, s.full_name, s.admission_no,
    r.total_marks, r.total_max_marks, r.overall_percentage,
    r.overall_grade, r.overall_level, r.mean_points,
    r.norm_out_of_600, r.norm_out_of_56, r.norm_out_of_8
    FROM reports r JOIN students s ON r.student_id=s.id
    WHERE r.status='approved'`;
  q = filter(q, req.query, p);
  q += ' ORDER BY r.overall_percentage DESC';
  const rows = db.prepare(q).all(...p).map((r, i) => ({ ...r, rank: i + 1 }));
  res.json(rows);
});

// Subject averages with weak-subject flagging
router.get('/subject-averages', verifyToken, (req, res) => {
  const p = [];
  let q = `SELECT sub.name as subject_name, sub.code,
    AVG(m.percentage) as avg_percentage,
    MIN(m.marks_obtained) as min_marks,
    MAX(m.marks_obtained) as max_marks,
    AVG(m.points) as avg_points,
    COUNT(*) as student_count,
    SUM(m.needs_improvement) as needs_improvement_count
    FROM marks m
    JOIN reports r ON m.report_id=r.id
    JOIN subjects sub ON m.subject_id=sub.id
    WHERE r.status='approved'`;
  q = filter(q, req.query, p);
  q += ' GROUP BY sub.id ORDER BY avg_percentage DESC';
  const rows = db.prepare(q).all(...p).map(r => ({
    ...r,
    avg_percentage: parseFloat((r.avg_percentage || 0).toFixed(1)),
    avg_points: parseFloat((r.avg_points || 0).toFixed(2)),
    is_weak: r.avg_percentage < 50,
    suggestion: r.avg_percentage < 50
      ? `Focus on ${r.subject_name}: average is below 50%. Consider revision sessions and additional practice.`
      : null
  }));
  res.json(rows);
});

// Student performance trend across terms
router.get('/student-trend/:student_id', verifyToken, (req, res) => {
  const rows = db.prepare(`
    SELECT r.term, r.academic_year, r.overall_percentage, r.mean_points, r.overall_grade, r.overall_level
    FROM reports r
    WHERE r.student_id=? AND r.status='approved'
    ORDER BY r.academic_year, r.term
  `).all(req.params.student_id);
  res.json(rows.map(r => ({
    label: `${r.term} ${r.academic_year}`,
    percentage: parseFloat(r.overall_percentage || 0),
    mean_points: parseFloat(r.mean_points || 0),
    grade: r.overall_grade,
    level: r.overall_level
  })));
});

// Grade distribution
router.get('/grade-distribution', verifyToken, (req, res) => {
  const p = [];
  let q = `SELECT r.overall_grade, COUNT(*) as count
    FROM reports r WHERE r.status='approved'`;
  q = filter(q, req.query, p);
  q += ' GROUP BY r.overall_grade ORDER BY r.overall_grade';
  res.json(db.prepare(q).all(...p));
});

// Performance level distribution
router.get('/level-distribution', verifyToken, (req, res) => {
  const p = [];
  let q = `SELECT r.overall_level, COUNT(*) as count
    FROM reports r WHERE r.status='approved'`;
  q = filter(q, req.query, p);
  q += ' GROUP BY r.overall_level';
  res.json(db.prepare(q).all(...p));
});

// Report status overview
router.get('/report-status', verifyToken, (req, res) => {
  res.json(db.prepare('SELECT status, COUNT(*) as count FROM reports GROUP BY status').all());
});

// Mean points vs performance level benchmark
router.get('/mean-points-summary', verifyToken, (req, res) => {
  const p = [];
  let q = `SELECT AVG(r.mean_points) as avg_mean, MAX(r.mean_points) as max_mean, MIN(r.mean_points) as min_mean
    FROM reports r WHERE r.status='approved'`;
  q = filter(q, req.query, p);
  const row = db.prepare(q).get(...p) || {};
  res.json({
    avg_mean: parseFloat((row.avg_mean || 0).toFixed(2)),
    max_mean: parseFloat((row.max_mean || 0).toFixed(2)),
    min_mean: parseFloat((row.min_mean || 0).toFixed(2)),
    avg_level: meanPointsLevel(row.avg_mean || 0)
  });
});

module.exports = router;
