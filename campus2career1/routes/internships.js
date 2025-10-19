const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// Helper functions for JSON file operations
const readJsonFile = (filename) => {
    try {
        const data = fs.readFileSync(path.join(__dirname, '..', 'data', filename), 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
};

const writeJsonFile = (filename, data) => {
    fs.writeFileSync(
        path.join(__dirname, '..', 'data', filename),
        JSON.stringify(data, null, 2)
    );
};

// GET /internships - List all internships with search and filter
router.get('/', (req, res) => {
    try {
        let internships = readJsonFile('internships.json');
        const { search, department, status, location, limit = 10, page = 1 } = req.query;
        
        // Apply filters
        if (search) {
            const searchTerm = search.toLowerCase();
            internships = internships.filter(internship => 
                internship.title.toLowerCase().includes(searchTerm) ||
                internship.description.toLowerCase().includes(searchTerm) ||
                internship.requirements.toLowerCase().includes(searchTerm)
            );
        }
        
        if (department) {
            internships = internships.filter(internship => 
                internship.department.toLowerCase() === department.toLowerCase()
            );
        }
        
        if (status) {
            internships = internships.filter(internship => internship.status === status);
        }
        
        if (location) {
            internships = internships.filter(internship => 
                internship.location.toLowerCase().includes(location.toLowerCase())
            );
        }
        
        // Pagination
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + parseInt(limit);
        const paginatedInternships = internships.slice(startIndex, endIndex);
        
        res.json({
            success: true,
            data: paginatedInternships,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(internships.length / limit),
                totalItems: internships.length,
                itemsPerPage: parseInt(limit)
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// GET /internships/:id - Get specific internship
router.get('/:id', (req, res) => {
    try {
        const internships = readJsonFile('internships.json');
        const internship = internships.find(i => i.id === req.params.id);
        
        if (!internship) {
            return res.status(404).json({ success: false, error: 'Internship not found' });
        }
        
        res.json({ success: true, data: internship });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// POST /internships - Create new internship
router.post('/', (req, res) => {
    try {
        const internships = readJsonFile('internships.json');
        const applications = readJsonFile('applications.json');
        
        // Validate required fields
        const requiredFields = ['title', 'department', 'location', 'duration', 'description'];
        for (const field of requiredFields) {
            if (!req.body[field]) {
                return res.status(400).json({ 
                    success: false, 
                    error: `${field} is required` 
                });
            }
        }
        
        const newInternship = {
            id: uuidv4(),
            title: req.body.title,
            department: req.body.department,
            location: req.body.location,
            duration: req.body.duration,
            stipend: req.body.stipend || 'Not specified',
            type: req.body.type || 'Full-time',
            description: req.body.description,
            requirements: req.body.requirements || '',
            skills: req.body.skills || [],
            postedDate: new Date().toISOString().split('T')[0],
            deadline: req.body.deadline || null,
            status: 'active',
            applicationsCount: 0,
            viewsCount: 0,
            companyId: req.body.companyId || 'company-1', // Default company ID
            postedBy: req.body.postedBy || 'HR Admin'
        };
        
        internships.push(newInternship);
        writeJsonFile('internships.json', internships);
        
        res.status(201).json({ 
            success: true, 
            message: 'Internship created successfully',
            data: newInternship 
        });
    } catch (error) {
        console.error('Error creating internship:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// PUT /internships/:id - Update internship
router.put('/:id', (req, res) => {
    try {
        const internships = readJsonFile('internships.json');
        const index = internships.findIndex(i => i.id === req.params.id);
        
        if (index === -1) {
            return res.status(404).json({ success: false, error: 'Internship not found' });
        }
        
        // Update internship with new data
        const updatedInternship = {
            ...internships[index],
            ...req.body,
            id: req.params.id, // Ensure ID doesn't change
            updatedDate: new Date().toISOString().split('T')[0]
        };
        
        internships[index] = updatedInternship;
        writeJsonFile('internships.json', internships);
        
        res.json({ 
            success: true, 
            message: 'Internship updated successfully',
            data: updatedInternship 
        });
    } catch (error) {
        console.error('Error updating internship:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// DELETE /internships/:id - Delete internship
router.delete('/:id', (req, res) => {
    try {
        const internships = readJsonFile('internships.json');
        const applications = readJsonFile('applications.json');
        
        const internshipIndex = internships.findIndex(i => i.id === req.params.id);
        
        if (internshipIndex === -1) {
            return res.status(404).json({ success: false, error: 'Internship not found' });
        }
        
        // Remove internship
        const deletedInternship = internships.splice(internshipIndex, 1)[0];
        writeJsonFile('internships.json', internships);
        
        // Also remove related applications
        const filteredApplications = applications.filter(app => app.internshipId !== req.params.id);
        writeJsonFile('applications.json', filteredApplications);
        
        res.json({ 
            success: true, 
            message: 'Internship and related applications deleted successfully',
            data: deletedInternship 
        });
    } catch (error) {
        console.error('Error deleting internship:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// GET /internships/:id/applications - Get applications for specific internship
router.get('/:id/applications', (req, res) => {
    try {
        const applications = readJsonFile('applications.json');
        const internshipApplications = applications.filter(app => app.internshipId === req.params.id);
        
        // Sort by application date (most recent first)
        internshipApplications.sort((a, b) => new Date(b.appliedDate) - new Date(a.appliedDate));
        
        res.json({ 
            success: true, 
            data: internshipApplications,
            count: internshipApplications.length 
        });
    } catch (error) {
        console.error('Error fetching applications:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// PUT /internships/:id/status - Update internship status (active, closed, draft)
router.put('/:id/status', (req, res) => {
    try {
        const internships = readJsonFile('internships.json');
        const index = internships.findIndex(i => i.id === req.params.id);
        
        if (index === -1) {
            return res.status(404).json({ success: false, error: 'Internship not found' });
        }
        
        const { status } = req.body;
        const validStatuses = ['active', 'closed', 'draft', 'expired'];
        
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ 
                success: false, 
                error: 'Invalid status. Must be one of: active, closed, draft, expired' 
            });
        }
        
        internships[index].status = status;
        internships[index].statusUpdatedDate = new Date().toISOString().split('T')[0];
        
        writeJsonFile('internships.json', internships);
        
        res.json({ 
            success: true, 
            message: `Internship status updated to ${status}`,
            data: internships[index] 
        });
    } catch (error) {
        console.error('Error updating status:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// POST /internships/:id/view - Increment view count
router.post('/:id/view', (req, res) => {
    try {
        const internships = readJsonFile('internships.json');
        const index = internships.findIndex(i => i.id === req.params.id);
        
        if (index === -1) {
            return res.status(404).json({ success: false, error: 'Internship not found' });
        }
        
        internships[index].viewsCount = (internships[index].viewsCount || 0) + 1;
        writeJsonFile('internships.json', internships);
        
        res.json({ 
            success: true, 
            viewsCount: internships[index].viewsCount 
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// GET /internships/stats/summary - Get internship statistics
router.get('/stats/summary', (req, res) => {
    try {
        const internships = readJsonFile('internships.json');
        const applications = readJsonFile('applications.json');
        
        const stats = {
            totalInternships: internships.length,
            activeInternships: internships.filter(i => i.status === 'active').length,
            closedInternships: internships.filter(i => i.status === 'closed').length,
            draftInternships: internships.filter(i => i.status === 'draft').length,
            totalApplications: applications.length,
            pendingApplications: applications.filter(a => a.status === 'pending').length,
            shortlistedApplications: applications.filter(a => a.status === 'shortlisted').length,
            rejectedApplications: applications.filter(a => a.status === 'rejected').length,
            departmentBreakdown: {},
            monthlyPosting: {}
        };
        
        // Department breakdown
        internships.forEach(internship => {
            stats.departmentBreakdown[internship.department] = 
                (stats.departmentBreakdown[internship.department] || 0) + 1;
        });
        
        // Monthly posting trends (last 6 months)
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const monthKey = date.toISOString().substr(0, 7); // YYYY-MM format
            stats.monthlyPosting[monthKey] = internships.filter(internship => 
                internship.postedDate && internship.postedDate.startsWith(monthKey)
            ).length;
        }
        
        res.json({ success: true, data: stats });
    } catch (error) {
        console.error('Error generating stats:', error);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

module.exports = router;