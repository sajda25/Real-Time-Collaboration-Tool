const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    default: 'Untitled Document'
  },
  roomId: {
    type: String,
    required: true,
    index: true
  },
  content: {
    type: String,
    default: ''
  },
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
    },
    addedAt: {
      type: Date,
      default: Date.now
    }
  }],
  isPublic: {
    type: Boolean,
    default: false
  },
  password: {
    type: String,
    select: false
  },
  versions: [{
    content: String,
    savedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    savedAt: {
      type: Date,
      default: Date.now
    },
    versionNumber: Number
  }],
  currentVersion: {
    type: Number,
    default: 1
  },
  wordCount: {
    type: Number,
    default: 0
  },
  characterCount: {
    type: Number,
    default: 0
  },
  lastModified: {
    type: Date,
    default: Date.now
  },
  lastModifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for faster queries
documentSchema.index({ owner: 1, createdAt: -1 });
documentSchema.index({ roomId: 1 });
documentSchema.index({ 'collaborators.user': 1 });

// Method to save new version
documentSchema.methods.saveVersion = function(content, userId) {
  this.versions.push({
    content: content,
    savedBy: userId,
    versionNumber: this.currentVersion
  });
  this.currentVersion += 1;
  this.content = content;
  this.lastModified = Date.now();
  this.lastModifiedBy = userId;
  
  // Keep only last 50 versions
  if (this.versions.length > 50) {
    this.versions = this.versions.slice(-50);
  }
};

// Method to check user permission
documentSchema.methods.hasPermission = function(userId, requiredRole = 'viewer') {
  const userIdStr = userId.toString();
  
  // Owner has all permissions
  if (this.owner.toString() === userIdStr) {
    return true;
  }
  
  // Check collaborators
  const collaborator = this.collaborators.find(c => c.user.toString() === userIdStr);
  if (!collaborator) {
    return this.isPublic; // If public, anyone can view
  }
  
  const roleHierarchy = { viewer: 1, editor: 2, admin: 3 };
  return roleHierarchy[collaborator.role] >= roleHierarchy[requiredRole];
};

module.exports = mongoose.model('Document', documentSchema);
