const express = require('express');
const router = express.Router();
const Document = require('../models/Document');
const Activity = require('../models/Activity');
const { protect, optionalAuth } = require('../middleware/auth');

// @route   GET /api/documents
// @desc    Get all documents for user
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const documents = await Document.find({
      $or: [
        { owner: req.user._id },
        { 'collaborators.user': req.user._id }
      ]
    })
    .sort({ lastModified: -1 })
    .populate('owner', 'username avatar')
    .populate('lastModifiedBy', 'username')
    .select('-versions');

    res.json({
      success: true,
      count: documents.length,
      documents
    });
  } catch (error) {
    console.error('Get documents error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   GET /api/documents/:roomId
// @desc    Get document by room ID
// @access  Private/Public (if document is public)
router.get('/:roomId', optionalAuth, async (req, res) => {
  try {
    const document = await Document.findOne({ roomId: req.params.roomId })
      .populate('owner', 'username avatar')
      .populate('collaborators.user', 'username avatar')
      .populate('lastModifiedBy', 'username');

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    // Check permissions
    if (!document.isPublic && req.user) {
      const hasAccess = document.hasPermission(req.user._id, 'viewer');
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }
    } else if (!document.isPublic && !req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    res.json({
      success: true,
      document
    });
  } catch (error) {
    console.error('Get document error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/documents
// @desc    Create new document
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const { title, roomId, content, isPublic } = req.body;

    const document = await Document.create({
      title: title || 'Untitled Document',
      roomId: roomId || `doc-${Date.now()}`,
      content: content || '',
      owner: req.user._id,
      isPublic: isPublic || false,
      lastModifiedBy: req.user._id
    });

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'document_created',
      target: 'document',
      targetId: document._id,
      roomId: document.roomId
    });

    res.status(201).json({
      success: true,
      document
    });
  } catch (error) {
    console.error('Create document error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   PUT /api/documents/:roomId
// @desc    Update document
// @access  Private
router.put('/:roomId', protect, async (req, res) => {
  try {
    const document = await Document.findOne({ roomId: req.params.roomId });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    // Check permissions
    if (!document.hasPermission(req.user._id, 'editor')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to edit this document'
      });
    }

    const { content, title } = req.body;

    if (content !== undefined) {
      document.content = content;
      document.wordCount = content.trim().split(/\s+/).filter(w => w).length;
      document.characterCount = content.length;
    }

    if (title !== undefined) {
      document.title = title;
    }

    document.lastModified = Date.now();
    document.lastModifiedBy = req.user._id;

    await document.save();

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'document_edited',
      target: 'document',
      targetId: document._id,
      roomId: document.roomId
    });

    res.json({
      success: true,
      document
    });
  } catch (error) {
    console.error('Update document error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/documents/:roomId/versions
// @desc    Save document version
// @access  Private
router.post('/:roomId/versions', protect, async (req, res) => {
  try {
    const document = await Document.findOne({ roomId: req.params.roomId });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    if (!document.hasPermission(req.user._id, 'editor')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    document.saveVersion(req.body.content, req.user._id);
    await document.save();

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'version_saved',
      target: 'document',
      targetId: document._id,
      roomId: document.roomId,
      details: { versionNumber: document.currentVersion - 1 }
    });

    res.json({
      success: true,
      message: 'Version saved',
      version: document.currentVersion - 1
    });
  } catch (error) {
    console.error('Save version error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   GET /api/documents/:roomId/versions
// @desc    Get document versions
// @access  Private
router.get('/:roomId/versions', protect, async (req, res) => {
  try {
    const document = await Document.findOne({ roomId: req.params.roomId })
      .populate('versions.savedBy', 'username avatar');

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    if (!document.hasPermission(req.user._id, 'viewer')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    res.json({
      success: true,
      versions: document.versions,
      currentVersion: document.currentVersion
    });
  } catch (error) {
    console.error('Get versions error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/documents/:roomId/versions/:versionNumber/restore
// @desc    Restore document to specific version
// @access  Private
router.post('/:roomId/versions/:versionNumber/restore', protect, async (req, res) => {
  try {
    const document = await Document.findOne({ roomId: req.params.roomId });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    if (!document.hasPermission(req.user._id, 'editor')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    const versionNumber = parseInt(req.params.versionNumber);
    const version = document.versions.find(v => v.versionNumber === versionNumber);

    if (!version) {
      return res.status(404).json({
        success: false,
        message: 'Version not found'
      });
    }

    document.content = version.content;
    document.lastModified = Date.now();
    document.lastModifiedBy = req.user._id;

    await document.save();

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'version_restored',
      target: 'document',
      targetId: document._id,
      roomId: document.roomId,
      details: { versionNumber }
    });

    res.json({
      success: true,
      message: 'Version restored',
      document
    });
  } catch (error) {
    console.error('Restore version error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   DELETE /api/documents/:roomId
// @ desc    Delete document
// @access  Private (owner only)
router.delete('/:roomId', protect, async (req, res) => {
  try {
    const document = await Document.findOne({ roomId: req.params.roomId });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }

    // Only owner can delete
    if (document.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this document'
      });
    }

    await document.deleteOne();

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'document_deleted',
      target: 'document',
      targetId: document._id,
      roomId: document.roomId
    });

    res.json({
      success: true,
      message: 'Document deleted'
    });
  } catch (error) {
    console.error('Delete document error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
