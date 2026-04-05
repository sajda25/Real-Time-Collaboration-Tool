const express = require('express');
const router = express.Router();
const Whiteboard = require('../models/Whiteboard');
const Activity = require('../models/Activity');
const { protect, optionalAuth } = require('../middleware/auth');

// @route   GET /api/whiteboards
// @desc    Get all whiteboards for user
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const whiteboards = await Whiteboard.find({
      $or: [
        { owner: req.user._id },
        { 'collaborators.user': req.user._id }
      ]
    })
    .sort({ lastModified: -1 })
    .populate('owner', 'username avatar')
    .populate('lastModifiedBy', 'username')
    .select('-drawingData');

    res.json({
      success: true,
      count: whiteboards.length,
      whiteboards
    });
  } catch (error) {
    console.error('Get whiteboards error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   GET /api/whiteboards/:roomId
// @desc    Get whiteboard by room ID
// @access  Private/Public (if whiteboard is public)
router.get('/:roomId', optionalAuth, async (req, res) => {
  try {
    const whiteboard = await Whiteboard.findOne({ roomId: req.params.roomId })
      .populate('owner', 'username avatar')
      .populate('collaborators.user', 'username avatar')
      .populate('lastModifiedBy', 'username');

    if (!whiteboard) {
      return res.status(404).json({
        success: false,
        message: 'Whiteboard not found'
      });
    }

    // Check permissions
    if (!whiteboard.isPublic && req.user) {
      const hasAccess = whiteboard.hasPermission(req.user._id, 'viewer');
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }
    } else if (!whiteboard.isPublic && !req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    res.json({
      success: true,
      whiteboard
    });
  } catch (error) {
    console.error('Get whiteboard error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/whiteboards
// @desc    Create new whiteboard
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const { title, roomId, isPublic } = req.body;

    const whiteboard = await Whiteboard.create({
      title: title || 'Untitled Whiteboard',
      roomId: roomId || `whiteboard-${Date.now()}`,
      owner: req.user._id,
      isPublic: isPublic || false,
      lastModifiedBy: req.user._id
    });

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'whiteboard_created',
      target: 'whiteboard',
      targetId: whiteboard._id,
      roomId: whiteboard.roomId
    });

    res.status(201).json({
      success: true,
      whiteboard
    });
  } catch (error) {
    console.error('Create whiteboard error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   PUT /api/whiteboards/:roomId
// @desc    Update whiteboard
// @access  Private
router.put('/:roomId', protect, async (req, res) => {
  try {
    const whiteboard = await Whiteboard.findOne({ roomId: req.params.roomId });

    if (!whiteboard) {
      return res.status(404).json({
        success: false,
        message: 'Whiteboard not found'
      });
    }

    // Check permissions
    if (!whiteboard.hasPermission(req.user._id, 'editor')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to edit this whiteboard'
      });
    }

    const { title, thumbnail } = req.body;

    if (title !== undefined) {
      whiteboard.title = title;
    }

    if (thumbnail !== undefined) {
      whiteboard.thumbnail = thumbnail;
    }

    whiteboard.lastModified = Date.now();
    whiteboard.lastModifiedBy = req.user._id;

    await whiteboard.save();

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'whiteboard_edited',
      target: 'whiteboard',
      targetId: whiteboard._id,
      roomId: whiteboard.roomId
    });

    res.json({
      success: true,
      whiteboard
    });
  } catch (error) {
    console.error('Update whiteboard error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/whiteboards/:roomId/drawing
// @desc    Add drawing data to whiteboard
// @access  Private
router.post('/:roomId/drawing', protect, async (req, res) => {
  try {
    const whiteboard = await Whiteboard.findOne({ roomId: req.params.roomId });

    if (!whiteboard) {
      return res.status(404).json({
        success: false,
        message: 'Whiteboard not found'
      });
    }

    if (!whiteboard.hasPermission(req.user._id, 'editor')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    const { stroke } = req.body;
    
    whiteboard.drawingData.push({
      ...stroke,
      timestamp: Date.now()
    });

    whiteboard.lastModified = Date.now();
    whiteboard.lastModifiedBy = req.user._id;

    await whiteboard.save();

    res.json({
      success: true,
      message: 'Drawing data saved'
    });
  } catch (error) {
    console.error('Add drawing error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/whiteboards/:roomId/clear
// @desc    Clear whiteboard
// @access  Private
router.post('/:roomId/clear', protect, async (req, res) => {
  try {
    const whiteboard = await Whiteboard.findOne({ roomId: req.params.roomId });

    if (!whiteboard) {
      return res.status(404).json({
        success: false,
        message: 'Whiteboard not found'
      });
    }

    if (!whiteboard.hasPermission(req.user._id, 'editor')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    whiteboard.drawingData = [];
    whiteboard.lastModified = Date.now();
    whiteboard.lastModifiedBy = req.user._id;

    await whiteboard.save();

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'whiteboard_cleared',
      target: 'whiteboard',
      targetId: whiteboard._id,
      roomId: whiteboard.roomId
    });

    res.json({
      success: true,
      message: 'Whiteboard cleared'
    });
  } catch (error) {
    console.error('Clear whiteboard error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   DELETE /api/whiteboards/:roomId
// @desc    Delete whiteboard
// @access  Private (owner only)
router.delete('/:roomId', protect, async (req, res) => {
  try {
    const whiteboard = await Whiteboard.findOne({ roomId: req.params.roomId });

    if (!whiteboard) {
      return res.status(404).json({
        success: false,
        message: 'Whiteboard not found'
      });
    }

    // Only owner can delete
    if (whiteboard.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this whiteboard'
      });
    }

    await whiteboard.deleteOne();

    // Log activity
    await Activity.create({
      user: req.user._id,
      action: 'whiteboard_deleted',
      target: 'whiteboard',
      targetId: whiteboard._id,
      roomId: whiteboard.roomId
    });

    res.json({
      success: true,
      message: 'Whiteboard deleted'
    });
  } catch (error) {
    console.error('Delete whiteboard error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
