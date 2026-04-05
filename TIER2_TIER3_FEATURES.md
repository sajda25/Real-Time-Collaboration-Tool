# 🎉 Tier 2 & 3 Features Documentation

## Overview
This document describes all the advanced features implemented in Tier 2 and Tier 3 of the Real-Time Collaboration Tool.

---

## 🔐 Tier 2: Authentication & Database

### MongoDB Integration
- **Database**: `collaboration_tool`
- **Collections**: users, documents, whiteboards, activities
- **Connection**: Mongoose ODM with connection pooling
- **Status**: Persistent storage for all collaboration data

### User Authentication
- **Technology**: JWT (JSON Web Tokens)
- **Token Expiry**: 7 days (configurable via .env)
- **Password Security**: bcryptjs hashing with salt rounds
- **Endpoints**:
  - `POST /api/auth/register` - Create new user
  - `POST /api/auth/login` - Login and receive JWT
  - `GET /api/auth/me` - Get current user profile
  - `POST /api/auth/logout` - Logout (clear cookie)

### User Model Features
- **Fields**: username, email, password(hashed), avatar(color), role, preferences
- **Roles**: 'user' (default), 'admin'
- **Methods**:
  - `comparePassword()` - Verify password against hash
  - `getPublicProfile()` - Return sanitized user data
- **Indexes**: email (unique), username (unique)

### Document Model Features
- **Fields**: title, content, roomId, owner, collaborators[], versions[], wordCount, characterCount
- **Versioning**: Keeps last 50 versions with timestamp and author
- **Permissions**: admin, editor, viewer roles
- **Methods**:
  - `hasPermission(userId, role)` - Check user access level
  - `saveVersion(content, userId)` - Create new version snapshot
- **Auto-tracking**: lastModified, lastModifiedBy

### Whiteboard Model Features
- **Fields**: title, roomId, owner, collaborators[], drawingData[], thumbnail
- **Drawing Data**: Array of stroke objects with coordinates, color, size
- **Permissions**: Same role system as documents
- **Auto-tracking**: lastModified, lastModifiedBy

### Activity Model Features
- **Action Types**: document_created, document_edited, whiteboard_created, whiteboard_cleared, user_joined, chat_message, version_saved, version_restored
- **Fields**: user, action, target, targetId, roomId, details, timestamp
- **Auto-Expiry**: TTL index removes activities after 90 days
- **Purpose**: Analytics and audit trail

---

## 🚀 Tier 3: Advanced Features

### API Endpoints

#### Documents API
- `GET /api/documents` - List all user's documents
- `GET /api/documents/:roomId` - Get specific document
- `POST /api/documents` - Create new document
- `PUT /api/documents/:roomId` - Update document
- `DELETE /api/documents/:roomId` - Delete document (owner only)
- `POST /api/documents/:roomId/versions` - Save version
- `GET /api/documents/:roomId/versions` - Get version history
- `POST /api/documents/:roomId/versions/:versionNumber/restore` - Restore version

#### Whiteboards API
- `GET /api/whiteboards` - List all user's whiteboards
- `GET /api/whiteboards/:roomId` - Get specific whiteboard
- `POST /api/whiteboards` - Create new whiteboard
- `PUT /api/whiteboards/:roomId` - Update whiteboard
- `DELETE /api/whiteboards/:roomId` - Delete whiteboard (owner only)
- `POST /api/whiteboards/:roomId/drawing` - Add drawing data
- `POST /api/whiteboards/:roomId/clear` - Clear whiteboard

#### Analytics API
- `GET /api/analytics/overview` - Get user statistics
- `GET /api/analytics/activity` - Get activity feed

### Dashboard
**Route**: `/dashboard.html`

**Features**:
- View all documents and whiteboards
- Statistics: document count, whiteboard count, collaborator count
- Create new documents/whiteboards with one click
- Delete documents/whiteboards
- Quick access to recent items
- Last modified timestamps
- Document word/character counts
- Whiteboard drawing counts

**Access**: Requires authentication

### User Profile System
- **Avatar Generation**: Unique color for each user
- **Preferences**: theme (light/dark), notifications (enabled/disabled)
- **Last Login Tracking**: Automatic on each authentication
- **Public Profile**: Username and avatar displayed to collaborators

### Role-Based Access Control
**Hierarchy**: viewer < editor < admin

**Permissions**:
- **viewer**: Read-only access, can see content and chat
- **editor**: Can edit content, save versions, chat
- **admin**: Full access, can manage collaborators, delete content

**Owner**: Has all admin permissions plus ownership transfer

### Document Versioning
- **Automatic Saving**: Every major edit creates a version
- **Version Limit**: Last 50 versions kept (FIFO)
- **Version Data**:
  - Full document content
  - Version number (incremental)
  - Timestamp
  - Author (savedBy user reference)
- **Restore**: One-click restore to any version
- **View History**: See all versions with metadata

### Real-Time Database Integration
**Document Editor**:
- Load from MongoDB on join
- Auto-save to MongoDB on edit (debounced every 1-2 seconds)
- Activity logging for edits (throttled to 1 per minute per user)

**Whiteboard**:
- Load drawings from MongoDB on join
- Save each stroke to MongoDB
- Activity logging for clears

**Chat**:
- All messages logged to Activity collection
- Accessible in analytics

### Security Features
- **Helmet.js**: Security headers (XSS, HSTS, frameguard, etc.)
- **CORS**: Cross-origin request protection
- **Rate Limiting**: 100 requests per 15 minutes per IP
- **Compression**: Gzip response compression for performance
- **JWT Cookie**: HttpOnly cookies for token storage
- **HTTPS Ready**: Secure cookie flag for production

### Analytics System
**Overview Dashboard**:
- Total documents created/owned
- Total whiteboards created/owned
- Active collaborator count
- Recent activity count (last 30 days)
- Activity breakdown by type

**Activity Feed**:
- Paginated activity list (50 per page)
- Filters: user actions, room events
- Real-time updates
- User avatars and names

---

## 🗄️ Database Schema

### Users Collection
```javascript
{
  _id: ObjectId,
  username: String (unique),
  email: String (unique),
  password: String (hashed),
  avatar: String (color code),
  role: String (enum: user, admin),
  preferences: {
    theme: String (light/dark),
    notifications: Boolean
  },
  lastLogin: Date,
  createdAt: Date,
  updatedAt: Date
}
```

### Documents Collection
```javascript
{
  _id: ObjectId,
  title: String,
  content: String,
  roomId: String (unique),
  owner: ObjectId (ref: User),
  collaborators: [{
    user: ObjectId (ref: User),
    role: String (viewer/editor/admin),
    addedAt: Date
  }],
  versions: [{
    versionNumber: Number,
    content: String,
    savedAt: Date,
    savedBy: ObjectId (ref: User)
  }],
  currentVersion: Number,
  wordCount: Number,
  characterCount: Number,
  isPublic: Boolean,
  lastModified: Date,
  lastModifiedBy: ObjectId (ref: User),
  createdAt: Date,
  updatedAt: Date
}
```

### Whiteboards Collection
```javascript
{
  _id: ObjectId,
  title: String,
  roomId: String (unique),
  owner: ObjectId (ref: User),
  collaborators: [{
    user: ObjectId (ref: User),
    role: String (viewer/editor/admin),
    addedAt: Date
  }],
  drawingData: [{
    x0: Number,
    y0: Number,
    x1: Number,
    y1: Number,
    color: String,
    size: Number,
    timestamp: Date
  }],
  thumbnail: String (base64 or URL),
  isPublic: Boolean,
  lastModified: Date,
  lastModifiedBy: ObjectId (ref: User),
  createdAt: Date,
  updatedAt: Date
}
```

### Activities Collection
```javascript
{
  _id: ObjectId,
  user: ObjectId (ref: User),
  action: String (enum: document_created, document_edited, ...),
  target: String (document/whiteboard),
  targetId: ObjectId,
  roomId: String,
  details: Object (additional data),
  timestamp: Date,
  expiresAt: Date (90 days from creation)
}
```

---

## 🔧 Configuration

### Environment Variables (.env)
```env
MONGODB_URI=mongodb://localhost:27017/collaboration_tool
JWT_SECRET=your_super_secret_key_change_in_production
JWT_EXPIRE=7d
PORT=3000
NODE_ENV=development
```

### Production Checklist
- [ ] Change JWT_SECRET to strong random string
- [ ] Set NODE_ENV=production
- [ ] Use MongoDB Atlas or production MongoDB server
- [ ] Enable HTTPS
- [ ] Configure CORS for specific domains
- [ ] Set up logging and monitoring
- [ ] Configure backup strategy for MongoDB
- [ ] Set up environment-specific rate limits

---

## 📊 Performance Optimizations

### Database
- Indexes on frequently queried fields (email, username, roomId)
- Lean queries for list views (exclude large fields like versions, drawingData)
- Population only when necessary
- TTL index for automatic activity cleanup

### Real-Time
- In-memory caching for active rooms (Map data structures)
- Debounced database saves (avoid DB write on every keystroke)
- Throttled activity logging (max 1 log per minute per user)
- Batch drawing saves when possible

### Frontend
- LocalStorage for token and user data
- Efficient DOM updates
- Request batching
- Lazy loading of analytics data

---

## 🎯 Usage Guide

### For Users

#### Creating an Account
1. Navigate to `/register.html`
2. Enter username, email, and password
3. Auto-login after registration
4. Redirected to home page

#### Logging In
1. Navigate to `/login.html`
2. Enter email and password
3. Redirected to home page after successful login

#### Creating Documents
1. Login and go to Dashboard
2. Click "+ New Document"
3. Automatically creates and opens new document
4. Edit in real-time
5. Share room ID with collaborators

#### Managing Permissions
*Feature implemented at database level, UI coming in future update*

#### Viewing Analytics
1. Login and go to Dashboard
2. View document/whiteboard counts
3. See collaborator statistics
4. View recent activity feed

### For Developers

#### Adding New Activity Types
1. Update `Action` enum in `models/Activity.js`
2. Log activity where needed:
```javascript
await Activity.create({
  user: userId,
  action: 'new_action_type',
  target: 'document',
  targetId: docId,
  roomId: roomId
});
```

#### Extending User Roles
1. Update `Role` enum in `models/User.js`
2. Update permission logic in `hasPermission()` methods
3. Update middleware if needed

#### Adding New API Endpoints
1. Create route file in `routes/`
2. Add to `server.js`: `app.use('/api/path', require('./routes/file'));`
3. Use `protect` middleware for auth-required routes
4. Use `authorize()` for role-restricted routes

---

## 🐛 Troubleshooting

### MongoDB Connection Error
- Ensure MongoDB is running
- Check MONGODB_URI in .env
- Verify network/firewall settings

### JWT Token Issues
- Check JWT_SECRET is set
- Verify token is being sent in Authorization header
- Clear localStorage and re-login

### Socket Connection Failed
- Check server is running
- Verify port 3000 is not in use
- Check browser console for errors

### Permission Denied Errors
- Verify user is logged in
- Check user has required role
- Owner only can delete documents

---

## 📝 Future Enhancements

### Planned Features
- [ ] Collaborator management UI
- [ ] Email notifications
- [ ] Document templates
- [ ] Advanced search
- [ ] File attachments
- [ ] Video/audio chat
- [ ] Collaborative code editor
- [ ] Mobile apps
- [ ] API rate limiting per user
- [ ] Password reset functionality
- [ ] 2FA authentication
- [ ] Export to more formats (Markdown, HTML)

---

## 📄 License
MIT License - Feel free to use, modify, and distribute

## 🤝 Contributing
Contributions welcome! Fork the repo and submit a pull request.
