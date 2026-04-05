const express = require('express');
const router = express.Router();
const Activity = require('../models/Activity');
const Document = require('../models/Document');
const Whiteboard = require('../models/Whiteboard');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

// @route   GET /api/analytics/overview
// @desc    Get analytics overview
// @access  Private
router.get('/overview', protect, async (req, res) => {
  try {
    const userId = req.user._id;

    // Get user's documents and whiteboards count
    const documentCount = await Document.countDocuments({
      $or: [
        { owner: userId },
        { 'collaborators.user': userId }
      ]
    });

    const whiteboardCount = await Whiteboard.countDocuments({
      $or: [
        { owner: userId },
        { 'collaborators.user': userId }
      ]
    });

    // Get recent activity (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentActivity = await Activity.find({
      $or: [
        { user: userId },
        { roomId: { $in: await getUserRoomIds(userId) } }
      ],
      timestamp: { $gte: thirtyDaysAgo }
    })
    .sort({ timestamp: -1 })
    .limit(50)
    .populate('user', 'username avatar');

    // Activity by action type
    const activityByType = await Activity.aggregate([
      {
        $match: {
          user: userId,
          timestamp: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: '$action',
          count: { $sum: 1 }
        }
      }
    ]);

    // Active collaborators
    const collaboratorIds = new Set();
    const userDocs = await Document.find({ owner: userId }).select('collaborators');
    const userBoards = await Whiteboard.find({ owner: userId }).select('collaborators');
    
    userDocs.forEach(doc => {
      doc.collaborators.forEach(c => collaboratorIds.add(c.user.toString()));
    });
    userBoards.forEach(board => {
      board.collaborators.forEach(c => collaboratorIds.add(c.user.toString()));
    });

    res.json({
      success: true,
      analytics: {
        documentCount,
        whiteboardCount,
        collaboratorCount: collaboratorIds.size,
        recentActivityCount: recentActivity.length,
        recentActivity: recentActivity.slice(0, 10),
        activityByType
      }
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   GET /api/analytics/activity
// @desc    Get activity feed
// @access  Private
router.get('/activity', protect, async (req, res) => {
  try {
    const { limit = 50, skip = 0 } = req.query;
    const userId = req.user._id;

    const activities = await Activity.find({
      $or: [
        { user: userId },
        { roomId: { $in: await getUserRoomIds(userId) } }
      ]
    })
    .sort({ timestamp: -1 })
    .skip(parseInt(skip))
    .limit(parseInt(limit))
    .populate('user', 'username avatar');

    const total = await Activity.countDocuments({
      $or: [
        { user: userId },
        { roomId: { $in: await getUserRoomIds(userId) } }
      ]
    });

    res.json({
      success: true,
      activities,
      total,
      hasMore: total > parseInt(skip) + parseInt(limit)
    });
  } catch (error) {
    console.error('Activity feed error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Helper function to get all room IDs user has access to
async function getUserRoomIds(userId) {
  const docs = await Document.find({
    $or: [
      { owner: userId },
      { 'collaborators.user': userId }
    ]
  }).select('roomId');

  const boards = await Whiteboard.find({
    $or: [
      { owner: userId },
      { 'collaborators.user': userId }
    ]
  }).select('roomId');

  return [...docs.map(d => d.roomId), ...boards.map(b => b.roomId)];
}

module.exports = router;
