const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { verifyToken, requireRole } = require('../auth');

const guard = [verifyToken, requireRole('admin')];

// School Info
router.get('/school', verifyToken, (req, res) => {
  res.json(db.prepare('SELECT * FROM school_info WHERE id=1').get() || {});
});
router.put('/school', guard, (req, res) => {
  const { name, email, phone, address, logo_url } = req.body;
  db.prepare('INSERT OR REPLACE INTO school_info (id,name,email,phone,address,logo_url) VALUES (1,?,?,?,?,?)')
    .run(name, email, phone, address, logo_url || null);
  res.json({ success: true });
});

// Users
router.get('/users', guard, (req, res) => {
  res.json(db.prepare('SELECT id,username,role,full_name,created_at FROM users').all());
});
router.post('/users', guard, (req, res) => {
  const { username, password, role, full_name } = req.body;
  if (!['admin','teacher','principal'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  try {
    const r = db.prepare('INSERT INTO users (username,password,role,full_name) VALUES (?,?,?,?)')
      .run(username, bcrypt.hashSync(password, 10), role, full_name);
    res.json({ id: r.lastInsertRowid });
  } catch { res.status(409).json({ error: 'Username already exists' }); }
});
router.put('/users/:id', guard, (req, res) => {
  const { full_name, role, password } = req.body;
  if (password) {
    db.prepare('UPDATE users SET full_name=?,role=?,password=? WHERE id=?')
      .run(full_name, role, bcrypt.hashSync(password, 10), req.params.id);
  } else {
    db.prepare('UPDATE users SET full_name=?,role=? WHERE id=?').run(full_name, role, req.params.id);
  }
  res.json({ success: true });
});
router.delete('/users/:id', guard, (req, res) => {
  db.prepare('DELETE FROM users WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// Classes
router.get('/classes', [verifyToken], (req, res) => {
  if (req.user.role === 'teacher') {
    return res.json(db.prepare('SELECT * FROM classes WHERE teacher_id=?').all(req.user.id));
  }
  res.json(db.prepare('SELECT c.*,u.full_name as teacher_name FROM classes c LEFT JOIN users u ON c.teacher_id=u.id').all());
});
router.post('/classes', guard, (req, res) => {
  const { name, section, pathway, academic_year, teacher_id } = req.body;
  try {
    const r = db.prepare('INSERT INTO classes (name,section,pathway,academic_year,teacher_id) VALUES (?,?,?,?,?)')
      .run(name, section, pathway || null, academic_year, teacher_id || null);
    res.json({ id: r.lastInsertRowid });
  } catch { res.status(409).json({ error: 'Class already exists' }); }
});
router.put('/classes/:id', guard, (req, res) => {
  const { name, section, pathway, academic_year, teacher_id } = req.body;
  db.prepare('UPDATE classes SET name=?,section=?,pathway=?,academic_year=?,teacher_id=? WHERE id=?')
    .run(name, section, pathway || null, academic_year, teacher_id || null, req.params.id);
  res.json({ success: true });
});
router.delete('/classes/:id', guard, (req, res) => {
  db.prepare('DELETE FROM classes WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// Subjects
router.get('/subjects', verifyToken, (req, res) => {
  res.json(db.prepare('SELECT * FROM subjects ORDER BY name').all());
});
router.post('/subjects', guard, (req, res) => {
  const { name, code, max_marks } = req.body;
  try {
    const r = db.prepare('INSERT INTO subjects (name,code,max_marks) VALUES (?,?,?)').run(name, code, max_marks || 100);
    res.json({ id: r.lastInsertRowid });
  } catch { res.status(409).json({ error: 'Subject code exists' }); }
});
router.put('/subjects/:id', guard, (req, res) => {
  const { name, code, max_marks } = req.body;
  db.prepare('UPDATE subjects SET name=?,code=?,max_marks=? WHERE id=?').run(name, code, max_marks, req.params.id);
  res.json({ success: true });
});
router.delete('/subjects/:id', guard, (req, res) => {
  db.prepare('DELETE FROM subjects WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// Students
router.get('/students', verifyToken, (req, res) => {
  const { class_id } = req.query;
  let q = 'SELECT s.*,c.name as class_name,c.section,c.academic_year FROM students s LEFT JOIN classes c ON s.class_id=c.id';
  const params = [];
  if (class_id) { q += ' WHERE s.class_id=?'; params.push(class_id); }
  q += ' ORDER BY s.full_name';
  res.json(db.prepare(q).all(...params));
});
router.post('/students', guard, (req, res) => {
  const { admission_no, full_name, class_id, pathway, date_of_birth, gender, parent_name, contact } = req.body;
  try {
    const r = db.prepare('INSERT INTO students (admission_no,full_name,class_id,pathway,date_of_birth,gender,parent_name,contact) VALUES (?,?,?,?,?,?,?,?)')
      .run(admission_no, full_name, class_id, pathway || null, date_of_birth, gender, parent_name, contact);
    res.json({ id: r.lastInsertRowid });
  } catch { res.status(409).json({ error: 'Admission number exists' }); }
});
router.put('/students/:id', guard, (req, res) => {
  const { admission_no, full_name, class_id, pathway, date_of_birth, gender, parent_name, contact } = req.body;
  db.prepare('UPDATE students SET admission_no=?,full_name=?,class_id=?,pathway=?,date_of_birth=?,gender=?,parent_name=?,contact=? WHERE id=?')
    .run(admission_no, full_name, class_id, pathway || null, date_of_birth, gender, parent_name, contact, req.params.id);
  res.json({ success: true });
});
router.delete('/students/:id', guard, (req, res) => {
  db.prepare('DELETE FROM students WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// Academic Calendar
router.get('/calendar', verifyToken, (req, res) => {
  res.json(db.prepare('SELECT * FROM academic_calendar ORDER BY academic_year,term').all());
});
router.post('/calendar', guard, (req, res) => {
  const { academic_year, term, term_end_date, next_term_start } = req.body;
  try {
    const r = db.prepare('INSERT INTO academic_calendar (academic_year,term,term_end_date,next_term_start) VALUES (?,?,?,?)')
      .run(academic_year, term, term_end_date, next_term_start);
    res.json({ id: r.lastInsertRowid });
  } catch { res.status(409).json({ error: 'Calendar entry exists' }); }
});
router.put('/calendar/:id', guard, (req, res) => {
  const { academic_year, term, term_end_date, next_term_start } = req.body;
  db.prepare('UPDATE academic_calendar SET academic_year=?,term=?,term_end_date=?,next_term_start=? WHERE id=?')
    .run(academic_year, term, term_end_date, next_term_start, req.params.id);
  res.json({ success: true });
});
router.delete('/calendar/:id', guard, (req, res) => {
  db.prepare('DELETE FROM academic_calendar WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
