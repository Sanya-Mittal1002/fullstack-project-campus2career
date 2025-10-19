// const express = require('express');
// const router = express.Router();
// const bcrypt = require('bcrypt');
// const jwt = require('jsonwebtoken');
// const User = require('../models/User');
// const fs = require('fs');
// const path = require('path');

// // Helper function for JSON file operations (moved from server.js)
// const readJsonFile = (filename) => {
//     try {
//         const data = fs.readFileSync(path.join(__dirname, '..', 'data', filename), 'utf8');
//         return JSON.parse(data);
//     } catch (error) {
//         return [];
//     }
// };

// // Middleware to protect routes
// const authMiddleware = (req, res, next) => {
//   const token = req.cookies.token;
//   if (!token) return res.redirect('/login');
 
//   try {
//     const decoded = jwt.verify(token, process.env.JWT_SECRET);
//     req.user = decoded;
//     next();
//   } catch (err) {
//     return res.redirect('/login');
//   }
// };

// // ----------------- Signup -----------------
// router.get('/signup', (req, res) => {
//   res.render('signup', { error: null, msg: null });
// });

// router.post('/signup', async (req, res) => {
//   try {
//     const { name, email, password, role } = req.body;
//     if (!name || !email || !password || !role) {
//       return res.render('signup', { error: 'All fields are required', msg: null });
//     }
 
//     const existing = await User.findOne({ email });
//     if (existing) return res.redirect('/login?msg=Email already registered, please login');
 
//     const hash = await bcrypt.hash(password, 10);
//     await User.create({ name, email, password: hash, role });
 
//     return res.redirect('/login?msg=Signup successful, please login');
//   } catch (err) {
//     console.error(err);
//     res.render('signup', { error: 'Something went wrong! Please try again.', msg: null });
//   }
// });

// // ----------------- Login -----------------
// router.get('/login', (req, res) => {
//   const msg = req.query.msg || null;
//   res.render('login', { error: null, msg });
// });

// router.post('/login', async (req, res) => {
//   try {
//     const { email, password } = req.body;
//     if (!email || !password) return res.render('login', { error: 'Email & Password required', msg: null });
 
//     const user = await User.findOne({ email });
//     if (!user) return res.render('login', { error: 'Invalid credentials', msg: null });
 
//     const match = await bcrypt.compare(password, user.password);
//     if (!match) return res.render('login', { error: 'Invalid credentials', msg: null });
 
//     const token = jwt.sign(
//       { id: user._id, role: user.role, email: user.email },
//       process.env.JWT_SECRET,
//       { expiresIn: process.env.JWT_EXPIRES_IN }
//     );
 
//     res.cookie('token', token, { httpOnly: true, maxAge: 24*60*60*1000 });
 
//     // Redirect based on role
//     if (user.role === 'student') return res.redirect('/studentdashboard');
//     if (user.role === 'company') return res.redirect('/dashboard');
//     return res.redirect('/login');
   
//   } catch (err) {
//     console.error(err);
//     res.render('login', { error: 'Something went wrong! Please try again.', msg: null });
//   }
// });

// // ----------------- Student Dashboard -----------------
// router.get('/student-dashboard', authMiddleware, (req, res) => {
//   if (req.user.role !== 'student') return res.redirect('/login');
//   res.render('student-dashboard', { user: req.user });
// });

// // ----------------- Company Dashboard -----------------
// router.get('/dashboard', authMiddleware, (req, res) => {
//   if (req.user.role !== 'company') return res.redirect('/login');

//   // Read internships & applications from JSON
//   const internships = readJsonFile('internships.json'); 
//   const applications = readJsonFile('applications.json');

//   const stats = {
//       totalInternships: internships.length,
//       totalApplications: applications.length,
//       activeInternships: internships.filter(i => i.status === 'active').length,
//       shortlistedCandidates: applications.filter(a => a.status === 'shortlisted').length
//   };

//   // Render your dashboard with stats
//   res.render('dashboard', { user: req.user, stats, internships: internships.slice(0, 5) });
// });

// // ----------------- Logout -----------------
// router.post('/logout', (req, res) => {
//   res.clearCookie('token');
//   res.redirect('/login');
// });

// module.exports = router;





const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const fs = require('fs');
const path = require('path');

// Helper function for JSON file operations (moved from server.js)
const readJsonFile = (filename) => {
    try {
        const data = fs.readFileSync(path.join(__dirname, '..', 'data', filename), 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
};

// Middleware to protect routes
const authMiddleware = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');
 
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.redirect('/login');
  }
};

// ----------------- Signup -----------------
router.get('/signup', (req, res) => {
  res.render('signup', { error: null, msg: null });
});

router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) {
      return res.render('signup', { error: 'All fields are required', msg: null });
    }
 
    const existing = await User.findOne({ email });
    if (existing) return res.redirect('/login?msg=Email already registered, please login');
 
    const hash = await bcrypt.hash(password, 10);
    await User.create({ name, email, password: hash, role });
 
    return res.redirect('/login?msg=Signup successful, please login');
  } catch (err) {
    console.error(err);
    res.render('signup', { error: 'Something went wrong! Please try again.', msg: null });
  }
});

// ----------------- Login -----------------
router.get('/login', (req, res) => {
  const msg = req.query.msg || null;
  res.render('login', { error: null, msg });
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.render('login', { error: 'Email & Password required', msg: null });
 
    const user = await User.findOne({ email });
    if (!user) return res.render('login', { error: 'Invalid credentials', msg: null });
 
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.render('login', { error: 'Invalid credentials', msg: null });
 
    const token = jwt.sign(
      { id: user._id, role: user.role, email: user.email, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );
 
    res.cookie('token', token, { httpOnly: true, maxAge: 24*60*60*1000 });
 
    // Redirect based on role
    if (user.role === 'student') return res.redirect('/student-dashboard');
    if (user.role === 'company') return res.redirect('/dashboard');
    return res.redirect('/login');
   
  } catch (err) {
    console.error(err);
    res.render('login', { error: 'Something went wrong! Please try again.', msg: null });
  }
});

// ----------------- Student Dashboard -----------------
router.get('/student-dashboard', authMiddleware, (req, res) => {
  if (req.user.role !== 'student') return res.redirect('/login');

  // Read data from JSON files
  const internships = readJsonFile('internships.json');
  const applications = readJsonFile('applications.json');

  // Get student's applications
  const studentApplications = applications.filter(app => app.studentEmail === req.user.email);

  // Get application stats
  const stats = {
    totalApplications: studentApplications.length,
    shortlisted: studentApplications.filter(app => app.status === 'shortlisted').length,
    pending: studentApplications.filter(app => app.status === 'pending').length,
    rejected: studentApplications.filter(app => app.status === 'rejected').length
  };

  // Get recent applications (last 3)
  const recentApplications = studentApplications
    .sort((a, b) => new Date(b.appliedDate) - new Date(a.appliedDate))
    .slice(0, 3)
    .map(app => {
      const internship = internships.find(i => i.id === app.internshipId);
      return {
        ...app,
        internshipTitle: internship ? internship.title : 'Unknown Position',
        internshipDepartment: internship ? internship.department : 'Unknown Department'
      };
    });

  // Get latest internships (active ones, last 4)
  const latestInternships = internships
    .filter(i => i.status === 'active')
    .sort((a, b) => new Date(b.postedDate) - new Date(a.postedDate))
    .slice(0, 4);

  // Count available internships
  const availableInternships = internships.filter(i => i.status === 'active').length;

  res.render('student-dashboard', { 
    user: req.user,
    stats,
    recentApplications,
    latestInternships,
    availableInternships
  });
});

// ----------------- Company Dashboard -----------------
router.get('/dashboard', authMiddleware, (req, res) => {
  if (req.user.role !== 'company') return res.redirect('/login');

  // Read internships & applications from JSON
  const internships = readJsonFile('internships.json'); 
  const applications = readJsonFile('applications.json');

  const stats = {
      totalInternships: internships.length,
      totalApplications: applications.length,
      activeInternships: internships.filter(i => i.status === 'active').length,
      shortlistedCandidates: applications.filter(a => a.status === 'shortlisted').length
  };

  // Render your dashboard with stats
  res.render('dashboard', { user: req.user, stats, internships: internships.slice(0, 5) });
});

// ----------------- Logout -----------------
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.redirect('/login');
});

module.exports = router;