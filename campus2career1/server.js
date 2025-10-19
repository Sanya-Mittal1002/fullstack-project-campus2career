require('dotenv').config();
const express = require('express');

const bodyParser = require('body-parser');

const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

// Database connection
const connectDB = require('./config/db');

// Routes
const authRoutes = require('./routes/auth');

const app = express();
const PORT = process.env.PORT || 3000;

// Connect to database
connectDB();

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Authentication routes (login, register, etc.)
app.use('/', authRoutes);
// app.use(expressLayouts);
// app.set('layout', 'layouts/main');


// const dashboardRoutes  = require('./routes/studentdashboard');
// const internshipRoutes = require('./routes/studentinternships');
// const applicationRoutes = require('./routes/applications');
// const profileRoutes    = require('./routes/studentprofile');

// app.use('/studentdashboard', dashboardRoutes);
// app.use('/studentinternships', internshipRoutes);
// app.use('/applications', applicationRoutes);
// app.use('/studentprofile', profileRoutes);
// Authentication middleware for protected routes
const requireAuth = (req, res, next) => {
    const token = req.cookies.token;
    if (!token) {
        return res.redirect('/login');
    }
    
    try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (error) {
        return res.redirect('/login');
    }
};

// Helper functions for JSON file operations
const readJsonFile = (filename) => {
    try {
        const data = fs.readFileSync(path.join(__dirname, 'data', filename), 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
};

const writeJsonFile = (filename, data) => {
    fs.writeFileSync(
        path.join(__dirname, 'data', filename),
        JSON.stringify(data, null, 2)
    );
};

// Helper function for deep merging objects
function deepMerge(target, source) {
    const result = { ...target };
    
    for (const key in source) {
        if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
            result[key] = deepMerge(result[key] || {}, source[key]);
        } else {
            result[key] = source[key];
        }
    }
    
    return result;
}

// Helper function for email validation
function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Protected Routes (require authentication)

// Dashboard
app.get('/dashboard', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    const stats = {
        totalInternships: internships.length,
        totalApplications: applications.length,
        activeInternships: internships.filter(i => i.status === 'active').length,
        shortlistedCandidates: applications.filter(a => a.status === 'shortlisted').length
    };
    
    res.render('dashboard', { 
        stats, 
        internships: internships.slice(0, 5),
        user: req.user 
    });
});

// Redirect root to dashboard if authenticated, otherwise to login
app.get('/', (req, res) => {
    const token = req.cookies.token;
    if (token) {
        try {
            const jwt = require('jsonwebtoken');
            jwt.verify(token, process.env.JWT_SECRET);
            return res.redirect('/dashboard');
        } catch (error) {
            return res.redirect('/login');
        }
    }
    res.redirect('/login');
});

// Post internship page
app.get('/post-internship', requireAuth, (req, res) => {
    res.render('post-internship', { user: req.user });
});

// Settings page
app.get('/settings', requireAuth, (req, res) => {
    const settings = readJsonFile('settings.json');
    res.render('settings', { settings, user: req.user });
});

// Analytics page
app.get('/analytics', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    // Generate analytics data
    const analytics = generateAnalyticsData(internships, applications);
    res.render('analytics', { analytics, user: req.user });
});

// Reports page
app.get('/reports', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    res.render('reports', { internships, applications, user: req.user });
});

// Help/Support page
app.get('/support', requireAuth, (req, res) => {
    res.render('support', { user: req.user });
});

// View applicants page
app.get('/applicants', requireAuth, (req, res) => {
    const applications = readJsonFile('applications.json');
    const internships = readJsonFile('internships.json');
    
    // Join applications with internship details
    const applicationsWithDetails = applications.map(app => {
        const internship = internships.find(i => i.id === app.internshipId);
        return {
            ...app,
            internshipTitle: internship ? internship.title : 'Unknown Position',
            internshipDepartment: internship ? internship.department : 'Unknown'
        };
    });
    
    res.render('view-applicants', { 
        applications: applicationsWithDetails,
        user: req.user 
    });
});

// Protected API Routes

// Create internship API
app.post('/api/internships', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    
    const newInternship = {
        id: uuidv4(),
        ...req.body,
        postedDate: new Date().toISOString().split('T')[0],
        status: 'active',
        applicationsCount: 0,
        createdBy: req.user.id // Track who created the internship
    };
    
    internships.push(newInternship);
    writeJsonFile('internships.json', internships);
    
    res.json({ success: true, internship: newInternship });
});

// Get all internships API
app.get('/api/internships', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    res.json(internships);
});

// Update internship API
app.put('/api/internships/:id', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    const index = internships.findIndex(i => i.id === req.params.id);
    
    if (index !== -1) {
        internships[index] = { 
            ...internships[index], 
            ...req.body,
            updatedBy: req.user.id,
            updatedAt: new Date().toISOString()
        };
        writeJsonFile('internships.json', internships);
        res.json({ success: true, internship: internships[index] });
    } else {
        res.status(404).json({ error: 'Internship not found' });
    }
});

// Delete internship API
app.delete('/api/internships/:id', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    const filteredInternships = internships.filter(i => i.id !== req.params.id);
    
    writeJsonFile('internships.json', filteredInternships);
    res.json({ success: true });
});

// Get applications by student API
app.get('/api/applications/:studentId', requireAuth, (req, res) => {
    const applications = readJsonFile('applications.json');
    const studentApplications = applications.filter(a => a.studentId === req.params.studentId);
    res.json(studentApplications);
});

// Update application status (shortlist) API
app.put('/api/applications/:id', requireAuth, (req, res) => {
    const applications = readJsonFile('applications.json');
    const index = applications.findIndex(a => a.id === req.params.id);
    
    if (index !== -1) {
        applications[index] = { 
            ...applications[index], 
            ...req.body,
            reviewedBy: req.user.id,
            reviewedAt: new Date().toISOString()
        };
        writeJsonFile('applications.json', applications);
        res.json({ success: true, application: applications[index] });
    } else {
        res.status(404).json({ error: 'Application not found' });
    }
});

// Settings API endpoints
app.get('/api/settings', requireAuth, (req, res) => {
    const settings = readJsonFile('settings.json');
    res.json(settings);
});

// Enhanced settings PUT endpoint with better validation
app.put('/api/settings', requireAuth, (req, res) => {
    try {
        const currentSettings = readJsonFile('settings.json');
        
        // Deep merge the settings
        const updatedSettings = deepMerge(currentSettings, req.body);
        updatedSettings.lastUpdated = new Date().toISOString();
        updatedSettings.updatedBy = req.user.id;
        
        // Validate settings structure (basic validation)
        if (req.body.company && req.body.company.email && !isValidEmail(req.body.company.email)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid email format for company email' 
            });
        }
        
        writeJsonFile('settings.json', updatedSettings);
        
        res.json({ 
            success: true, 
            message: 'Settings updated successfully',
            settings: updatedSettings 
        });
    } catch (error) {
        console.error('Error updating settings:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to update settings' 
        });
    }
});

// Reset settings API endpoint
app.post('/api/settings/reset', requireAuth, (req, res) => {
    try {
        // Define default settings
        const defaultSettings = {
            company: {
                name: "",
                logo: "",
                website: "",
                description: "",
                address: "",
                phone: "",
                email: ""
            },
            notifications: {
                emailNotifications: false,
                slackIntegration: false,
                weeklyReports: false,
                instantAlerts: false
            },
            internshipDefaults: {
                defaultDuration: "3 months",
                autoClose: false,
                autoCloseAfterDays: 30,
                requireCoverLetter: false,
                allowRemote: false
            },
            preferences: {
                theme: "light",
                language: "en",
                timezone: "America/New_York",
                dateFormat: "MM/DD/YYYY"
            },
            integrations: {
                googleWorkspace: false,
                microsoftOffice: false,
                slack: false,
                teams: false
            },
            lastUpdated: new Date().toISOString(),
            resetBy: req.user.id
        };

        writeJsonFile('settings.json', defaultSettings);
        res.json({ success: true, message: 'Settings reset to defaults successfully' });
    } catch (error) {
        console.error('Error resetting settings:', error);
        res.status(500).json({ success: false, message: 'Failed to reset settings' });
    }
});

// Settings backup endpoint
app.get('/api/settings/backup', requireAuth, (req, res) => {
    try {
        const settings = readJsonFile('settings.json');
        const integrationConfigs = readJsonFile('integration_configs.json') || {};
        
        const backupData = {
            backupInfo: {
                createdDate: new Date().toISOString(),
                version: '1.0',
                description: 'Settings backup including company info, preferences, and integration configs',
                createdBy: req.user.id
            },
            settings: settings,
            integrationConfigs: integrationConfigs
        };
        
        const timestamp = new Date().toISOString().split('T')[0];
        const filename = `settings-backup-${timestamp}.json`;
        
        // Set proper headers for download
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Pragma', 'no-cache');
        
        return res.json(backupData);
    } catch (error) {
        console.error('Settings backup error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to create settings backup',
            error: error.message 
        });
    }
});

// Integration configuration endpoints
app.get('/api/integrations/:key', requireAuth, (req, res) => {
    try {
        const settings = readJsonFile('settings.json');
        const integrationConfigs = readJsonFile('integration_configs.json') || {};
        
        const key = req.params.key;
        const config = integrationConfigs[key] || {};
        
        res.json(config);
    } catch (error) {
        console.error('Error getting integration config:', error);
        res.status(500).json({ error: 'Failed to get integration configuration' });
    }
});

app.put('/api/integrations/:key', requireAuth, (req, res) => {
    try {
        let integrationConfigs = readJsonFile('integration_configs.json') || {};
        
        const key = req.params.key;
        const { clientId, clientSecret, webhookUrl } = req.body;
        
        // Validate input
        if (!clientId && !clientSecret && !webhookUrl) {
            return res.status(400).json({ 
                success: false, 
                message: 'At least one configuration field is required' 
            });
        }
        
        // Store configuration (in production, encrypt sensitive data)
        integrationConfigs[key] = {
            clientId: clientId || '',
            clientSecret: clientSecret || '',
            webhookUrl: webhookUrl || '',
            updatedAt: new Date().toISOString(),
            updatedBy: req.user.id
        };
        
        writeJsonFile('integration_configs.json', integrationConfigs);
        
        res.json({ 
            success: true, 
            message: `${key} integration configured successfully` 
        });
    } catch (error) {
        console.error('Error saving integration config:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to save integration configuration' 
        });
    }
});

// Test notification endpoint
app.post('/api/notifications/test', requireAuth, (req, res) => {
    try {
        const settings = readJsonFile('settings.json');
        
        // In a real application, you would send actual notifications here
        // For now, we'll just simulate success
        console.log('Test notification triggered by user:', req.user.id);
        console.log('Email notifications enabled:', settings.notifications?.emailNotifications);
        console.log('Slack integration enabled:', settings.notifications?.slackIntegration);
        
        // Simulate different outcomes based on settings
        if (settings.notifications?.emailNotifications) {
            res.json({ 
                success: true, 
                message: 'Test email notification sent successfully!' 
            });
        } else if (settings.notifications?.slackIntegration) {
            res.json({ 
                success: true, 
                message: 'Test Slack notification sent successfully!' 
            });
        } else {
            res.json({ 
                success: true, 
                message: 'Test notification triggered (no active notification channels configured)' 
            });
        }
    } catch (error) {
        console.error('Error sending test notification:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to send test notification' 
        });
    }
});

// Analytics API endpoints
app.get('/api/analytics/dashboard', requireAuth, (req, res) => {
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    const analytics = generateAnalyticsData(internships, applications);
    res.json(analytics);
});

// Enhanced analytics export endpoint
app.get('/api/analytics/export', requireAuth, (req, res) => {
    try {
        const { format = 'json' } = req.query;
        
        // Validate format
        if (!['json', 'csv'].includes(format)) {
            return res.status(400).json({ error: 'Invalid format. Use json or csv.' });
        }
        
        const internships = readJsonFile('internships.json');
        const applications = readJsonFile('applications.json');
        
        const timestamp = new Date().toISOString().split('T')[0];
        
        if (format === 'csv') {
            // Create comprehensive CSV
            let csv = 'Type,ID,Title/Name,Department/Email,Status,Date,Location,Duration,Stipend,Description\n';
            
            // Add internships
            internships.forEach(internship => {
                const row = [
                    'Internship',
                    `"${internship.id || ''}"`,
                    `"${(internship.title || '').replace(/"/g, '""')}"`,
                    `"${(internship.department || '').replace(/"/g, '""')}"`,
                    `"${internship.status || ''}"`,
                    `"${internship.postedDate || ''}"`,
                    `"${(internship.location || '').replace(/"/g, '""')}"`,
                    `"${internship.duration || ''}"`,
                    `"${internship.stipend || ''}"`,
                    `"${(internship.description || '').replace(/"/g, '""')}"`
                ];
                csv += row.join(',') + '\n';
            });
            
            // Add applications
            applications.forEach(application => {
                const row = [
                    'Application',
                    `"${application.id || ''}"`,
                    `"${(application.studentName || '').replace(/"/g, '""')}"`,
                    `"${(application.studentEmail || '').replace(/"/g, '""')}"`,
                    `"${application.status || ''}"`,
                    `"${application.appliedDate || ''}"`,
                    `"${application.internshipId || ''}"`,
                    '', // duration placeholder
                    '', // stipend placeholder
                    `"${(application.coverLetter || '').replace(/"/g, '""')}"`
                ];
                csv += row.join(',') + '\n';
            });
            
            const filename = `internship-data-export-${timestamp}.csv`;
            
            // Set proper headers for CSV download
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Length', Buffer.byteLength(csv, 'utf8'));
            
            return res.send(csv);
        } else {
            // JSON export
            const exportData = {
                exportInfo: {
                    exportDate: new Date().toISOString(),
                    totalInternships: internships.length,
                    totalApplications: applications.length,
                    version: '1.0',
                    exportedBy: req.user.id
                },
                internships: internships,
                applications: applications
            };
            
            const filename = `internship-data-export-${timestamp}.json`;
            
            // Set proper headers for JSON download
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            
            return res.json(exportData);
        }
    } catch (error) {
        console.error('Export error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to export data',
            error: error.message 
        });
    }
});

// Reports API endpoints
app.get('/api/reports/generate', requireAuth, (req, res) => {
    const { type, startDate, endDate } = req.query;
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    let filteredData = { internships, applications };
    
    if (startDate && endDate) {
        filteredData.internships = internships.filter(i => 
            i.postedDate >= startDate && i.postedDate <= endDate
        );
        filteredData.applications = applications.filter(a => 
            a.appliedDate >= startDate && a.appliedDate <= endDate
        );
    }
    
    const report = generateReport(type, filteredData);
    res.json(report);
});




// Add these routes to your existing server.js file after the existing routes
// and before the error handling middleware

// ============= STUDENT ROUTES =============

// Student Internships Page (Browse Jobs)
app.get('/student-internships', requireAuth, (req, res) => {
    if (req.user.role !== 'student') return res.redirect('/login');
    
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    // Filter internships based on query parameters
    let filteredInternships = internships.filter(i => i.status === 'active');
    const { search, department, location } = req.query;
    
    if (search) {
        const searchTerm = search.toLowerCase();
        filteredInternships = filteredInternships.filter(internship => 
            internship.title.toLowerCase().includes(searchTerm) ||
            internship.description.toLowerCase().includes(searchTerm) ||
            internship.department.toLowerCase().includes(searchTerm)
        );
    }
    
    if (department) {
        filteredInternships = filteredInternships.filter(i => 
            i.department.toLowerCase() === department.toLowerCase()
        );
    }
    
    if (location) {
        filteredInternships = filteredInternships.filter(i => 
            i.location.toLowerCase().includes(location.toLowerCase())
        );
    }
    
    res.render('student-internships', {
        user: req.user,
        internships: filteredInternships,
        applications: applications,
        searchQuery: search || '',
        selectedDepartment: department || '',
        selectedLocation: location || ''
    });
});

// Student Applications Page
app.get('/student-applications', requireAuth, (req, res) => {
    if (req.user.role !== 'student') return res.redirect('/login');
    
    const applications = readJsonFile('applications.json');
    const internships = readJsonFile('internships.json');
    
    // Get student's applications
    const studentApplications = applications
        .filter(app => app.studentEmail === req.user.email)
        .map(app => {
            const internship = internships.find(i => i.id === app.internshipId);
            return {
                ...app,
                internshipTitle: internship ? internship.title : 'Unknown Position',
                internshipDepartment: internship ? internship.department : 'Unknown Department',
                internshipLocation: internship ? internship.location : 'Unknown Location',
                internshipDuration: internship ? internship.duration : 'Unknown Duration'
            };
        })
        .sort((a, b) => new Date(b.appliedDate) - new Date(a.appliedDate));
    
    res.render('student-applications', {
        user: req.user,
        applications: studentApplications
    });
});

// Student Profile Page
app.get('/student-profile', requireAuth, (req, res) => {
    if (req.user.role !== 'student') return res.redirect('/login');
    
    const studentProfiles = readJsonFile('student_profiles.json');
    const profile = studentProfiles.find(p => p.studentEmail === req.user.email) || {};
    
    res.render('student-profile', {
        user: req.user,
        profile: profile
    });
});

// View Single Internship Details
app.get('/student-internships/:id', requireAuth, (req, res) => {
    if (req.user.role !== 'student') return res.redirect('/login');
    
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    const internship = internships.find(i => i.id === req.params.id);
    if (!internship) {
        return res.status(404).render('404', { user: req.user });
    }
    
    // Check if student has already applied
    const hasApplied = applications.some(app => 
        app.internshipId === req.params.id && app.studentEmail === req.user.email
    );
    
    res.render('internship-details', {
        user: req.user,
        internship: internship,
        hasApplied: hasApplied
    });
});

// Apply for Internship Page
app.get('/apply-internship/:id', requireAuth, (req, res) => {
    if (req.user.role !== 'student') return res.redirect('/login');
    
    const internships = readJsonFile('internships.json');
    const applications = readJsonFile('applications.json');
    
    const internship = internships.find(i => i.id === req.params.id);
    if (!internship) {
        return res.status(404).render('404', { user: req.user });
    }
    
    // Check if already applied
    const hasApplied = applications.some(app => 
        app.internshipId === req.params.id && app.studentEmail === req.user.email
    );
    
    if (hasApplied) {
        return res.redirect('/student-applications');
    }
    
    const studentProfiles = readJsonFile('student_profiles.json');
    const profile = studentProfiles.find(p => p.studentEmail === req.user.email) || {};
    
    res.render('apply-internship', {
        user: req.user,
        internship: internship,
        profile: profile
    });
});

// ============= STUDENT API ROUTES =============

// Submit Internship Application
app.post('/api/student/apply', requireAuth, (req, res) => {
    if (req.user.role !== 'student') {
        return res.status(403).json({ success: false, error: 'Access denied' });
    }
    
    try {
        const applications = readJsonFile('applications.json');
        const internships = readJsonFile('internships.json');
        
        const { internshipId, coverLetter } = req.body;
        
        // Check if internship exists
        const internship = internships.find(i => i.id === internshipId);
        if (!internship) {
            return res.status(404).json({ success: false, error: 'Internship not found' });
        }
        
        // Check if already applied
        const hasApplied = applications.some(app => 
            app.internshipId === internshipId && app.studentEmail === req.user.email
        );
        
        if (hasApplied) {
            return res.status(400).json({ success: false, error: 'You have already applied to this internship' });
        }
        
        // Create new application
        const newApplication = {
            id: uuidv4(),
            internshipId: internshipId,
            studentId: req.user.id,
            studentName: req.user.name || req.user.email.split('@')[0],
            studentEmail: req.user.email,
            resume: `${req.user.email.replace('@', '_')}_resume.pdf`, // Placeholder
            coverLetter: coverLetter || '',
            appliedDate: new Date().toISOString().split('T')[0],
            status: 'pending'
        };
        
        applications.push(newApplication);
        writeJsonFile('applications.json', applications);
        
        // Update internship application count
        const internshipIndex = internships.findIndex(i => i.id === internshipId);
        if (internshipIndex !== -1) {
            internships[internshipIndex].applicationsCount = 
                (internships[internshipIndex].applicationsCount || 0) + 1;
            writeJsonFile('internships.json', internships);
        }
        
        res.json({ 
            success: true, 
            message: 'Application submitted successfully!',
            applicationId: newApplication.id 
        });
        
    } catch (error) {
        console.error('Error submitting application:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// Update Student Profile
app.put('/api/student/profile', requireAuth, (req, res) => {
    if (req.user.role !== 'student') {
        return res.status(403).json({ success: false, error: 'Access denied' });
    }
    
    try {
        const studentProfiles = readJsonFile('student_profiles.json');
        const profileIndex = studentProfiles.findIndex(p => p.studentEmail === req.user.email);
        
        const updatedProfile = {
            studentId: req.user.id,
            studentEmail: req.user.email,
            ...req.body,
            updatedAt: new Date().toISOString()
        };
        
        if (profileIndex !== -1) {
            studentProfiles[profileIndex] = updatedProfile;
        } else {
            studentProfiles.push(updatedProfile);
        }
        
        writeJsonFile('student_profiles.json', studentProfiles);
        
        res.json({ 
            success: true, 
            message: 'Profile updated successfully!',
            profile: updatedProfile 
        });
        
    } catch (error) {
        console.error('Error updating profile:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// Upload Resume (Placeholder - in real app you'd handle file upload)
app.post('/api/student/resume', requireAuth, (req, res) => {
    if (req.user.role !== 'student') {
        return res.status(403).json({ success: false, error: 'Access denied' });
    }
    
    try {
        // In a real application, you would handle actual file upload here
        // For now, we'll just simulate it
        const studentProfiles = readJsonFile('student_profiles.json');
        const profileIndex = studentProfiles.findIndex(p => p.studentEmail === req.user.email);
        
        const resumeFileName = `${req.user.email.replace('@', '_')}_resume.pdf`;
        
        if (profileIndex !== -1) {
            studentProfiles[profileIndex].resume = resumeFileName;
            studentProfiles[profileIndex].resumeUpdatedAt = new Date().toISOString();
        } else {
            studentProfiles.push({
                studentId: req.user.id,
                studentEmail: req.user.email,
                resume: resumeFileName,
                resumeUpdatedAt: new Date().toISOString()
            });
        }
        
        writeJsonFile('student_profiles.json', studentProfiles);
        
        res.json({ 
            success: true, 
            message: 'Resume uploaded successfully!',
            fileName: resumeFileName 
        });
        
    } catch (error) {
        console.error('Error uploading resume:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// Get Student Dashboard Data
app.get('/api/student/dashboard', requireAuth, (req, res) => {
    if (req.user.role !== 'student') {
        return res.status(403).json({ success: false, error: 'Access denied' });
    }
    
    try {
        const internships = readJsonFile('internships.json');
        const applications = readJsonFile('applications.json');
        
        const studentApplications = applications.filter(app => app.studentEmail === req.user.email);
        
        const stats = {
            totalApplications: studentApplications.length,
            shortlisted: studentApplications.filter(app => app.status === 'shortlisted').length,
            pending: studentApplications.filter(app => app.status === 'pending').length,
            rejected: studentApplications.filter(app => app.status === 'rejected').length
        };
        
        const availableInternships = internships.filter(i => i.status === 'active').length;
        
        res.json({
            success: true,
            stats: stats,
            availableInternships: availableInternships,
            recentApplications: studentApplications.slice(-3).reverse()
        });
        
    } catch (error) {
        console.error('Error getting dashboard data:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});





// Helper function to generate analytics data
function generateAnalyticsData(internships, applications) {
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last6Months = new Date(now.getFullYear(), now.getMonth() - 6, 1);
    
    // Department breakdown
    const departmentStats = {};
    internships.forEach(i => {
        departmentStats[i.department] = (departmentStats[i.department] || 0) + 1;
    });
    
    // Monthly trends (last 6 months)
    const monthlyData = [];
    for (let i = 5; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthKey = date.toISOString().substr(0, 7);
        const monthName = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        
        const monthInternships = internships.filter(i => 
            i.postedDate && i.postedDate.startsWith(monthKey)
        ).length;
        
        const monthApplications = applications.filter(a => 
            a.appliedDate && a.appliedDate.startsWith(monthKey)
        ).length;
        
        monthlyData.push({
            month: monthName,
            internships: monthInternships,
            applications: monthApplications
        });
    }
    
    // Application status breakdown
    const statusBreakdown = {
        pending: applications.filter(a => a.status === 'pending').length,
        shortlisted: applications.filter(a => a.status === 'shortlisted').length,
        rejected: applications.filter(a => a.status === 'rejected').length
    };
    
    // Top performing internships
    const internshipPerformance = internships.map(i => {
        const applicationCount = applications.filter(a => a.internshipId === i.id).length;
        return {
            title: i.title,
            department: i.department,
            applications: applicationCount,
            conversionRate: applicationCount > 0 ? 
                (applications.filter(a => a.internshipId === i.id && a.status === 'shortlisted').length / applicationCount * 100).toFixed(1) : 0
        };
    }).sort((a, b) => b.applications - a.applications).slice(0, 5);
    
    return {
        summary: {
            totalInternships: internships.length,
            totalApplications: applications.length,
            activeInternships: internships.filter(i => i.status === 'active').length,
            avgApplicationsPerInternship: internships.length > 0 ? (applications.length / internships.length).toFixed(1) : 0
        },
        departmentStats,
        monthlyTrends: monthlyData,
        statusBreakdown,
        topPerformingInternships: internshipPerformance,
        recentActivity: {
            newInternshipsLastWeek: internships.filter(i => {
                const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                return new Date(i.postedDate) >= weekAgo;
            }).length,
            newApplicationsLastWeek: applications.filter(a => {
                const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                return new Date(a.appliedDate) >= weekAgo;
            }).length
        }
    };
}

// Helper function to generate reports
function generateReport(type, data) {
    const { internships, applications } = data;
    
    switch (type) {
        case 'internships':
            return {
                title: 'Internships Report',
                data: internships,
                summary: {
                    total: internships.length,
                    active: internships.filter(i => i.status === 'active').length,
                    closed: internships.filter(i => i.status === 'closed').length
                }
            };
        case 'applications':
            return {
                title: 'Applications Report',
                data: applications,
                summary: {
                    total: applications.length,
                    pending: applications.filter(a => a.status === 'pending').length,
                    shortlisted: applications.filter(a => a.status === 'shortlisted').length,
                    rejected: applications.filter(a => a.status === 'rejected').length
                }
            };
        case 'performance':
            const performanceData = internships.map(i => {
                const internshipApps = applications.filter(a => a.internshipId === i.id);
                return {
                    title: i.title,
                    department: i.department,
                    totalApplications: internshipApps.length,
                    shortlisted: internshipApps.filter(a => a.status === 'shortlisted').length,
                    conversionRate: internshipApps.length > 0 ? 
                        (internshipApps.filter(a => a.status === 'shortlisted').length / internshipApps.length * 100).toFixed(1) : 0
                };
            });
            
            return {
                title: 'Performance Report',
                data: performanceData,
                summary: {
                    avgConversionRate: performanceData.length > 0 ? 
                        (performanceData.reduce((sum, p) => sum + parseFloat(p.conversionRate), 0) / performanceData.length).toFixed(1) : 0
                }
            };
        default:
            return { title: 'Unknown Report Type', data: [], summary: {} };
    }
}

// Create data directory if it doesn't exist
if (!fs.existsSync(path.join(__dirname, 'data'))) {
    fs.mkdirSync(path.join(__dirname, 'data'));
}

// Initialize data files with sample data
const initializeData = () => {
    // Sample internships data
    const sampleInternships = [
        {
            id: "internship-1",
            title: "Software Development Intern",
            department: "Technology",
            location: "New York, NY",
            duration: "3 months",
            stipend: "$2000/month",
            description: "Join our technology team and work on cutting-edge software solutions.",
            requirements: "Computer Science student, JavaScript knowledge preferred",
            postedDate: "2024-01-15",
            status: "active",
            applicationsCount: 12
        },
        {
            id: "internship-2", 
            title: "Digital Marketing Intern",
            department: "Marketing",
            location: "Remote",
            duration: "4 months", 
            stipend: "$1500/month",
            description: "Help develop and execute digital marketing campaigns.",
            requirements: "Marketing or Business student, social media experience",
            postedDate: "2024-01-10",
            status: "active",
            applicationsCount: 8
        }
    ];

    // Sample applications data
    const sampleApplications = [
        {
            id: "app-1",
            internshipId: "internship-1",
            studentId: "student-1",
            studentName: "John Doe",
            studentEmail: "john.doe@email.com",
            resume: "john_doe_resume.pdf",
            coverLetter: "Passionate about software development...",
            appliedDate: "2024-01-16",
            status: "pending"
        },
        {
            id: "app-2",
            internshipId: "internship-1", 
            studentId: "student-2",
            studentName: "Jane Smith",
            studentEmail: "jane.smith@email.com",
            resume: "jane_smith_resume.pdf",
            coverLetter: "Experienced in full-stack development...",
            appliedDate: "2024-01-17",
            status: "shortlisted"
        }
    ];

    // Default settings
    const defaultSettings = {
        company: {
            name: "TechCorp Innovations",
            logo: "/images/company-logo.png",
            website: "https://techcorp.com",
            description: "Leading technology company focused on innovation and excellence.",
            address: "123 Tech Street, Silicon Valley, CA 94000",
            phone: "+1 (555) 123-4567",
            email: "hr@techcorp.com"
        },
        notifications: {
            emailNotifications: true,
            slackIntegration: false,
            weeklyReports: true,
            instantAlerts: true
        },
        internshipDefaults: {
            defaultDuration: "3 months",
            autoClose: true,
            autoCloseAfterDays: 30,
            requireCoverLetter: true,
            allowRemote: true
        },
        preferences: {
            theme: "light",
            language: "en",
            timezone: "America/New_York",
            dateFormat: "MM/DD/YYYY"
        },
        integrations: {
            googleWorkspace: false,
            microsoftOffice: false,
            slack: false,
            teams: false
        }
    };

    // Write sample data if files don't exist
    if (!fs.existsSync(path.join(__dirname, 'data', 'internships.json'))) {
        writeJsonFile('internships.json', sampleInternships);
    }
    
    if (!fs.existsSync(path.join(__dirname, 'data', 'applications.json'))) {
        writeJsonFile('applications.json', sampleApplications);
    }
    
    if (!fs.existsSync(path.join(__dirname, 'data', 'settings.json'))) {
        writeJsonFile('settings.json', defaultSettings);
    }
    
    // Initialize integration configs file
    if (!fs.existsSync(path.join(__dirname, 'data', 'integration_configs.json'))) {
        writeJsonFile('integration_configs.json', {});
    }
};

// Initialize sample data
initializeData();

// Add error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({ 
        success: false, 
        message: 'Internal server error' 
    });
});

// Handle 404 for protected routes
// app.use((req, res) => {
//     const token = req.cookies.token;
//     if (token) {
//         try {
//             const jwt = require('jsonwebtoken');
//             jwt.verify(token, process.env.JWT_SECRET);
//             // User is authenticated but route not found
//             return res.status(404).render('404', { user: { id: 'authenticated' } });
//         } catch (error) {
//             // Invalid token, redirect to login
//             return res.redirect('/login');
//         }
//     }
//     // No token, redirect to login
//     res.redirect('/login');
// });
// Handle 404 for protected routes
app.use((req, res) => {
    const token = req.cookies.token;
    if (token) {
        try {
            const jwt = require('jsonwebtoken');
            jwt.verify(token, process.env.JWT_SECRET);
            // User is authenticated but route not found
            return res.status(404).render('404', { 
                user: { id: 'authenticated' },
                title: 'Page Not Found'
            });
        } catch (error) {
            // Invalid token, redirect to login
            return res.redirect('/login');
        }
    }
    // No token, redirect to login
    res.redirect('/login');
});
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});