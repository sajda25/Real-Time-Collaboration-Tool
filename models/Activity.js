const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      'document_created',
      'document_edited',
      'document_deleted',
      'whiteboard_created',
      'whiteboard_edited',
      'whiteboard_deleted',
      'user_joined',
      'user_left',
      'version_saved',
      'version_restored',
      'collaborator_added',
      'collaborator_removed',
      'chat_message'
    ]
  },
  target: {
    type: String,
    enum: ['document', 'whiteboard', 'room'],
    required: true
  },
  targetId: {
    type: String,
    required: true
  },
  roomId: {
    type: String,
    index: true
  },
  details: {
    type: mongoose.Schema.Types.Mixed
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Index for analytics queries
activitySchema.index({ user: 1, timestamp: -1 });
activitySchema.index({ roomId: 1, timestamp: -1 });
activitySchema.index({ action: 1, timestamp: -1 });

// Auto-delete old activities after 90 days
activitySchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 });

module.exports = mongoose.model('Activity', activitySchema);
