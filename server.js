// server.js
// Task Board - Monolithic Application
// ENGSE207 Software Architecture - Week 3 Lab

// ========================================
// PART 1: IMPORT DEPENDENCIES
// ========================================

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// ========================================
// PART 2: INITIALIZE APPLICATION
// ========================================

const app = express();
const PORT = 3000;

// ========================================
// PART 3: MIDDLEWARE CONFIGURATION
// ========================================

// Parse JSON request bodies
app.use(express.json());

// Serve static files from 'public' folder
app.use(express.static('public'));

// ========================================
// PART 4: DATABASE CONNECTION
// ========================================

const db = new sqlite3.Database('./database/tasks.db', (err) => {
    if (err) {
        console.error('Error connecting to database:', err.message);
    } else {
        console.log('✅ Connected to SQLite database');
    }
});

// ========================================
// PART 5: API ROUTES - GET ALL TASKS
// ========================================

// GET /api/tasks - return all tasks
app.get('/api/tasks', (req, res) => {
    const sql = 'SELECT * FROM tasks ORDER BY created_at DESC';

    db.all(sql, [], (err, rows) => {
        if (err) {
            console.error('Error fetching tasks:', err.message);
            return res.status(500).json({ error: 'Failed to fetch tasks' });
        }

        res.json({ tasks: rows });
    });
});

// ========================================
// PART 6: API ROUTES - GET SINGLE TASK
// ========================================

// GET /api/tasks/:id - return a single task by ID
app.get('/api/tasks/:id', (req, res) => {
    const { id } = req.params;
    const sql = 'SELECT * FROM tasks WHERE id = ?';

    db.get(sql, [id], (err, row) => {
        if (err) {
            console.error('Error fetching task:', err.message);
            return res.status(500).json({ error: 'Failed to fetch task' });
        }

        if (!row) {
            return res.status(404).json({ error: 'Task not found' });
        }

        res.json({ task: row });
    });
});

// ========================================
// PART 7: API ROUTES - CREATE TASK
// ========================================

// POST /api/tasks - create a new task
app.post('/api/tasks', (req, res) => {
    const { title, description, priority } = req.body;

    // Validation
    if (!title || title.trim() === '') {
        return res.status(400).json({ error: 'Title is required' });
    }

    const sql = `
        INSERT INTO tasks (title, description, status, priority)
        VALUES (?, ?, 'TODO', ?)
    `;

    const values = [
        title.trim(),
        description && description.trim() !== '' ? description.trim() : null,
        priority || 'MEDIUM'
    ];

    db.run(sql, values, function (err) {
        if (err) {
            console.error('Error creating task:', err.message);
            return res.status(500).json({ error: 'Failed to create task' });
        }

        const newId = this.lastID;

        db.get('SELECT * FROM tasks WHERE id = ?', [newId], (err2, row) => {
            if (err2) {
                console.error('Error fetching new task:', err2.message);
                return res.status(500).json({
                    error: 'Task created but failed to fetch'
                });
            }

            res.status(201).json({
                message: 'Task created successfully',
                task: row
            });
        });
    });
});

// ========================================
// PART 8: API ROUTES - UPDATE TASK (PUT)
// ========================================

// PUT /api/tasks/:id - update an existing task (full update / multiple fields)
app.put('/api/tasks/:id', (req, res) => {
    const { id } = req.params;
    const { title, description, status, priority } = req.body;

    const updates = [];
    const values = [];

    if (title !== undefined) {
        if (title.trim() === '') {
            return res.status(400).json({ error: 'Title cannot be empty' });
        }
        updates.push('title = ?');
        values.push(title.trim());
    }

    if (description !== undefined) {
        if (description === null || description.trim() === '') {
            updates.push('description = NULL');
        } else {
            updates.push('description = ?');
            values.push(description.trim());
        }
    }

    if (status !== undefined) {
        const validStatuses = ['TODO', 'IN_PROGRESS', 'DONE'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                error: 'Invalid status. Must be TODO, IN_PROGRESS, or DONE'
            });
        }
        updates.push('status = ?');
        values.push(status);
    }

    if (priority !== undefined) {
        const validPriorities = ['LOW', 'MEDIUM', 'HIGH'];
        if (!validPriorities.includes(priority)) {
            return res.status(400).json({
                error: 'Invalid priority. Must be LOW, MEDIUM, or HIGH'
            });
        }
        updates.push('priority = ?');
        values.push(priority);
    }

    if (updates.length === 0) {
        return res
            .status(400)
            .json({ error: 'No valid fields provided for update' });
    }

    values.push(id);
    const sql = `UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`;

    db.run(sql, values, function (err) {
        if (err) {
            console.error('Error updating task:', err.message);
            return res.status(500).json({ error: 'Failed to update task' });
        }

        if (this.changes === 0) {
            return res.status(404).json({ error: 'Task not found' });
        }

        db.get('SELECT * FROM tasks WHERE id = ?', [id], (err2, row) => {
            if (err2) {
                console.error(
                    'Error fetching updated task:',
                    err2.message
                );
                return res.status(500).json({
                    error: 'Task updated but failed to fetch'
                });
            }

            res.json({
                message: 'Task updated successfully',
                task: row
            });
        });
    });
});

// ========================================
// PART 9: API ROUTES - DELETE TASK
// ========================================

// DELETE /api/tasks/:id - delete a task
app.delete('/api/tasks/:id', (req, res) => {
    const { id } = req.params;
    const sql = 'DELETE FROM tasks WHERE id = ?';

    db.run(sql, [id], function (err) {
        if (err) {
            console.error('Error deleting task:', err.message);
            return res.status(500).json({ error: 'Failed to delete task' });
        }

        if (this.changes === 0) {
            return res.status(404).json({ error: 'Task not found' });
        }

        res.json({ message: 'Task deleted successfully' });
    });
});

// ========================================
// PART 10: API ROUTES - UPDATE STATUS (PATCH)
// ========================================

// PATCH /api/tasks/:id/status - update only status
app.patch('/api/tasks/:id/status', (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['TODO', 'IN_PROGRESS', 'DONE'];
    if (!validStatuses.includes(status)) {
        return res.status(400).json({
            error: 'Invalid status. Must be TODO, IN_PROGRESS, or DONE'
        });
    }

    const sql = 'UPDATE tasks SET status = ? WHERE id = ?';

    db.run(sql, [status, id], function (err) {
        if (err) {
            console.error('Error updating status:', err.message);
            return res.status(500).json({ error: 'Failed to update status' });
        }

        if (this.changes === 0) {
            return res.status(404).json({ error: 'Task not found' });
        }

        db.get('SELECT * FROM tasks WHERE id = ?', [id], (err2, row) => {
            if (err2) {
                console.error(
                    'Error fetching updated task:',
                    err2.message
                );
                return res.status(500).json({
                    error: 'Status updated but failed to fetch'
                });
            }

            res.json({
                message: 'Status updated successfully',
                task: row
            });
        });
    });
});

// ========================================
// PART 11: SERVE FRONTEND
// ========================================

// Serve index.html for root path
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ========================================
// PART 12: START SERVER
// ========================================

const server = app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log('📝 Task Board application started');
    console.log('📊 Architecture: Monolithic (All-in-one)');
});

// ========================================
// PART 13: GRACEFUL SHUTDOWN (BONUS)
// ========================================

process.on('SIGINT', () => {
    console.log('\n🛑 Caught SIGINT. Shutting down gracefully...');
    server.close(() => {
        console.log('🛑 HTTP server closed');
        db.close((err) => {
            if (err) {
                console.error('Error closing database:', err.message);
            } else {
                console.log('✅ Database connection closed');
            }
            process.exit(0);
        });
    });
});
