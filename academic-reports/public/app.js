// ── Auth helpers ──────────────────────────────────────────────────────────────
const token    = () => localStorage.getItem('token');
const role     = () => localStorage.getItem('role');
const userName = () => localStorage.getItem('full_name');
const userId   = () => localStorage.getItem('user_id');

if (!token()) window.location.href = '/index.html';

async function api(method, path, body) {
  const opts = { method, headers: { 'Authorization': `Bearer ${token()}`, 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch('/api' + path, opts);
  if (res.status === 401) { logout(); return; }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) return res.json();
  return res;
}

function logout() {
  localStorage.clear();
  window.location.href = '/index.html';
}

// ── Navigation config ─────────────────────────────────────────────────────────
const NAV = {
  admin: [
    { id: 'dashboard',  icon: '🏠', label: 'Dashboard' },
    { section: 'Management' },
    { id: 'school',     icon: '🏫', label: 'School Info' },
    { id: 'users',      icon: '👥', label: 'Users' },
    { id: 'classes',    icon: '🎓', label: 'Classes' },
    { id: 'subjects',   icon: '📖', label: 'Subjects' },
    { id: 'students',   icon: '🧑‍🎓', label: 'Students' },
    { id: 'calendar',   icon: '📅', label: 'Academic Calendar' },
    { section: 'Reports' },
    { id: 'reports',    icon: '📋', label: 'All Reports' },
    { id: 'analytics',  icon: '📊', label: 'Analytics' },
    { section: 'Account' },
    { id: 'profile',    icon: '🔑', label: 'My Profile' },
  ],
  teacher: [
    { id: 'dashboard',  icon: '🏠', label: 'Dashboard' },
    { section: 'Reports' },
    { id: 'reports',    icon: '📋', label: 'My Reports' },
    { id: 'new-report', icon: '➕', label: 'New Report' },
    { section: 'Data' },
    { id: 'students',   icon: '🧑‍🎓', label: 'Students' },
    { id: 'analytics',  icon: '📊', label: 'Analytics' },
    { section: 'Account' },
    { id: 'profile',    icon: '🔑', label: 'My Profile' },
  ],
  principal: [
    { id: 'dashboard',  icon: '🏠', label: 'Dashboard' },
    { section: 'Approvals' },
    { id: 'approvals',  icon: '✅', label: 'Pending Approvals' },
    { id: 'reports',    icon: '📋', label: 'All Reports' },
    { section: 'Insights' },
    { id: 'analytics',  icon: '📊', label: 'Analytics' },
    { section: 'Account' },
    { id: 'profile',    icon: '🔑', label: 'My Profile' },
  ]
};

// ── Bootstrap ─────────────────────────────────────────────────────────────────
document.getElementById('nav-user-name').textContent = userName();
document.getElementById('nav-user-role').textContent = role()?.charAt(0).toUpperCase() + role()?.slice(1);

(async () => {
  const school = await api('GET', '/admin/school');
  document.getElementById('school-name-sidebar').textContent = school?.name || '';
  document.title = school?.name || 'Academic Reports';
  buildNav();
  navigate('dashboard');
})();

function buildNav() {
  const nav = document.getElementById('nav-links');
  nav.innerHTML = '';
  (NAV[role()] || []).forEach(item => {
    if (item.section) {
      const d = document.createElement('div');
      d.className = 'section-label';
      d.textContent = item.section;
      nav.appendChild(d);
    } else {
      const a = document.createElement('a');
      a.id = 'nav-' + item.id;
      a.innerHTML = `${item.icon} ${item.label}`;
      a.onclick = () => navigate(item.id);
      nav.appendChild(a);
    }
  });
}

function navigate(page) {
  document.querySelectorAll('#nav-links a').forEach(a => a.classList.remove('active'));
  const el = document.getElementById('nav-' + page);
  if (el) el.classList.add('active');
  document.getElementById('page-title').textContent =
    (NAV[role()] || []).find(n => n.id === page)?.label || page;
  const content = document.getElementById('content');
  content.innerHTML = '<p class="text-muted">Loading...</p>';
  PAGES[page]?.();
}

// ── Modal helpers ─────────────────────────────────────────────────────────────
function openModal(title, bodyHtml, footerHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-footer').innerHTML = footerHtml || '<button class="btn btn-secondary" onclick="closeModal()">Close</button>';
  document.getElementById('modal-overlay').classList.add('open');
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('open'); }
document.getElementById('modal-overlay').addEventListener('click', e => { if (e.target.id === 'modal-overlay') closeModal(); });

function toast(msg, type = 'success') {
  const d = document.createElement('div');
  d.className = `alert alert-${type}`;
  d.style.cssText = 'position:fixed;top:20px;right:20px;z-index:9999;min-width:260px;box-shadow:0 4px 12px rgba(0,0,0,.15)';
  d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 3000);
}

// ── Grade badge helper ────────────────────────────────────────────────────────
function levelBadge(level) {
  const map = {
    'Exceeding Expectations': 'badge-success',
    'Meeting Expectations':   'badge-info',
    'Approaching Expectations':'badge-warn',
    'Below Expectations':     'badge-danger',
  };
  return `<span class="badge ${map[level] || 'badge-draft'}">${level || '—'}</span>`;
}
function statusBadge(s) {
  return `<span class="badge badge-${s}">${s}</span>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════
async function pageDashboard() {
  const [statusData, school] = await Promise.all([
    api('GET', '/analytics/report-status'),
    api('GET', '/admin/school'),
  ]);
  const counts = { draft: 0, submitted: 0, approved: 0, rejected: 0 };
  (statusData || []).forEach(r => { counts[r.status] = r.count; });
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  document.getElementById('content').innerHTML = `
    <div class="card" style="background:linear-gradient(135deg,#1a2a4a,#2e5090);color:#fff;padding:28px 32px;margin-bottom:24px">
      <h2 style="font-size:1.5rem;margin-bottom:4px">${school?.name || 'Academic Report System'}</h2>
      <p style="opacity:.8">${school?.address || ''} &nbsp;|&nbsp; ${school?.email || ''} &nbsp;|&nbsp; ${school?.phone || ''}</p>
    </div>
    <div class="grid-4">
      <div class="stat-card"><div class="val">${total}</div><div class="lbl">Total Reports</div></div>
      <div class="stat-card"><div class="val" style="color:#856404">${counts.submitted}</div><div class="lbl">Pending Approval</div></div>
      <div class="stat-card"><div class="val" style="color:#0a5c36">${counts.approved}</div><div class="lbl">Approved</div></div>
      <div class="stat-card"><div class="val" style="color:#842029">${counts.rejected}</div><div class="lbl">Rejected / Draft</div></div>
    </div>
    <div class="grid-2 mt-2">
      <div class="card">
        <h3>Report Status Overview</h3>
        <canvas id="statusChart"></canvas>
      </div>
      <div class="card">
        <h3>Quick Actions</h3>
        ${role() === 'teacher' ? `
          <p class="text-muted mb-2">Create and manage student reports for your classes.</p>
          <button class="btn btn-primary mt-2" onclick="navigate('new-report')">➕ New Report</button>
          <button class="btn btn-outline mt-2" style="margin-left:8px" onclick="navigate('reports')">📋 My Reports</button>
        ` : role() === 'principal' ? `
          <p class="text-muted">You have <strong>${counts.submitted}</strong> report(s) awaiting your approval.</p>
          <button class="btn btn-warning mt-2" onclick="navigate('approvals')">✅ Review Approvals</button>
        ` : `
          <p class="text-muted">Manage the system: users, classes, students, and subjects.</p>
          <button class="btn btn-primary mt-2" onclick="navigate('students')">🧑‍🎓 Manage Students</button>
          <button class="btn btn-outline mt-2" style="margin-left:8px" onclick="navigate('analytics')">📊 Analytics</button>
        `}
      </div>
    </div>
  `;

  new Chart(document.getElementById('statusChart'), {
    type: 'doughnut',
    data: {
      labels: ['Draft', 'Submitted', 'Approved', 'Rejected'],
      datasets: [{ data: [counts.draft, counts.submitted, counts.approved, counts.rejected],
        backgroundColor: ['#adb5bd','#ffc107','#198754','#dc3545'] }]
    },
    options: { plugins: { legend: { position: 'bottom' } } }
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: SCHOOL INFO
// ═══════════════════════════════════════════════════════════════════════════════
async function pageSchool() {
  const s = await api('GET', '/admin/school');
  document.getElementById('content').innerHTML = `
    <div class="card" style="max-width:560px">
      <h3>Institution Details</h3>
      <div class="form-group"><label>School Name</label><input id="s-name" value="${s?.name||''}"></div>
      <div class="form-group"><label>Email</label><input id="s-email" type="email" value="${s?.email||''}"></div>
      <div class="form-group"><label>Telephone</label><input id="s-phone" value="${s?.phone||''}"></div>
      <div class="form-group"><label>Address</label><textarea id="s-address">${s?.address||''}</textarea></div>
      <button class="btn btn-primary" onclick="saveSchool()">💾 Save</button>
    </div>
  `;
}
async function saveSchool() {
  await api('PUT', '/admin/school', {
    name: document.getElementById('s-name').value,
    email: document.getElementById('s-email').value,
    phone: document.getElementById('s-phone').value,
    address: document.getElementById('s-address').value,
  });
  toast('School info saved');
  document.getElementById('school-name-sidebar').textContent = document.getElementById('s-name').value;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: USERS
// ═══════════════════════════════════════════════════════════════════════════════
async function pageUsers() {
  const users = await api('GET', '/admin/users');
  document.getElementById('content').innerHTML = `
    <div class="card">
      <div class="flex-between">
        <h3>System Users</h3>
        <button class="btn btn-primary btn-sm" onclick="openUserModal()">➕ Add User</button>
      </div>
      <div class="table-wrap mt-2">
        <table>
          <thead><tr><th>#</th><th>Full Name</th><th>Username</th><th>Role</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>
            ${(users||[]).map((u,i) => `
              <tr>
                <td>${i+1}</td><td>${u.full_name}</td><td>${u.username}</td>
                <td><span class="badge badge-info">${u.role}</span></td>
                <td>${u.created_at?.slice(0,10)||''}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="openUserModal(${JSON.stringify(u).replace(/"/g,'&quot;')})">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id})">Del</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}
function openUserModal(u) {
  openModal(u ? 'Edit User' : 'Add User', `
    <div class="form-group"><label>Full Name</label><input id="u-name" value="${u?.full_name||''}"></div>
    <div class="form-group"><label>Username</label><input id="u-uname" value="${u?.username||''}"></div>
    <div class="form-group"><label>Password ${u?'(leave blank to keep)':''}</label><input id="u-pass" type="password"></div>
    <div class="form-group"><label>Role</label>
      <select id="u-role">
        <option value="admin" ${u?.role==='admin'?'selected':''}>Admin</option>
        <option value="teacher" ${u?.role==='teacher'?'selected':''}>Teacher</option>
        <option value="principal" ${u?.role==='principal'?'selected':''}>Principal</option>
      </select>
    </div>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveUser(${u?.id||'null'})">Save</button>`
  );
}
async function saveUser(id) {
  const body = {
    full_name: document.getElementById('u-name').value,
    username:  document.getElementById('u-uname').value,
    role:      document.getElementById('u-role').value,
    password:  document.getElementById('u-pass').value || undefined,
  };
  const res = id ? await api('PUT', `/admin/users/${id}`, body) : await api('POST', '/admin/users', body);
  if (res?.error) { toast(res.error, 'danger'); return; }
  closeModal(); toast('User saved'); pageUsers();
}
async function deleteUser(id) {
  if (!confirm('Delete this user?')) return;
  await api('DELETE', `/admin/users/${id}`);
  toast('User deleted'); pageUsers();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: CLASSES
// ═══════════════════════════════════════════════════════════════════════════════
async function pageClasses() {
  const [classes, users] = await Promise.all([api('GET', '/admin/classes'), api('GET', '/admin/users')]);
  const teachers = (users||[]).filter(u => u.role === 'teacher');
  document.getElementById('content').innerHTML = `
    <div class="card">
      <div class="flex-between">
        <h3>Classes</h3>
        <button class="btn btn-primary btn-sm" onclick="openClassModal(null, ${JSON.stringify(teachers).replace(/"/g,'&quot;')})">➕ Add Class</button>
      </div>
      <div class="table-wrap mt-2">
        <table>
          <thead><tr><th>#</th><th>Class</th><th>Section</th><th>Pathway</th><th>Year</th><th>Teacher</th><th>Actions</th></tr></thead>
          <tbody>
            ${(classes||[]).map((c,i) => `
              <tr>
                <td>${i+1}</td><td>${c.name}</td><td>${c.section}</td>
                <td>${c.pathway||'—'}</td><td>${c.academic_year}</td><td>${c.teacher_name||'—'}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="openClassModal(${JSON.stringify(c).replace(/"/g,'&quot;')}, ${JSON.stringify(teachers).replace(/"/g,'&quot;')})">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteClass(${c.id})">Del</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}
function openClassModal(c, teachers) {
  const opts = (teachers||[]).map(t => `<option value="${t.id}" ${c?.teacher_id==t.id?'selected':''}>${t.full_name}</option>`).join('');
  openModal(c ? 'Edit Class' : 'Add Class', `
    <div class="grid-2">
      <div class="form-group"><label>Class Name</label><input id="c-name" value="${c?.name||''}"></div>
      <div class="form-group"><label>Section</label><input id="c-section" value="${c?.section||''}"></div>
      <div class="form-group"><label>Pathway</label><input id="c-pathway" value="${c?.pathway||''}"></div>
      <div class="form-group"><label>Academic Year</label><input id="c-year" value="${c?.academic_year||'2025-2026'}"></div>
    </div>
    <div class="form-group"><label>Assigned Teacher</label><select id="c-teacher"><option value="">— None —</option>${opts}</select></div>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveClass(${c?.id||'null'})">Save</button>`
  );
}
async function saveClass(id) {
  const body = {
    name: document.getElementById('c-name').value,
    section: document.getElementById('c-section').value,
    pathway: document.getElementById('c-pathway').value,
    academic_year: document.getElementById('c-year').value,
    teacher_id: document.getElementById('c-teacher').value || null,
  };
  const res = id ? await api('PUT', `/admin/classes/${id}`, body) : await api('POST', '/admin/classes', body);
  if (res?.error) { toast(res.error, 'danger'); return; }
  closeModal(); toast('Class saved'); pageClasses();
}
async function deleteClass(id) {
  if (!confirm('Delete this class?')) return;
  await api('DELETE', `/admin/classes/${id}`);
  toast('Class deleted'); pageClasses();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: SUBJECTS
// ═══════════════════════════════════════════════════════════════════════════════
async function pageSubjects() {
  const subjects = await api('GET', '/admin/subjects');
  document.getElementById('content').innerHTML = `
    <div class="card">
      <div class="flex-between">
        <h3>Subjects</h3>
        <button class="btn btn-primary btn-sm" onclick="openSubjectModal()">➕ Add Subject</button>
      </div>
      <div class="table-wrap mt-2">
        <table>
          <thead><tr><th>#</th><th>Subject Name</th><th>Code</th><th>Max Marks</th><th>Actions</th></tr></thead>
          <tbody>
            ${(subjects||[]).map((s,i) => `
              <tr>
                <td>${i+1}</td><td>${s.name}</td><td>${s.code}</td><td>${s.max_marks}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="openSubjectModal(${JSON.stringify(s).replace(/"/g,'&quot;')})">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteSubject(${s.id})">Del</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}
function openSubjectModal(s) {
  openModal(s ? 'Edit Subject' : 'Add Subject', `
    <div class="form-group"><label>Subject Name</label><input id="sub-name" value="${s?.name||''}"></div>
    <div class="form-group"><label>Code</label><input id="sub-code" value="${s?.code||''}"></div>
    <div class="form-group"><label>Max Marks</label><input id="sub-max" type="number" value="${s?.max_marks||100}"></div>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveSubject(${s?.id||'null'})">Save</button>`
  );
}
async function saveSubject(id) {
  const body = { name: document.getElementById('sub-name').value, code: document.getElementById('sub-code').value, max_marks: +document.getElementById('sub-max').value };
  const res = id ? await api('PUT', `/admin/subjects/${id}`, body) : await api('POST', '/admin/subjects', body);
  if (res?.error) { toast(res.error, 'danger'); return; }
  closeModal(); toast('Subject saved'); pageSubjects();
}
async function deleteSubject(id) {
  if (!confirm('Delete this subject?')) return;
  await api('DELETE', `/admin/subjects/${id}`);
  toast('Subject deleted'); pageSubjects();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: STUDENTS
// ═══════════════════════════════════════════════════════════════════════════════
async function pageStudents() {
  const [students, classes] = await Promise.all([api('GET', '/admin/students'), api('GET', '/admin/classes')]);
  document.getElementById('content').innerHTML = `
    <div class="card">
      <div class="flex-between">
        <h3>Students</h3>
        ${role() === 'admin' ? `<button class="btn btn-primary btn-sm" onclick="openStudentModal(null, ${JSON.stringify(classes).replace(/"/g,'&quot;')})">➕ Add Student</button>` : ''}
      </div>
      <div class="table-wrap mt-2">
        <table>
          <thead><tr><th>#</th><th>Admission No</th><th>Full Name</th><th>Class</th><th>Pathway</th><th>Gender</th><th>Parent</th><th>Contact</th>${role()==='admin'?'<th>Actions</th>':''}</tr></thead>
          <tbody>
            ${(students||[]).map((s,i) => `
              <tr>
                <td>${i+1}</td><td>${s.admission_no}</td><td>${s.full_name}</td>
                <td>${s.class_name||'—'} ${s.section||''}</td>
                <td>${s.pathway||'—'}</td><td>${s.gender||'—'}</td>
                <td>${s.parent_name||'—'}</td><td>${s.contact||'—'}</td>
                ${role()==='admin'?`<td>
                  <button class="btn btn-warning btn-sm" onclick="openStudentModal(${JSON.stringify(s).replace(/"/g,'&quot;')}, ${JSON.stringify(classes).replace(/"/g,'&quot;')})">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteStudent(${s.id})">Del</button>
                </td>`:''}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}
function openStudentModal(s, classes) {
  const opts = (classes||[]).map(c => `<option value="${c.id}" ${s?.class_id==c.id?'selected':''}>${c.name} ${c.section} (${c.academic_year})</option>`).join('');
  openModal(s ? 'Edit Student' : 'Add Student', `
    <div class="grid-2">
      <div class="form-group"><label>Admission No</label><input id="st-adm" value="${s?.admission_no||''}"></div>
      <div class="form-group"><label>Full Name</label><input id="st-name" value="${s?.full_name||''}"></div>
      <div class="form-group"><label>Class</label><select id="st-class"><option value="">— Select —</option>${opts}</select></div>
      <div class="form-group"><label>Pathway</label><input id="st-pathway" value="${s?.pathway||''}"></div>
      <div class="form-group"><label>Date of Birth</label><input id="st-dob" type="date" value="${s?.date_of_birth||''}"></div>
      <div class="form-group"><label>Gender</label>
        <select id="st-gender">
          <option value="">— Select —</option>
          <option value="Male" ${s?.gender==='Male'?'selected':''}>Male</option>
          <option value="Female" ${s?.gender==='Female'?'selected':''}>Female</option>
        </select>
      </div>
      <div class="form-group"><label>Parent/Guardian</label><input id="st-parent" value="${s?.parent_name||''}"></div>
      <div class="form-group"><label>Contact</label><input id="st-contact" value="${s?.contact||''}"></div>
    </div>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveStudent(${s?.id||'null'})">Save</button>`
  );
}
async function saveStudent(id) {
  const body = {
    admission_no: document.getElementById('st-adm').value,
    full_name:    document.getElementById('st-name').value,
    class_id:     document.getElementById('st-class').value || null,
    pathway:      document.getElementById('st-pathway').value,
    date_of_birth:document.getElementById('st-dob').value,
    gender:       document.getElementById('st-gender').value,
    parent_name:  document.getElementById('st-parent').value,
    contact:      document.getElementById('st-contact').value,
  };
  const res = id ? await api('PUT', `/admin/students/${id}`, body) : await api('POST', '/admin/students', body);
  if (res?.error) { toast(res.error, 'danger'); return; }
  closeModal(); toast('Student saved'); pageStudents();
}
async function deleteStudent(id) {
  if (!confirm('Delete this student?')) return;
  await api('DELETE', `/admin/students/${id}`);
  toast('Student deleted'); pageStudents();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: ACADEMIC CALENDAR
// ═══════════════════════════════════════════════════════════════════════════════
async function pageCalendar() {
  const cal = await api('GET', '/admin/calendar');
  document.getElementById('content').innerHTML = `
    <div class="card">
      <div class="flex-between">
        <h3>Academic Calendar</h3>
        <button class="btn btn-primary btn-sm" onclick="openCalModal()">➕ Add Term</button>
      </div>
      <div class="table-wrap mt-2">
        <table>
          <thead><tr><th>#</th><th>Academic Year</th><th>Term</th><th>Term End Date</th><th>Next Term Starts</th><th>Actions</th></tr></thead>
          <tbody>
            ${(cal||[]).map((c,i) => `
              <tr>
                <td>${i+1}</td><td>${c.academic_year}</td><td>${c.term}</td>
                <td>${c.term_end_date||'—'}</td><td>${c.next_term_start||'—'}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="openCalModal(${JSON.stringify(c).replace(/"/g,'&quot;')})">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteCal(${c.id})">Del</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}
function openCalModal(c) {
  openModal(c ? 'Edit Term' : 'Add Term', `
    <div class="grid-2">
      <div class="form-group"><label>Academic Year</label><input id="cal-year" value="${c?.academic_year||'2025-2026'}"></div>
      <div class="form-group"><label>Term</label><input id="cal-term" value="${c?.term||'Term 1'}"></div>
      <div class="form-group"><label>Term End Date</label><input id="cal-end" type="date" value="${c?.term_end_date||''}"></div>
      <div class="form-group"><label>Next Term Start</label><input id="cal-next" type="date" value="${c?.next_term_start||''}"></div>
    </div>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveCal(${c?.id||'null'})">Save</button>`
  );
}
async function saveCal(id) {
  const body = { academic_year: document.getElementById('cal-year').value, term: document.getElementById('cal-term').value, term_end_date: document.getElementById('cal-end').value, next_term_start: document.getElementById('cal-next').value };
  const res = id ? await api('PUT', `/admin/calendar/${id}`, body) : await api('POST', '/admin/calendar', body);
  if (res?.error) { toast(res.error, 'danger'); return; }
  closeModal(); toast('Calendar saved'); pageCalendar();
}
async function deleteCal(id) {
  if (!confirm('Delete this calendar entry?')) return;
  await api('DELETE', `/admin/calendar/${id}`);
  toast('Deleted'); pageCalendar();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: REPORTS LIST
// ═══════════════════════════════════════════════════════════════════════════════
async function pageReports() {
  const reports = await api('GET', '/reports');
  document.getElementById('content').innerHTML = `
    <div class="card">
      <div class="flex-between">
        <h3>Reports</h3>
        ${role()==='teacher' ? `<button class="btn btn-primary btn-sm" onclick="navigate('new-report')">➕ New Report</button>` : ''}
      </div>
      <div class="table-wrap mt-2">
        <table>
          <thead><tr><th>#</th><th>Student</th><th>Adm No</th><th>Class</th><th>Term</th><th>Year</th><th>%</th><th>Grade</th><th>Level</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${(reports||[]).map((r,i) => `
              <tr>
                <td>${i+1}</td>
                <td>${r.student_name}</td>
                <td>${r.admission_no}</td>
                <td>${r.class_name} ${r.section}</td>
                <td>${r.term}</td>
                <td>${r.academic_year}</td>
                <td>${r.overall_percentage||'—'}%</td>
                <td><strong>${r.overall_grade||'—'}</strong></td>
                <td>${levelBadge(r.overall_level)}</td>
                <td>${statusBadge(r.status)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" onclick="viewReport(${r.id})">View</button>
                  ${role()==='teacher' && (r.status==='draft'||r.status==='rejected') ? `
                    <button class="btn btn-warning btn-sm" onclick="editReport(${r.id})">✏ Edit</button>
                    <button class="btn btn-success btn-sm" onclick="submitReport(${r.id})">Submit</button>
                  ` : ''}
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

async function submitReport(id) {
  if (!confirm('Submit this report for principal approval?')) return;
  const res = await api('POST', `/reports/${id}/submit`);
  if (res?.error) { toast(res.error, 'danger'); return; }
  toast('Report submitted for approval'); pageReports();
}

// ── Edit existing report — loads full data into the marks entry form ──────────
async function editReport(id) {
  const [r, subjects, classes] = await Promise.all([
    api('GET', `/reports/${id}`),
    api('GET', '/admin/subjects'),
    api('GET', '/admin/classes'),
  ]);
  if (!r || r.error) { toast('Could not load report', 'danger'); return; }
  if (r.status === 'approved') { toast('Approved reports cannot be edited', 'danger'); return; }

  _reportSubjects = subjects || [];
  _editingReportId = id;

  // Build existing marks map for quick lookup
  const existingMarks = {};
  (r.marks || []).forEach(m => { existingMarks[m.subject_id] = m; });

  document.getElementById('page-title').textContent = 'Edit Report';
  document.getElementById('content').innerHTML = `
    <div class="card">
      <div class="flex-between" style="margin-bottom:16px">
        <div>
          <h3>✏ Edit Marks — ${r.student_name}</h3>
          <p class="text-muted">${r.class_name} ${r.section} &nbsp;·&nbsp; ${r.term} ${r.academic_year} &nbsp;·&nbsp; Adm: ${r.admission_no}</p>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="navigate('reports')">← Back</button>
      </div>

      <div class="alert alert-warn" style="margin-bottom:16px">
        Editing will reset this report to <strong>Draft</strong> status and require re-submission for approval.
      </div>

      <div class="form-group">
        <label>Teacher's General Comment</label>
        <textarea id="r-comment" rows="2">${r.teacher_comment || ''}</textarea>
      </div>

      <h4 style="margin:16px 0 10px;color:#1a2a4a">Subject Marks</h4>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Subject</th><th>Marks Obtained</th><th>Max Marks</th>
              <th>%</th><th>Grade</th><th>Points</th><th>Level</th><th>Comment</th>
            </tr>
          </thead>
          <tbody>
            ${_reportSubjects.map(s => {
              const ex = existingMarks[s.id];
              const obt = ex ? ex.marks_obtained : 0;
              const max = ex ? ex.max_marks : s.max_marks;
              const cmt = ex ? (ex.teacher_comment || '') : '';
              return `
              <tr id="mrow-${s.id}">
                <td><strong>${s.name}</strong></td>
                <td><input type="number" min="0" max="${max}" value="${obt}" style="width:75px"
                     oninput="calcRow(${s.id},${max})" id="m-obt-${s.id}"></td>
                <td><input type="number" value="${max}" style="width:65px"
                     oninput="calcRow(${s.id},null)" id="m-max-${s.id}"></td>
                <td id="m-pct-${s.id}">—</td>
                <td id="m-grade-${s.id}">—</td>
                <td id="m-pts-${s.id}">—</td>
                <td id="m-lvl-${s.id}">—</td>
                <td><input type="text" placeholder="Comment..." style="width:150px" id="m-cmt-${s.id}" value="${cmt}"></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div id="r-summary" style="margin-top:16px;padding:14px;background:#f5f7fa;border-radius:8px">
        <div class="grid-4">
          <div><strong>Total:</strong> <span id="sum-total">—</span></div>
          <div><strong>%:</strong> <span id="sum-pct">—</span></div>
          <div><strong>Grade:</strong> <span id="sum-grade">—</span></div>
          <div><strong>Mean Pts:</strong> <span id="sum-mean">—</span></div>
        </div>
        <div style="margin-top:8px"><strong>Level:</strong> <span id="sum-level">—</span></div>
      </div>

      <div style="margin-top:20px;display:flex;gap:10px">
        <button class="btn btn-primary" onclick="updateReport()">💾 Save Changes</button>
        <button class="btn btn-success" onclick="updateAndSubmitReport()">✅ Save & Submit</button>
        <button class="btn btn-secondary" onclick="navigate('reports')">Cancel</button>
      </div>
    </div>`;

  // Trigger live calculations for all rows
  _reportSubjects.forEach(s => calcRow(s.id, existingMarks[s.id]?.max_marks || s.max_marks));
}

let _editingReportId = null;

async function updateReport(andSubmit = false) {
  const teacher_comment = document.getElementById('r-comment').value;
  const marks = _reportSubjects.map(s => ({
    subject_id:      s.id,
    marks_obtained:  parseFloat(document.getElementById(`m-obt-${s.id}`)?.value) || 0,
    max_marks:       parseFloat(document.getElementById(`m-max-${s.id}`)?.value) || s.max_marks,
    teacher_comment: document.getElementById(`m-cmt-${s.id}`)?.value || '',
  }));

  const res = await api('PUT', `/reports/${_editingReportId}`, { teacher_comment, marks });
  if (res?.error) { toast(res.error, 'danger'); return; }

  if (andSubmit) {
    const sub = await api('POST', `/reports/${_editingReportId}/submit`);
    if (sub?.error) { toast(sub.error, 'danger'); return; }
    toast('Report updated and submitted for approval');
  } else {
    toast('Marks updated successfully');
  }
  _editingReportId = null;
  navigate('reports');
}

async function updateAndSubmitReport() { await updateReport(true); }

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: VIEW REPORT (full detail + print)
// ═══════════════════════════════════════════════════════════════════════════════
async function viewReport(id) {
  const r = await api('GET', `/reports/${id}`);
  if (!r || r.error) { toast('Could not load report', 'danger'); return; }

  const marksRows = (r.marks||[]).map(m => `
    <tr style="${m.needs_improvement ? 'background:#fff5f5' : ''}">
      <td>${m.subject_name}</td>
      <td>${m.marks_obtained} / ${m.max_marks}</td>
      <td>${m.percentage}%</td>
      <td><strong>${m.grade}</strong></td>
      <td>${m.points}</td>
      <td>${levelBadge(m.performance_level)}</td>
      <td>${m.teacher_comment||'—'}</td>
      <td>${m.needs_improvement ? '<span class="flag-improve">⚠ Needs Improvement</span>' : '✓'}</td>
    </tr>`).join('');

  openModal(`Report: ${r.student_name}`, `
    <!-- School Header -->
    <div style="text-align:center;border-bottom:2px solid #1a2a4a;padding-bottom:12px;margin-bottom:16px">
      <h2 style="color:#1a2a4a;font-size:1.3rem">${r.school?.name||''}</h2>
      <p style="color:#555;font-size:0.85rem">${r.school?.address||''} | ${r.school?.phone||''} | ${r.school?.email||''}</p>
      <h3 style="margin-top:8px;color:#2e5090">STUDENT ACADEMIC REPORT</h3>
    </div>

    <!-- Student Profile -->
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px;font-size:0.88rem">
      <div><strong>Student Name:</strong> ${r.student_name}</div>
      <div><strong>Admission No:</strong> ${r.admission_no}</div>
      <div><strong>Class:</strong> ${r.class_name} ${r.section}</div>
      <div><strong>Pathway:</strong> ${r.student_pathway||r.class_pathway||'—'}</div>
      <div><strong>Term:</strong> ${r.term}</div>
      <div><strong>Academic Year:</strong> ${r.academic_year}</div>
      <div><strong>Gender:</strong> ${r.gender||'—'}</div>
      <div><strong>Parent/Guardian:</strong> ${r.parent_name||'—'}</div>
    </div>

    <!-- Subject Marks -->
    <h4 style="margin-bottom:8px;color:#1a2a4a">Subject Performance</h4>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Subject</th><th>Marks</th><th>%</th><th>Grade</th><th>Points</th><th>Level</th><th>Comment</th><th>Alert</th></tr></thead>
        <tbody>${marksRows}</tbody>
      </table>
    </div>

    <!-- Aggregate Summary -->
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0;text-align:center">
      <div style="background:#f5f7fa;border-radius:8px;padding:12px">
        <div style="font-size:1.4rem;font-weight:700;color:#2e5090">${r.overall_percentage}%</div>
        <div style="font-size:0.78rem;color:#666">Overall %</div>
      </div>
      <div style="background:#f5f7fa;border-radius:8px;padding:12px">
        <div style="font-size:1.4rem;font-weight:700;color:#2e5090">${r.overall_grade}</div>
        <div style="font-size:0.78rem;color:#666">Grade</div>
      </div>
      <div style="background:#f5f7fa;border-radius:8px;padding:12px">
        <div style="font-size:1.4rem;font-weight:700;color:#2e5090">${r.mean_points}</div>
        <div style="font-size:0.78rem;color:#666">Mean Points</div>
      </div>
      <div style="background:#f5f7fa;border-radius:8px;padding:12px">
        <div style="font-size:0.9rem;font-weight:700;color:#2e5090">${r.overall_level}</div>
        <div style="font-size:0.78rem;color:#666">Performance Level</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;text-align:center;font-size:0.82rem">
      <div style="background:#eef2ff;border-radius:6px;padding:8px"><strong>${r.total_marks} / ${r.total_max_marks}</strong><br>Total Marks</div>
      <div style="background:#eef2ff;border-radius:6px;padding:8px"><strong>${r.norm_out_of_600?.toFixed(1)}</strong> / 600<br>Normalised</div>
      <div style="background:#eef2ff;border-radius:6px;padding:8px"><strong>${r.norm_out_of_56?.toFixed(1)}</strong> / 56<br>Normalised</div>
    </div>

    <!-- Performance Chart -->
    <h4 style="margin-bottom:8px;color:#1a2a4a">Subject Performance Graph</h4>
    <canvas id="reportChart" style="max-height:220px;margin-bottom:16px"></canvas>

    <!-- Principal Remarks -->
    <div style="border:1.5px solid #2e5090;border-radius:8px;padding:16px;margin-bottom:12px">
      <h4 style="color:#1a2a4a;margin-bottom:8px">Principal's Remarks</h4>
      <p style="font-style:italic;color:#333">${r.principal_remarks || '<em style="color:#999">Pending approval</em>'}</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;font-size:0.82rem">
        <div><strong>Principal:</strong> ${r.principal_name||'—'}</div>
        <div><strong>Date:</strong> ${r.principal_date||'—'}</div>
        <div><strong>Term End:</strong> ${r.term_end_date||'—'}</div>
        <div><strong>Next Term:</strong> ${r.next_term_start||'—'}</div>
      </div>
    </div>

    <div style="font-size:0.8rem;color:#888">Status: ${statusBadge(r.status)} &nbsp; Teacher: ${r.teacher_name}</div>
  `,
  `<button class="btn btn-secondary" onclick="closeModal()">Close</button>
   ${role()==='teacher' && (r.status==='draft'||r.status==='rejected') ? `<button class="btn btn-warning" onclick="closeModal();editReport(${id})">✏ Edit Marks</button>` : ''}
   <button class="btn btn-outline" onclick="printReport(${id})">🖨 Print / PDF</button>
   <a class="btn btn-success" href="/api/export/report/${id}/excel" target="_blank">📥 Excel</a>`
  );

  // Draw chart after modal opens
  setTimeout(() => {
    const ctx = document.getElementById('reportChart');
    if (!ctx) return;
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels: (r.marks||[]).map(m => m.subject_name),
        datasets: [{
          label: 'Marks (%)',
          data: (r.marks||[]).map(m => m.percentage),
          backgroundColor: (r.marks||[]).map(m => m.needs_improvement ? '#dc3545' : '#2e5090'),
          borderRadius: 4,
        }]
      },
      options: {
        scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } } },
        plugins: { legend: { display: false } }
      }
    });
  }, 100);
}

async function printReport(id) {
  window.open(`/print-report.html?id=${id}&token=${token()}`, '_blank');
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: NEW / EDIT REPORT (Teacher)
// ═══════════════════════════════════════════════════════════════════════════════
// GRADING ENGINE (client-side mirror of server)
// ═══════════════════════════════════════════════════════════════════════════════
const GRADE_SCALE_CLIENT = [
  { min: 90, grade: 'A', points: 8, level: 'Exceeding Expectations' },
  { min: 75, grade: 'B', points: 7, level: 'Meeting Expectations' },
  { min: 65, grade: 'C', points: 6, level: 'Meeting Expectations' },
  { min: 55, grade: 'D', points: 5, level: 'Approaching Expectations' },
  { min: 45, grade: 'E', points: 4, level: 'Approaching Expectations' },
  { min: 35, grade: 'F', points: 3, level: 'Below Expectations' },
  { min: 25, grade: 'G', points: 2, level: 'Below Expectations' },
  { min: 0,  grade: 'H', points: 1, level: 'Below Expectations' },
];
function clientClassify(pct) {
  for (const r of GRADE_SCALE_CLIENT) if (pct >= r.min) return r;
  return GRADE_SCALE_CLIENT[GRADE_SCALE_CLIENT.length - 1];
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: NEW REPORT — CLASS MARKSHEET
// Teacher selects class + term, then enters marks for ALL students at once.
// ═══════════════════════════════════════════════════════════════════════════════
let _ms = { subjects: [], students: [], classId: null, term: null, year: null };

async function pageNewReport() {
  const [classes, subjects] = await Promise.all([
    api('GET', '/admin/classes'),
    api('GET', '/admin/subjects'),
  ]);

  document.getElementById('content').innerHTML = `
    <div class="card">
      <h3>📝 Enter Student Marks</h3>
      <p class="text-muted" style="margin-bottom:16px">
        Select a class and term, then enter marks for each student across all subjects.
        Grades and performance levels calculate automatically as you type.
      </p>

      ${!(classes||[]).length ? '<div class="alert alert-warn">No classes found. Ask admin to create a class and assign you to it.</div>' : ''}
      ${!(subjects||[]).length ? '<div class="alert alert-warn">No subjects configured. Ask admin to add subjects first.</div>' : ''}

      <!-- Filters -->
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;padding:16px;background:#f5f7fa;border-radius:8px;margin-bottom:20px">
        <div class="form-group" style="margin:0;min-width:200px">
          <label>Class <span style="color:#dc3545">*</span></label>
          <select id="ms-class">
            <option value="">— Select Class —</option>
            ${(classes||[]).map(c => `<option value="${c.id}">${c.name} ${c.section} (${c.academic_year})</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin:0;min-width:130px">
          <label>Term <span style="color:#dc3545">*</span></label>
          <select id="ms-term">
            <option value="Term 1">Term 1</option>
            <option value="Term 2">Term 2</option>
            <option value="Term 3">Term 3</option>
          </select>
        </div>
        <div class="form-group" style="margin:0;min-width:130px">
          <label>Academic Year <span style="color:#dc3545">*</span></label>
          <input id="ms-year" value="2025-2026" style="padding:8px 12px;border:1.5px solid #dde;border-radius:7px">
        </div>
        <button class="btn btn-primary" onclick="loadMarksheet()">📋 Load Students</button>
      </div>

      <!-- Marksheet grid -->
      <div id="marksheet-area"></div>
    </div>`;
}

async function loadMarksheet() {
  const classId = document.getElementById('ms-class').value;
  const term    = document.getElementById('ms-term').value;
  const year    = document.getElementById('ms-year').value;

  if (!classId) { toast('Please select a class', 'danger'); return; }

  const area = document.getElementById('marksheet-area');
  area.innerHTML = '<p class="text-muted">Loading students and subjects...</p>';

  const [students, subjects] = await Promise.all([
    api('GET', `/admin/students?class_id=${classId}`),
    api('GET', '/admin/subjects'),
  ]);

  if (!students?.length) {
    area.innerHTML = '<div class="alert alert-warn">No students in this class. Ask admin to add students first.</div>';
    return;
  }
  if (!subjects?.length) {
    area.innerHTML = '<div class="alert alert-warn">No subjects configured. Ask admin to add subjects.</div>';
    return;
  }

  _ms = { subjects, students, classId, term, year };

  // Subject header columns
  const subjectHeaders = subjects.map(s =>
    `<th style="min-width:90px;text-align:center;padding:8px 4px;font-size:0.78rem;line-height:1.3">
      ${s.name}<br><span style="font-weight:400;color:#aac">/${s.max_marks}</span>
    </th>`
  ).join('');

  // One row per student
  const studentRows = students.map(st => {
    const subjectCells = subjects.map(s =>
      `<td style="padding:4px;text-align:center">
        <input type="number" id="mk-${st.id}-${s.id}"
          min="0" max="${s.max_marks}" value="0"
          style="width:72px;padding:5px;border:1.5px solid #dde;border-radius:5px;text-align:center;font-size:0.9rem"
          oninput="calcStudentRow(${st.id})">
      </td>`
    ).join('');

    return `
      <tr id="st-row-${st.id}">
        <td style="padding:8px;white-space:nowrap;font-weight:600">${st.full_name}</td>
        <td style="padding:8px;color:#666;font-size:0.82rem">${st.admission_no}</td>
        ${subjectCells}
        <td style="padding:8px;text-align:center;font-weight:700;font-size:1rem" id="mk-total-${st.id}">0</td>
        <td style="padding:8px;text-align:center;font-weight:700;color:#2e5090" id="mk-pct-${st.id}">0%</td>
        <td style="padding:8px;text-align:center;font-weight:700;font-size:1.1rem" id="mk-grade-${st.id}">H</td>
        <td style="padding:8px;text-align:center;font-size:0.78rem" id="mk-level-${st.id}">Below Expectations</td>
        <td style="padding:8px">
          <input type="text" id="mk-comment-${st.id}" placeholder="General comment..."
            style="width:160px;padding:5px;border:1.5px solid #dde;border-radius:5px;font-size:0.82rem">
        </td>
        <td style="padding:8px;text-align:center">
          <span id="mk-saved-${st.id}" style="font-size:0.75rem;color:#888"></span>
        </td>
      </tr>`;
  }).join('');

  area.innerHTML = `
    <div style="margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <strong style="color:#1a2a4a">
        ${document.getElementById('ms-class').options[document.getElementById('ms-class').selectedIndex].text}
        &nbsp;·&nbsp; ${term} ${year}
      </strong>
      <span class="text-muted">${students.length} student(s) · ${subjects.length} subject(s)</span>
    </div>

    <div class="table-wrap" style="margin-bottom:16px">
      <table style="font-size:0.88rem;border-collapse:collapse;width:100%">
        <thead>
          <tr style="background:#1a2a4a;color:#fff">
            <th style="padding:10px;text-align:left;white-space:nowrap">Student Name</th>
            <th style="padding:10px;text-align:left">Adm No</th>
            ${subjectHeaders}
            <th style="padding:10px;text-align:center;min-width:60px">Total</th>
            <th style="padding:10px;text-align:center;min-width:55px">%</th>
            <th style="padding:10px;text-align:center;min-width:50px">Grade</th>
            <th style="padding:10px;text-align:center;min-width:120px">Level</th>
            <th style="padding:10px;text-align:left;min-width:180px">Comment</th>
            <th style="padding:10px;min-width:60px"></th>
          </tr>
        </thead>
        <tbody id="marksheet-tbody">
          ${studentRows}
        </tbody>
      </table>
    </div>

    <!-- Legend -->
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;font-size:0.78rem">
      ${GRADE_SCALE_CLIENT.map(g =>
        `<span style="background:#f0f2f5;padding:3px 8px;border-radius:4px">
          <strong>${g.grade}</strong> ${g.min}%+ · ${g.points}pts · ${g.level.split(' ')[0]}
        </span>`
      ).join('')}
    </div>

    <!-- Save all -->
    <div style="display:flex;gap:12px;flex-wrap:wrap;padding:16px;background:#f5f7fa;border-radius:8px">
      <button class="btn btn-primary" onclick="saveAllMarks(false)">💾 Save All as Draft</button>
      <button class="btn btn-success" onclick="saveAllMarks(true)">✅ Save All & Submit for Approval</button>
      <span class="text-muted" style="align-self:center">
        You can also save individual students using the row save button.
      </span>
    </div>
  `;

  // Init row calculations
  students.forEach(st => calcStudentRow(st.id));
}

// Live calculation for one student row
function calcStudentRow(studentId) {
  let totalObt = 0, totalMax = 0, totalPts = 0;
  _ms.subjects.forEach(s => {
    const val = parseFloat(document.getElementById(`mk-${studentId}-${s.id}`)?.value) || 0;
    const max = s.max_marks;
    const pct = max > 0 ? (val / max) * 100 : 0;
    totalObt += val;
    totalMax += max;
    totalPts += clientClassify(pct).points;
  });
  const overallPct = totalMax > 0 ? (totalObt / totalMax) * 100 : 0;
  const meanPts    = _ms.subjects.length > 0 ? totalPts / _ms.subjects.length : 0;
  const cls        = clientClassify(overallPct);

  const pctEl   = document.getElementById(`mk-pct-${studentId}`);
  const gradeEl = document.getElementById(`mk-grade-${studentId}`);
  const levelEl = document.getElementById(`mk-level-${studentId}`);
  const totalEl = document.getElementById(`mk-total-${studentId}`);

  if (pctEl)   { pctEl.textContent   = overallPct.toFixed(1) + '%'; pctEl.style.color = overallPct < 50 ? '#dc3545' : '#198754'; }
  if (gradeEl) { gradeEl.textContent = cls.grade; gradeEl.style.color = overallPct < 50 ? '#dc3545' : '#1a2a4a'; }
  if (levelEl) { levelEl.textContent = cls.level; }
  if (totalEl) { totalEl.textContent = `${totalObt}/${totalMax}`; }
}

// Collect marks for one student
function collectStudentMarks(studentId) {
  return _ms.subjects.map(s => ({
    subject_id:      s.id,
    marks_obtained:  parseFloat(document.getElementById(`mk-${studentId}-${s.id}`)?.value) || 0,
    max_marks:       s.max_marks,
    teacher_comment: '',
  }));
}

// Save one student's report
async function saveStudentReport(studentId, andSubmit = false) {
  const teacher_comment = document.getElementById(`mk-comment-${studentId}`)?.value || '';
  const marks = collectStudentMarks(studentId);
  const savedEl = document.getElementById(`mk-saved-${studentId}`);

  if (savedEl) savedEl.textContent = '⏳ Saving...';

  const res = await api('POST', '/reports', {
    student_id:     studentId,
    class_id:       _ms.classId,
    term:           _ms.term,
    academic_year:  _ms.year,
    teacher_comment,
    marks,
  });

  if (res?.error) {
    if (savedEl) savedEl.textContent = '❌ ' + res.error;
    return false;
  }

  if (andSubmit) {
    const sub = await api('POST', `/reports/${res.id}/submit`);
    if (sub?.error) { if (savedEl) savedEl.textContent = '❌ ' + sub.error; return false; }
    if (savedEl) { savedEl.textContent = '✅ Submitted'; savedEl.style.color = '#198754'; }
  } else {
    if (savedEl) { savedEl.textContent = '✅ Saved'; savedEl.style.color = '#198754'; }
  }
  return true;
}

// Save all students in the marksheet
async function saveAllMarks(andSubmit = false) {
  if (!_ms.students.length) { toast('Load a class first', 'danger'); return; }

  const btn = andSubmit
    ? document.querySelector('button[onclick="saveAllMarks(true)"]')
    : document.querySelector('button[onclick="saveAllMarks(false)"]');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Saving...'; }

  let saved = 0, failed = 0;
  for (const st of _ms.students) {
    const ok = await saveStudentReport(st.id, andSubmit);
    ok ? saved++ : failed++;
  }

  if (btn) { btn.disabled = false; btn.textContent = andSubmit ? '✅ Save All & Submit for Approval' : '💾 Save All as Draft'; }

  if (failed === 0) {
    toast(`${saved} report(s) ${andSubmit ? 'saved and submitted' : 'saved as draft'} successfully`);
  } else {
    toast(`${saved} saved, ${failed} failed — check individual rows for errors`, 'warn');
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: APPROVALS (Principal)
// ═══════════════════════════════════════════════════════════════════════════════
async function pageApprovals() {
  const reports = await api('GET', '/reports?status=submitted');
  document.getElementById('content').innerHTML = `
    <div class="card">
      <h3>Pending Approvals (${(reports||[]).length})</h3>
      <div class="table-wrap mt-2">
        <table>
          <thead><tr><th>#</th><th>Student</th><th>Class</th><th>Term</th><th>Year</th><th>%</th><th>Grade</th><th>Level</th><th>Teacher</th><th>Actions</th></tr></thead>
          <tbody>
            ${(reports||[]).length === 0 ? '<tr><td colspan="10" class="text-center text-muted" style="padding:24px">No reports pending approval</td></tr>' :
              (reports||[]).map((r,i) => `
                <tr>
                  <td>${i+1}</td><td>${r.student_name}</td>
                  <td>${r.class_name} ${r.section}</td>
                  <td>${r.term}</td><td>${r.academic_year}</td>
                  <td>${r.overall_percentage||'—'}%</td>
                  <td><strong>${r.overall_grade||'—'}</strong></td>
                  <td>${levelBadge(r.overall_level)}</td>
                  <td>${r.teacher_name}</td>
                  <td>
                    <button class="btn btn-outline btn-sm" onclick="viewReport(${r.id})">View</button>
                    <button class="btn btn-success btn-sm" onclick="openApprovalModal(${r.id}, '${r.student_name}')">Approve</button>
                    <button class="btn btn-danger btn-sm" onclick="openRejectModal(${r.id}, '${r.student_name}')">Reject</button>
                  </td>
                </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

function openApprovalModal(id, studentName) {
  openModal(`Approve Report — ${studentName}`, `
    <div class="form-group"><label>Principal Name</label><input id="ap-name" value="${userName()}"></div>
    <div class="form-group"><label>Remarks / Motivational Feedback</label>
      <textarea id="ap-remarks" rows="4" placeholder="Write encouraging remarks for the student..."></textarea>
    </div>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-success" onclick="doApprove(${id},'approve')">✅ Approve</button>`
  );
}
function openRejectModal(id, studentName) {
  openModal(`Reject Report — ${studentName}`, `
    <div class="form-group"><label>Reason for Rejection</label>
      <textarea id="ap-remarks" rows="3" placeholder="Explain what needs to be corrected..."></textarea>
    </div>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-danger" onclick="doApprove(${id},'reject')">❌ Reject</button>`
  );
}
async function doApprove(id, action) {
  const res = await api('POST', `/reports/${id}/approve`, {
    action,
    principal_name:    document.getElementById('ap-name')?.value || userName(),
    principal_remarks: document.getElementById('ap-remarks').value,
  });
  if (res?.error) { toast(res.error, 'danger'); return; }
  closeModal();
  toast(action === 'approve' ? 'Report approved' : 'Report rejected');
  pageApprovals();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: ANALYTICS
// ═══════════════════════════════════════════════════════════════════════════════
async function pageAnalytics() {
  const [classes, statusData] = await Promise.all([
    api('GET', '/admin/classes'),
    api('GET', '/analytics/report-status'),
  ]);

  document.getElementById('content').innerHTML = `
    <!-- Filters -->
    <div class="card no-print">
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
        <div class="form-group" style="margin:0;min-width:180px">
          <label>Class</label>
          <select id="an-class">
            <option value="">All Classes</option>
            ${(classes||[]).map(c => `<option value="${c.id}">${c.name} ${c.section} (${c.academic_year})</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin:0;min-width:120px">
          <label>Term</label>
          <select id="an-term">
            <option value="">All Terms</option>
            <option>Term 1</option><option>Term 2</option><option>Term 3</option>
          </select>
        </div>
        <div class="form-group" style="margin:0;min-width:130px">
          <label>Academic Year</label>
          <input id="an-year" placeholder="e.g. 2025-2026" style="padding:8px 12px;border:1.5px solid #dde;border-radius:7px">
        </div>
        <button class="btn btn-primary" onclick="loadAnalytics()">🔍 Load</button>
        <a id="an-excel-btn" class="btn btn-success" href="#" target="_blank">📥 Export Excel</a>
      </div>
    </div>

    <!-- Summary stats -->
    <div id="an-stats" class="grid-4"></div>

    <!-- Charts row -->
    <div class="grid-2">
      <div class="card">
        <h3>Subject Averages</h3>
        <canvas id="subjectChart"></canvas>
      </div>
      <div class="card">
        <h3>Grade Distribution</h3>
        <canvas id="gradeChart"></canvas>
      </div>
    </div>

    <!-- Performance level distribution -->
    <div class="grid-2">
      <div class="card">
        <h3>Performance Level Distribution</h3>
        <canvas id="levelChart"></canvas>
      </div>
      <div class="card">
        <h3>Mean Points vs Benchmark</h3>
        <canvas id="meanChart"></canvas>
      </div>
    </div>

    <!-- Weak subjects alert -->
    <div id="weak-subjects-section"></div>

    <!-- Class ranking table -->
    <div class="card">
      <h3>Class Performance Ranking</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Rank</th><th>Student</th><th>Adm No</th><th>Total</th><th>%</th><th>Grade</th><th>Mean Pts</th><th>Level</th><th>/600</th><th>/56</th></tr></thead>
          <tbody id="ranking-tbody"><tr><td colspan="10" class="text-center text-muted">Select filters and click Load</td></tr></tbody>
        </table>
      </div>
    </div>

    <!-- Student trend section -->
    <div class="card">
      <h3>Student Performance Trend</h3>
      <div style="display:flex;gap:12px;align-items:flex-end;margin-bottom:16px">
        <div class="form-group" style="margin:0;min-width:220px">
          <label>Select Student</label>
          <select id="trend-student">
            <option value="">— Select —</option>
          </select>
        </div>
        <button class="btn btn-primary" onclick="loadTrend()">📈 Show Trend</button>
      </div>
      <canvas id="trendChart" style="max-height:260px"></canvas>
    </div>
  `;

  // Populate student dropdown for trend
  const students = await api('GET', '/admin/students');
  const trendSel = document.getElementById('trend-student');
  (students||[]).forEach(s => {
    const o = document.createElement('option');
    o.value = s.id; o.textContent = `${s.full_name} (${s.admission_no})`;
    trendSel.appendChild(o);
  });

  loadAnalytics();
}

let _charts = {};
function destroyChart(id) { if (_charts[id]) { _charts[id].destroy(); delete _charts[id]; } }

async function loadAnalytics() {
  const class_id     = document.getElementById('an-class')?.value || '';
  const term         = document.getElementById('an-term')?.value || '';
  const academic_year= document.getElementById('an-year')?.value || '';

  const qs = new URLSearchParams();
  if (class_id)      qs.set('class_id', class_id);
  if (term)          qs.set('term', term);
  if (academic_year) qs.set('academic_year', academic_year);
  const q = qs.toString() ? '?' + qs.toString() : '';

  // Update excel export link
  const excelBtn = document.getElementById('an-excel-btn');
  if (excelBtn) excelBtn.href = `/api/export/class/excel${q}`;

  const [summary, subjectAvg, gradeDist, levelDist, meanSummary] = await Promise.all([
    api('GET', `/analytics/class-summary${q}`),
    api('GET', `/analytics/subject-averages${q}`),
    api('GET', `/analytics/grade-distribution${q}`),
    api('GET', `/analytics/level-distribution${q}`),
    api('GET', `/analytics/mean-points-summary${q}`),
  ]);

  // Stats
  const total = (summary||[]).length;
  const passing = (summary||[]).filter(r => r.overall_percentage >= 50).length;
  document.getElementById('an-stats').innerHTML = `
    <div class="stat-card"><div class="val">${total}</div><div class="lbl">Approved Reports</div></div>
    <div class="stat-card"><div class="val" style="color:#0a5c36">${passing}</div><div class="lbl">Passing (≥50%)</div></div>
    <div class="stat-card"><div class="val" style="color:#842029">${total - passing}</div><div class="lbl">Below 50%</div></div>
    <div class="stat-card"><div class="val">${meanSummary?.avg_mean||0}</div><div class="lbl">Avg Mean Points<br><small>${meanSummary?.avg_level||'—'}</small></div></div>
  `;

  // Subject averages chart
  destroyChart('subjectChart');
  const subCtx = document.getElementById('subjectChart');
  if (subCtx && subjectAvg?.length) {
    _charts['subjectChart'] = new Chart(subCtx, {
      type: 'bar',
      data: {
        labels: subjectAvg.map(s => s.subject_name),
        datasets: [{
          label: 'Average %',
          data: subjectAvg.map(s => s.avg_percentage),
          backgroundColor: subjectAvg.map(s => s.is_weak ? '#dc3545' : '#2e5090'),
          borderRadius: 4,
        }]
      },
      options: {
        scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } } },
        plugins: { legend: { display: false } }
      }
    });
  }

  // Grade distribution chart
  destroyChart('gradeChart');
  const gradeCtx = document.getElementById('gradeChart');
  if (gradeCtx && gradeDist?.length) {
    _charts['gradeChart'] = new Chart(gradeCtx, {
      type: 'pie',
      data: {
        labels: gradeDist.map(g => `Grade ${g.overall_grade}`),
        datasets: [{ data: gradeDist.map(g => g.count),
          backgroundColor: ['#198754','#2e5090','#0dcaf0','#ffc107','#fd7e14','#dc3545','#6c757d','#adb5bd'] }]
      },
      options: { plugins: { legend: { position: 'right' } } }
    });
  }

  // Level distribution
  destroyChart('levelChart');
  const lvlCtx = document.getElementById('levelChart');
  if (lvlCtx && levelDist?.length) {
    const colors = { 'Exceeding Expectations':'#198754','Meeting Expectations':'#2e5090','Approaching Expectations':'#ffc107','Below Expectations':'#dc3545' };
    _charts['levelChart'] = new Chart(lvlCtx, {
      type: 'doughnut',
      data: {
        labels: levelDist.map(l => l.overall_level),
        datasets: [{ data: levelDist.map(l => l.count),
          backgroundColor: levelDist.map(l => colors[l.overall_level] || '#adb5bd') }]
      },
      options: { plugins: { legend: { position: 'bottom' } } }
    });
  }

  // Mean points benchmark chart
  destroyChart('meanChart');
  const meanCtx = document.getElementById('meanChart');
  if (meanCtx) {
    _charts['meanChart'] = new Chart(meanCtx, {
      type: 'bar',
      data: {
        labels: ['Min Mean', 'Avg Mean', 'Max Mean', 'Exceeding (7)', 'Meeting (5.5)', 'Approaching (3.5)'],
        datasets: [{
          label: 'Points',
          data: [meanSummary?.min_mean||0, meanSummary?.avg_mean||0, meanSummary?.max_mean||0, 7, 5.5, 3.5],
          backgroundColor: ['#6c757d','#2e5090','#198754','#0dcaf0','#ffc107','#fd7e14'],
          borderRadius: 4,
        }]
      },
      options: { scales: { y: { min: 0, max: 8 } }, plugins: { legend: { display: false } } }
    });
  }

  // Weak subjects alert
  const weak = (subjectAvg||[]).filter(s => s.is_weak);
  document.getElementById('weak-subjects-section').innerHTML = weak.length ? `
    <div class="card" style="border-left:4px solid #dc3545">
      <h3 style="color:#dc3545">⚠ Subjects Needing Improvement</h3>
      ${weak.map(s => `
        <div class="alert alert-danger" style="margin-bottom:8px">
          <strong>${s.subject_name}</strong> — Average: ${s.avg_percentage}% (${s.needs_improvement_count} student(s) flagged)<br>
          <small>${s.suggestion}</small>
        </div>`).join('')}
    </div>` : '';

  // Ranking table
  document.getElementById('ranking-tbody').innerHTML = (summary||[]).length === 0
    ? '<tr><td colspan="10" class="text-center text-muted">No approved reports found</td></tr>'
    : (summary||[]).map(r => `
        <tr>
          <td><strong>${r.rank}</strong></td>
          <td>${r.full_name}</td><td>${r.admission_no}</td>
          <td>${r.total_marks} / ${r.total_max_marks}</td>
          <td>${r.overall_percentage}%</td>
          <td><strong>${r.overall_grade}</strong></td>
          <td>${r.mean_points}</td>
          <td>${levelBadge(r.overall_level)}</td>
          <td>${r.norm_out_of_600?.toFixed(1)}</td>
          <td>${r.norm_out_of_56?.toFixed(1)}</td>
        </tr>`).join('');
}

let _trendChart = null;
async function loadTrend() {
  const studentId = document.getElementById('trend-student').value;
  if (!studentId) { toast('Select a student', 'warn'); return; }
  const data = await api('GET', `/analytics/student-trend/${studentId}`);
  if (_trendChart) { _trendChart.destroy(); _trendChart = null; }
  const ctx = document.getElementById('trendChart');
  if (!ctx || !data?.length) { toast('No approved reports for this student', 'warn'); return; }
  _trendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.map(d => d.label),
      datasets: [{
        label: 'Overall %',
        data: data.map(d => d.percentage),
        borderColor: '#2e5090', backgroundColor: 'rgba(46,80,144,.1)',
        tension: 0.3, fill: true, pointRadius: 5, pointBackgroundColor: '#2e5090',
      }, {
        label: 'Mean Points (×10)',
        data: data.map(d => d.mean_points * 10),
        borderColor: '#198754', backgroundColor: 'rgba(25,135,84,.08)',
        tension: 0.3, fill: false, borderDash: [5,5], pointRadius: 4,
      }]
    },
    options: {
      scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } } },
      plugins: { legend: { position: 'bottom' } }
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE: MY PROFILE (change username / password)
// ═══════════════════════════════════════════════════════════════════════════════
function pageProfile() {
  document.getElementById('content').innerHTML = `
    <div class="card" style="max-width:480px">
      <h3>🔑 My Profile</h3>
      <p class="text-muted" style="margin-bottom:20px">
        Logged in as <strong>${userName()}</strong>
        &nbsp;·&nbsp; Role: <span class="badge badge-info">${role()}</span>
      </p>

      <div id="profile-alert"></div>

      <div class="form-group">
        <label>New Username <span class="text-muted">(leave blank to keep current)</span></label>
        <input id="p-username" type="text" placeholder="${localStorage.getItem('username') || 'current username'}">
      </div>

      <hr style="border:none;border-top:1px solid #eee;margin:16px 0">

      <div class="form-group">
        <label>New Password <span class="text-muted">(leave blank to keep current)</span></label>
        <input id="p-newpass" type="password" placeholder="Enter new password">
      </div>
      <div class="form-group">
        <label>Confirm New Password</label>
        <input id="p-confirmpass" type="password" placeholder="Repeat new password">
      </div>

      <hr style="border:none;border-top:1px solid #eee;margin:16px 0">

      <div class="form-group">
        <label>Current Password <span style="color:#dc3545">*</span></label>
        <input id="p-curpass" type="password" placeholder="Required to save any changes">
      </div>

      <button class="btn btn-primary w-full" onclick="saveProfile()">💾 Save Changes</button>
    </div>
  `;
}

async function saveProfile() {
  const new_username   = document.getElementById('p-username').value.trim();
  const new_password   = document.getElementById('p-newpass').value;
  const confirm_pass   = document.getElementById('p-confirmpass').value;
  const current_password = document.getElementById('p-curpass').value;
  const alertEl = document.getElementById('profile-alert');

  alertEl.innerHTML = '';

  if (!current_password) {
    alertEl.innerHTML = '<div class="alert alert-danger">Current password is required.</div>';
    return;
  }
  if (new_password && new_password !== confirm_pass) {
    alertEl.innerHTML = '<div class="alert alert-danger">New passwords do not match.</div>';
    return;
  }
  if (!new_username && !new_password) {
    alertEl.innerHTML = '<div class="alert alert-warn">Nothing to update — enter a new username or password.</div>';
    return;
  }

  const res = await api('PUT', '/auth/profile', {
    new_username:    new_username || undefined,
    new_password:    new_password || undefined,
    current_password,
  });

  if (res?.error) {
    alertEl.innerHTML = `<div class="alert alert-danger">${res.error}</div>`;
    return;
  }

  // Update stored token and name
  localStorage.setItem('token', res.token);
  localStorage.setItem('full_name', res.full_name);
  if (res.username) localStorage.setItem('username', res.username);

  alertEl.innerHTML = '<div class="alert alert-success">✅ Profile updated successfully. Your new credentials are active.</div>';

  // Clear fields
  document.getElementById('p-username').value    = '';
  document.getElementById('p-newpass').value     = '';
  document.getElementById('p-confirmpass').value = '';
  document.getElementById('p-curpass').value     = '';

  // Update sidebar display
  document.getElementById('nav-user-name').textContent = res.full_name;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE ROUTER
// ═══════════════════════════════════════════════════════════════════════════════
const PAGES = {
  dashboard:  pageDashboard,
  school:     pageSchool,
  users:      pageUsers,
  classes:    pageClasses,
  subjects:   pageSubjects,
  students:   pageStudents,
  calendar:   pageCalendar,
  reports:    pageReports,
  'new-report': pageNewReport,
  approvals:  pageApprovals,
  analytics:  pageAnalytics,
  profile:    pageProfile,
};
