const mongoose = require('mongoose');

const whiteboardSchema = new mongoose.Schema({
  title: {
    type: String,
    trim: true,
    default: 'Untitled Whiteboard'
  },
  roomId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  drawingData: [{
    roomId: String,
    x0: Number,
    y0: Number,
    x1: Number,
    y1: Number,
    color: String,
    size: Number,
    timestamp: {
      type: Date,
      default: Date.now
    }
  }],
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  collaborators: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    role: {
      type: String,
      enum: ['admin', 'editor', 'viewer'],
      default: 'editor'
    }
  }],
  isPublic: {
    type: Boolean,
    default: false
  },
  thumbnail: {
    type: String
  },
  lastModified: {
    type: Date,
    default: Date.now
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

whiteboardSchema.index({ owner: 1, createdAt: -1 });
whiteboardSchema.index({ roomId: 1 });

module.exports = mongoose.model('Whiteboard', whiteboardSchema);
