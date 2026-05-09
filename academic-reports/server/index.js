require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const { init } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public'), {
  etag: false,
  lastModified: false,
  setHeaders: (res) => res.setHeader('Cache-Control', 'no-store')
}));

// Routes
app.use('/api/auth',      require('./routes/auth'));
app.use('/api/admin',     require('./routes/admin'));
app.use('/api/reports',   require('./routes/reports'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/export',    require('./routes/export'));

// SPA fallback
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));

init();
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Academic Reports running on http://localhost:${PORT}`));
