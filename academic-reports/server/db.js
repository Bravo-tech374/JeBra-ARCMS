const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'academic.db'));

// ─── Grading Engine ───────────────────────────────────────────────────────────
// Points scale: 8 (highest) → 1 (lowest)
const GRADE_SCALE = [
  { min: 90, max: 100, grade: 'A',  points: 8, level: 'Exceeding Expectations' },
  { min: 75, max: 89,  grade: 'B',  points: 7, level: 'Meeting Expectations'   },
  { min: 65, max: 74,  grade: 'C',  points: 6, level: 'Meeting Expectations'   },
  { min: 55, max: 64,  grade: 'D',  points: 5, level: 'Approaching Expectations'},
  { min: 45, max: 54,  grade: 'E',  points: 4, level: 'Approaching Expectations'},
  { min: 35, max: 44,  grade: 'F',  points: 3, level: 'Below Expectations'     },
  { min: 25, max: 34,  grade: 'G',  points: 2, level: 'Below Expectations'     },
  { min: 0,  max: 24,  grade: 'H',  points: 1, level: 'Below Expectations'     },
];

function classify(percentage) {
  const pct = parseFloat(percentage) || 0;
  for (const row of GRADE_SCALE) {
    if (pct >= row.min && pct <= row.max) return { ...row, percentage: pct.toFixed(1) };
  }
  return { grade: 'H', points: 1, level: 'Below Expectations', percentage: pct.toFixed(1) };
}

function meanPointsLevel(meanPoints) {
  if (meanPoints >= 7)   return 'Exceeding Expectations';
  if (meanPoints >= 5.5) return 'Meeting Expectations';
  if (meanPoints >= 3.5) return 'Approaching Expectations';
  return 'Below Expectations';
}

// ─── Schema ───────────────────────────────────────────────────────────────────
function init() {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS school_info (
      id      INTEGER PRIMARY KEY CHECK(id = 1),
      name    TEXT NOT NULL DEFAULT 'My School',
      email   TEXT,
      phone   TEXT,
      address TEXT,
      logo_url TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      username   TEXT UNIQUE NOT NULL,
      password   TEXT NOT NULL,
      role       TEXT NOT NULL CHECK(role IN ('admin','teacher','principal')),
      full_name  TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS academic_calendar (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      academic_year       TEXT NOT NULL,
      term                TEXT NOT NULL,
      term_end_date       TEXT,
      next_term_start     TEXT,
      UNIQUE(academic_year, term)
    );

    CREATE TABLE IF NOT EXISTS classes (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      section       TEXT NOT NULL,
      pathway       TEXT,
      academic_year TEXT NOT NULL,
      teacher_id    INTEGER REFERENCES users(id),
      UNIQUE(name, section, academic_year)
    );

    CREATE TABLE IF NOT EXISTS students (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      admission_no TEXT UNIQUE NOT NULL,
      full_name    TEXT NOT NULL,
      class_id     INTEGER REFERENCES classes(id),
      pathway      TEXT,
      date_of_birth TEXT,
      gender       TEXT,
      parent_name  TEXT,
      contact      TEXT,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      name      TEXT NOT NULL,
      code      TEXT UNIQUE NOT NULL,
      max_marks INTEGER NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS reports (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id          INTEGER NOT NULL REFERENCES students(id),
      class_id            INTEGER NOT NULL REFERENCES classes(id),
      term                TEXT NOT NULL,
      academic_year       TEXT NOT NULL,
      teacher_id          INTEGER REFERENCES users(id),
      status              TEXT NOT NULL DEFAULT 'draft'
                            CHECK(status IN ('draft','submitted','approved','rejected')),
      teacher_comment     TEXT,
      -- Aggregate summary (auto-calculated on save)
      total_marks         REAL DEFAULT 0,
      total_max_marks     REAL DEFAULT 0,
      total_points        REAL DEFAULT 0,
      mean_points         REAL DEFAULT 0,
      overall_percentage  REAL DEFAULT 0,
      overall_grade       TEXT,
      overall_level       TEXT,
      -- Normalised values
      norm_out_of_600     REAL DEFAULT 0,
      norm_out_of_56      REAL DEFAULT 0,
      norm_out_of_8       REAL DEFAULT 0,
      -- Principal validation
      principal_name      TEXT,
      principal_remarks   TEXT,
      principal_signature TEXT,
      principal_stamp     TEXT,
      principal_date      TEXT,
      approved_by         INTEGER REFERENCES users(id),
      approved_at         DATETIME,
      -- Term dates (snapshot from calendar)
      term_end_date       TEXT,
      next_term_start     TEXT,
      created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(student_id, term, academic_year)
    );

    CREATE TABLE IF NOT EXISTS marks (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id       INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      subject_id      INTEGER NOT NULL REFERENCES subjects(id),
      marks_obtained  REAL NOT NULL DEFAULT 0,
      max_marks       INTEGER NOT NULL DEFAULT 100,
      percentage      REAL,
      grade           TEXT,
      points          INTEGER,
      performance_level TEXT,
      teacher_comment TEXT,
      needs_improvement INTEGER DEFAULT 0,
      UNIQUE(report_id, subject_id)
    );
  `);

  // ── Seed defaults ──────────────────────────────────────────────────────────
  db.prepare('INSERT OR IGNORE INTO school_info (id,name,email,phone,address) VALUES (1,?,?,?,?)')
    .run('Greenfield Academy', 'info@greenfield.edu', '+1-555-0100', '123 Learning Lane, Education City');

  const admin = db.prepare('SELECT id FROM users WHERE username=?').get('admin');
  if (!admin) {
    const rows = [
      ['admin',     bcrypt.hashSync('admin123',10),     'admin',     'System Administrator'],
      ['teacher1',  bcrypt.hashSync('teacher123',10),   'teacher',   'John Smith'],
      ['principal', bcrypt.hashSync('principal123',10), 'principal', 'Dr. Jane Doe'],
    ];
    const ins = db.prepare('INSERT INTO users (username,password,role,full_name) VALUES (?,?,?,?)');
    rows.forEach(r => ins.run(...r));

    const subjects = [
      ['Mathematics','MATH',100], ['English','ENG',100], ['Science','SCI',100],
      ['Social Studies','SS',100], ['Computer Science','CS',100],
      ['Kiswahili','KIS',100],
    ];
    const insSub = db.prepare('INSERT OR IGNORE INTO subjects (name,code,max_marks) VALUES (?,?,?)');
    subjects.forEach(s => insSub.run(...s));

    db.prepare('INSERT OR IGNORE INTO classes (name,section,pathway,academic_year,teacher_id) VALUES (?,?,?,?,?)')
      .run('Grade 10','A','Sciences','2025-2026',2);

    db.prepare('INSERT OR IGNORE INTO academic_calendar (academic_year,term,term_end_date,next_term_start) VALUES (?,?,?,?)')
      .run('2025-2026','Term 1','2025-04-04','2025-05-05');
  }
}

// ─── Recalculate & persist aggregates for a report ───────────────────────────
function recalcReport(reportId) {
  const markRows = db.prepare('SELECT * FROM marks WHERE report_id=?').all(reportId);
  if (!markRows.length) return;

  let totalMarks = 0, totalMax = 0, totalPoints = 0;
  markRows.forEach(m => {
    totalMarks  += m.marks_obtained;
    totalMax    += m.max_marks;
    totalPoints += m.points || 0;
  });

  const overallPct  = totalMax > 0 ? (totalMarks / totalMax) * 100 : 0;
  const meanPoints  = markRows.length > 0 ? totalPoints / markRows.length : 0;
  const { grade, level } = classify(overallPct);

  // Normalised
  const norm600 = totalMax > 0 ? (totalMarks / totalMax) * 600 : 0;
  const norm56  = totalMax > 0 ? (totalMarks / totalMax) * 56  : 0;
  const norm8   = meanPoints;

  db.prepare(`
    UPDATE reports SET
      total_marks=?, total_max_marks=?, total_points=?, mean_points=?,
      overall_percentage=?, overall_grade=?, overall_level=?,
      norm_out_of_600=?, norm_out_of_56=?, norm_out_of_8=?,
      updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    totalMarks, totalMax, totalPoints, parseFloat(meanPoints.toFixed(2)),
    parseFloat(overallPct.toFixed(2)), grade, level,
    parseFloat(norm600.toFixed(2)), parseFloat(norm56.toFixed(2)), parseFloat(norm8.toFixed(2)),
    reportId
  );
}

module.exports = { db, init, classify, meanPointsLevel, recalcReport, GRADE_SCALE };
