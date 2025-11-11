# ShareBill Backend API

A RESTful API backend for ShareBill - a collaborative expense sharing and bill management application built with Node.js, Express, and MongoDB.

## 📋 Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Technology Stack](#technology-stack)
- [Getting Started](#getting-started)
- [API Documentation](#api-documentation)
- [Database Schema](#database-schema)
- [Security](#security)
- [Known Issues](#known-issues)
- [Future Enhancements](#future-enhancements)

---

## 🎯 Overview

ShareBill Backend provides a robust API for managing shared expenses among groups of users. The application enables users to create events, add bills, split costs among participants, track payments, and settle debts efficiently.

### Key Capabilities

- **User Management**: Registration, authentication, profile management, and password recovery
- **Event Management**: Create and manage events for grouping related expenses
- **Bill Management**: Create, track, and settle shared expenses
- **Payment Tracking**: Monitor who owes what and who has paid
- **Real-time Calculations**: Automatic calculation of total amounts and split costs

---

## ✨ Features

### Authentication & Authorization
- ✅ User registration and login with JWT authentication
- ✅ Secure password hashing using bcryptjs
- ✅ Password reset functionality with token-based verification
- ✅ Protected routes with middleware authentication
- ✅ Role-based access control (Admin/Member)

### Event Management
- ✅ Create events to group related expenses
- ✅ Add/remove event members
- ✅ Admin-only event editing
- ✅ Creator-only event deletion
- ✅ Automatic total amount calculation from bills
- ✅ Member count tracking

### Bill Management
- ✅ Create bills with multiple participants
- ✅ Automatic cost splitting among participants
- ✅ Bill categories (food, transport, accommodation, etc.)
- ✅ Payment status tracking
- ✅ Bill editing (creator only)
- ✅ Bill deletion with payment validation
- ✅ Bill cancellation functionality
- ✅ Bill status management (active, settled, cancelled)

### Participant Management
- ✅ Track individual participant payments
- ✅ Automatic settlement detection
- ✅ Payment timestamp recording

---

## 🏗️ Architecture

### System Architecture

```
┌─────────────────┐
│  React Native   │
│   (Expo App)    │
│   Frontend      │
└────────┬────────┘
         │ HTTP/REST
         │
┌────────▼────────┐
│  Express.js     │
│   REST API      │
│   (Node.js)     │
└────────┬────────┘
         │ Mongoose ODM
         │
┌────────▼────────┐
│    MongoDB      │
│    Database     │
└─────────────────┘
```

### Project Structure

```
ShareBill_BE/
├── config/
│   └── database.js          # MongoDB connection configuration
├── middleware/
│   └── auth.js              # JWT authentication middleware
├── models/
│   ├── User.js              # User schema and methods
│   ├── Event.js             # Event schema
│   ├── EventMember.js       # Event membership schema
│   └── Bill.js              # Bill and participant schema
├── routes/
│   ├── auth.js              # Authentication endpoints
│   ├── users.js             # User management endpoints
│   ├── events.js            # Event management endpoints
│   └── bills.js             # Bill management endpoints
├── utils/
│   ├── constants.js         # Application constants
│   ├── validators.js        # Input validation functions
│   ├── responseFormatter.js # Response formatting utilities
│   └── errorHandler.js      # Error handling middleware
├── scripts/
│   ├── migrateBills.js      # Database migration scripts
│   └── cleanupOldBills.js   # Data cleanup utilities
├── .env                     # Environment variables
├── package.json             # Dependencies and scripts
└── server.js                # Application entry point
```

---

## 🛠️ Technology Stack

### Core Technologies
- **Runtime**: Node.js
- **Framework**: Express.js v4.18.2
- **Database**: MongoDB with Mongoose ODM v8.19.2
- **Authentication**: JWT (jsonwebtoken v9.0.2)
- **Password Hashing**: bcryptjs v3.0.3

### Middleware & Utilities
- **Security**: Helmet.js v7.0.0
- **CORS**: cors v2.8.5
- **Logging**: Morgan v1.10.0
- **Environment**: dotenv v16.0.0

### Development Tools
- **Process Manager**: Nodemon v3.1.10
- **Package Manager**: npm

---

## 🚀 Getting Started

### Prerequisites

- Node.js (v14 or higher)
- MongoDB (v4.4 or higher)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd ShareBill_BE
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   
   Create a `.env` file in the root directory:
   ```env
   # Server Configuration
   PORT=3000
   NODE_ENV=development

   # MongoDB Configuration
   MONGODB_URI=mongodb://127.0.0.1:27017/sharebill

   # JWT Configuration
   JWT_SECRET=your-super-secret-jwt-key-change-in-production
   JWT_EXPIRES_IN=7d
   ```

4. **Start MongoDB**
   ```bash
   # Using MongoDB service
   mongod

   # Or using MongoDB Compass/Atlas
   ```

5. **Run the application**

   **Development mode (with auto-restart):**
   ```bash
   npm run dev
   ```

   **Production mode:**
   ```bash
   npm start
   ```

6. **Verify installation**
   
   Open your browser or API client to:
   ```
   http://localhost:3000/health
   ```

   You should see:
   ```json
   {
     "success": true,
     "status": "OK",
     "message": "ShareBill API is running",
     "timestamp": "2025-11-04T...",
     "environment": "development"
   }
   ```

---

## 📡 API Documentation

### Base URL
```
http://localhost:3000/api
```

### Response Format

All API responses follow this structure:

**Success Response:**
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... }
}
```

**Error Response:**
```json
{
  "success": false,
  "error": "Error message",
  "details": "Additional error details"
}
```

---

### Authentication Endpoints

#### 1. Register User
```http
POST /api/auth/register
```

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securePassword123",
  "displayName": "John Doe",
  "phoneNumber": "+1234567890"
}
```

**Response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "token": "jwt_token_here",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "displayName": "John Doe",
    "phoneNumber": "+1234567890",
    "createdAt": "2025-11-04T..."
  }
}
```

#### 2. Login
```http
POST /api/auth/login
```

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securePassword123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "token": "jwt_token_here",
  "user": { ... }
}
```

#### 3. Get Profile
```http
GET /api/auth/profile
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "message": "Profile retrieved successfully",
  "user": { ... }
}
```

#### 4. Update Profile
```http
PUT /api/auth/profile
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "displayName": "Jane Doe",
  "phoneNumber": "+0987654321"
}
```

#### 5. Forgot Password
```http
POST /api/auth/forgot-password
```

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password reset token generated successfully",
  "resetToken": "reset_token_here",
  "expiresIn": "1 hour"
}
```

**Note:** In production, the reset token will be sent via email instead of returned in the response.

#### 6. Reset Password
```http
POST /api/auth/reset-password
```

**Request Body:**
```json
{
  "token": "reset_token_here",
  "newPassword": "newSecurePassword123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password has been reset successfully",
  "token": "new_jwt_token",
  "user": { ... }
}
```

---

### Event Endpoints

#### 1. Create Event
```http
POST /api/events
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "name": "Weekend Trip",
  "description": "Camping trip to the mountains",
  "date": "2025-12-01",
  "image": "https://example.com/image.jpg"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Event created successfully",
  "eventId": "event_id",
  "event": {
    "id": "event_id",
    "name": "Weekend Trip",
    "description": "Camping trip to the mountains",
    "date": "2025-12-01",
    "image": "https://example.com/image.jpg",
    "creatorId": "user_id",
    "totalAmount": 0,
    "memberCount": 1,
    "createdAt": "2025-11-04T...",
    "updatedAt": "2025-11-04T..."
  }
}
```

#### 2. Get All Events
```http
GET /api/events
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "events": [
    {
      "id": "event_id",
      "name": "Weekend Trip",
      "totalAmount": 1500000,
      ...
    }
  ],
  "count": 5
}
```

**Note:** `totalAmount` is dynamically calculated from all active and settled bills in the event.

#### 3. Get Event Details
```http
GET /api/events/:eventId
Authorization: Bearer <token>
```

#### 4. Update Event
```http
PUT /api/events/:eventId
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "name": "Updated Event Name",
  "description": "Updated description",
  "date": "2025-12-15",
  "image": "https://example.com/new-image.jpg"
}
```

**Authorization:** Only event admins can update events.

#### 5. Delete Event
```http
DELETE /api/events/:eventId
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "message": "Event deleted successfully",
  "eventId": "event_id"
}
```

**Authorization:** Only the event creator can delete events.
**Note:** This will also delete all associated bills and event memberships.

#### 6. Get Event Members
```http
GET /api/events/:eventId/members
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "members": [
    {
      "id": "member_id",
      "eventId": "event_id",
      "userId": "user_id",
      "role": "admin",
      "user": {
        "id": "user_id",
        "email": "user@example.com",
        "displayName": "John Doe"
      },
      "joinedAt": "2025-11-04T..."
    }
  ],
  "count": 3
}
```

#### 7. Add Event Member
```http
POST /api/events/:eventId/members
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "userId": "user_id_to_add",
  "role": "member"
}
```

**Authorization:** Only event admins can add members.

---

### Bill Endpoints

#### 1. Create Bill
```http
POST /api/bills
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "eventId": "event_id",
  "paidBy": "user_id",
  "title": "Dinner at Restaurant",
  "description": "Group dinner",
  "totalAmount": 500000,
  "category": "food",
  "participants": [
    {
      "userId": "user_id_1",
      "email": "user1@example.com",
      "displayName": "User One"
    },
    {
      "userId": "user_id_2",
      "email": "user2@example.com",
      "displayName": "User Two"
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Bill created successfully",
  "billId": "bill_id",
  "bill": {
    "id": "bill_id",
    "eventId": "event_id",
    "paidBy": "user_id",
    "title": "Dinner at Restaurant",
    "description": "Group dinner",
    "totalAmount": 500000,
    "splitAmount": 250000,
    "category": "food",
    "creatorId": "user_id",
    "participants": [
      {
        "userId": "user_id_1",
        "email": "user1@example.com",
        "displayName": "User One",
        "amount": 250000,
        "paid": false,
        "paidAt": null
      },
      {
        "userId": "user_id_2",
        "email": "user2@example.com",
        "displayName": "User Two",
        "amount": 250000,
        "paid": true,
        "paidAt": "2025-11-04T..."
      }
    ],
    "status": "active",
    "createdAt": "2025-11-04T...",
    "updatedAt": "2025-11-04T..."
  }
}
```

#### 2. Get All Bills
```http
GET /api/bills?status=active
Authorization: Bearer <token>
```

**Query Parameters:**
- `status` (optional): Filter by status (active, settled, cancelled)

**Response:**
```json
{
  "success": true,
  "bills": [ ... ],
  "count": 10
}
```

#### 3. Get Bill Details
```http
GET /api/bills/:billId
Authorization: Bearer <token>
```

#### 4. Update Bill
```http
PUT /api/bills/:billId
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "title": "Updated Bill Title",
  "description": "Updated description",
  "totalAmount": 600000,
  "category": "entertainment"
}
```

**Authorization:** Only the bill creator can update bills.
**Restrictions:** Cannot update settled bills.

#### 5. Delete Bill
```http
DELETE /api/bills/:billId
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "message": "Bill deleted successfully",
  "billId": "bill_id"
}
```

**Authorization:** Only the bill creator can delete bills.
**Restrictions:** Cannot delete bills with payments from other participants.

#### 6. Mark Bill as Paid
```http
POST /api/bills/:billId/pay
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "message": "Payment marked as completed",
  "bill": { ... }
}
```

**Note:** Automatically changes bill status to "settled" when all participants have paid.

#### 7. Cancel Bill
```http
PATCH /api/bills/:billId/cancel
Authorization: Bearer <token>
```

**Authorization:** Only the bill creator can cancel bills.
**Restrictions:** Cannot cancel settled bills.

---

### User Endpoints

#### 1. Search Users
```http
GET /api/users/search?email=user@example.com
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "displayName": "John Doe"
  }
}
```

---

## 🗄️ Database Schema

### User Collection
```javascript
{
  _id: ObjectId,
  email: String (unique, required),
  password: String (hashed, required),
  displayName: String,
  phoneNumber: String,
  resetPasswordToken: String,
  resetPasswordExpires: Date,
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:** `email`

### Event Collection
```javascript
{
  _id: ObjectId,
  name: String (required),
  description: String,
  date: String (required),
  image: String,
  creatorId: ObjectId (ref: User, required),
  totalAmount: Number (default: 0),
  memberCount: Number (default: 1),
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:** `creatorId`

### EventMember Collection
```javascript
{
  _id: ObjectId,
  eventId: ObjectId (ref: Event, required),
  userId: ObjectId (ref: User, required),
  role: String (enum: ['admin', 'member'], required),
  joinedAt: Date (default: now)
}
```

**Indexes:** `eventId`, `userId`, compound `(eventId, userId)`

### Bill Collection
```javascript
{
  _id: ObjectId,
  eventId: ObjectId (ref: Event, required),
  title: String (required),
  description: String,
  totalAmount: Number (required),
  splitAmount: Number (required),
  category: String (default: 'general'),
  creatorId: ObjectId (ref: User, required),
  paidBy: ObjectId (ref: User, required),
  participants: [{
    userId: ObjectId (ref: User, required),
    email: String (required),
    displayName: String,
    amount: Number (required),
    paid: Boolean (default: false),
    paidAt: Date
  }],
  status: String (enum: ['active', 'settled', 'cancelled']),
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes:** `eventId`, `creatorId`, `paidBy`, `participants.userId`, `status`

---

## 🔒 Security

### Implemented Security Measures

1. **Password Security**
   - Passwords hashed using bcryptjs with salt rounds
   - Minimum password length: 6 characters
   - Passwords never returned in API responses

2. **Authentication**
   - JWT-based authentication
   - Token expiration: 7 days (configurable)
   - Protected routes with authentication middleware

3. **Authorization**
   - Role-based access control (Admin/Member)
   - Resource ownership validation
   - Action-level permission checks

4. **Input Validation**
   - Email format validation
   - ObjectId validation
   - Required field validation
   - Input sanitization

5. **Security Headers**
   - Helmet.js for security headers
   - CORS configuration

6. **Password Reset**
   - Token-based reset with expiration (1 hour)
   - Secure token hashing with SHA-256
   - One-time use tokens

### Security Best Practices

- ✅ Environment variables for sensitive data
- ✅ MongoDB connection with authentication
- ✅ No sensitive data in logs
- ✅ Error messages don't expose system details
- ✅ Rate limiting recommended for production
- ⚠️ Email service should be configured for password reset

---

## ⚠️ Known Issues & Limitations

### Current Limitations

1. **Email Service**
   - Password reset tokens are returned in API response
   - No actual email sending configured
   - **Recommendation:** Integrate SendGrid, Nodemailer, or similar service

2. **Bill Splitting**
   - Only supports equal splitting among participants
   - No custom split amounts
   - **Future Enhancement:** Add percentage-based or custom amount splitting

3. **Currency**
   - No currency handling or conversion
   - Assumes single currency
   - **Future Enhancement:** Add multi-currency support

4. **File Uploads**
   - Event images stored as URLs only
   - No file upload handling
   - **Recommendation:** Integrate Cloudinary or AWS S3

5. **Real-time Updates**
   - No WebSocket implementation
   - Manual refresh required
   - **Future Enhancement:** Add Socket.io for real-time updates

6. **Pagination**
   - No pagination for list endpoints
   - May cause performance issues with large datasets
   - **Recommendation:** Implement pagination and filtering

### Database Considerations

- Old bills from before migration may have null `eventId` values
- Use `scripts/cleanupOldBills.js` to identify and clean orphaned data

---

## 🚀 Future Enhancements

### Planned Features

1. **Notifications**
   - Email notifications for new bills
   - Payment reminders
   - Event updates

2. **Advanced Bill Splitting**
   - Unequal splits
   - Percentage-based splitting
   - Item-wise splitting

3. **Payment Integration**
   - Integration with payment gateways
   - In-app payment processing
   - Payment history tracking

4. **Analytics & Reports**
   - Spending analytics
   - Category-wise breakdowns
   - Export reports (PDF, CSV)

5. **Multi-currency Support**
   - Currency conversion
   - Multiple currency display

6. **Social Features**
   - Friend connections
   - Activity feed
   - Comments on bills

7. **Mobile App Features**
   - Push notifications
   - Offline support
   - Receipt scanning (OCR)

---

## 🧪 Testing

### Manual Testing

Use the health check endpoint:
```bash
curl http://localhost:3000/health
```

### API Testing Tools

- **Postman**: Import API collection (to be provided)
- **Thunder Client**: VS Code extension
- **cURL**: Command-line testing

### Test Scripts

```bash
# Run cleanup script (check for orphaned bills)
node scripts/cleanupOldBills.js

# Run cleanup script (delete orphaned bills)
node scripts/cleanupOldBills.js --delete
```

---

## 📝 Scripts

### Available NPM Scripts

```bash
# Start server in production mode
npm start

# Start server in development mode (with auto-restart)
npm run dev

# Run tests (not implemented yet)
npm test
```

### Utility Scripts

```bash
# Migrate old bills
node scripts/migrateBills.js

# Clean orphaned bills
node scripts/cleanupOldBills.js --delete
```

---

## 🤝 Contributing

### Development Workflow

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

### Code Style

- Use ES6+ features
- Follow existing code structure
- Add comments for complex logic
- Use async/await for asynchronous operations

---

## 📄 License

ISC License

---

## 👥 Author

**LuongPM**

---

## 📞 Support

For issues, questions, or contributions, please contact the development team.

---

## 🔄 Version History

### v1.0.0 (2025-11-04)
- ✅ Initial release
- ✅ User authentication and authorization
- ✅ Event management
- ✅ Bill management with split calculations
- ✅ Payment tracking
- ✅ Password reset functionality
- ✅ Event deletion feature
- ✅ Dynamic totalAmount calculation

---

## 🎯 Quick Start Checklist

- [ ] Install Node.js and MongoDB
- [ ] Clone repository
- [ ] Run `npm install`
- [ ] Configure `.env` file
- [ ] Start MongoDB
- [ ] Run `npm run dev`
- [ ] Test health endpoint
- [ ] Create test user
- [ ] Create test event
- [ ] Create test bill
- [ ] Verify functionality

---

**Happy Coding! 🚀**
