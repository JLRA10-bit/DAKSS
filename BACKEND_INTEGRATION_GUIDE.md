
# DAKSS Backend Integration Guide

## 1. Project Information

- Project: DAKSS Management System
- Backend: Firebase
- Database: Firebase Realtime Database
- Authentication: Firebase Authentication (Email/Password)
- Firebase Project: dakss-dev-member2
- Backend Developer: Member 2

## 2. Important Project Structure

```text
DAKSS_MEMBER2_DEVELOPMENT/
├── login.html
├── DATABASE_SCHEMA.md
├── BACKEND_INTEGRATION_GUIDE.md
├── js/
│   └── firebase/
│       └── firebase-config.js
├── modules/
│   ├── auth/
│   │   ├── auth-service.js
│   │   ├── auth-guard.js
│   │   └── login.js
│   └── database/
│       └── database-service.js
└── dashboards/
    ├── admin/
    │   └── dashboard.html
    ├── operator/
    │   └── dashboard.html
    └── driver/
        └── dashboard.html
```

## 3. Authentication

The system uses Firebase Authentication with Email/Password.

Available functions from `modules/auth/auth-service.js`:

| Function | Purpose |
|---|---|
| `loginUser(email, password)` | Authenticates a user and checks their staff record, role, and status |
| `logoutUser()` | Signs out the current user |
| `monitorAuthState(callback)` | Monitors authentication changes |
| `getCurrentUser()` | Gets the currently authenticated user |
| `getStaffProfile(uid)` | Retrieves a staff profile |
| `hasRole(userRole, requiredRole)` | Checks whether a user has the required role |
| `getDashboardPath(role)` | Returns the dashboard path for a role |

### Supported Roles

- Admin
- Operator
- Driver

Staff records are stored under:

`staff/{authUID}`

Each staff record should contain:

- uid
- fullName
- email
- role
- status
- createdAt

The account status must be `active` for login and dashboard access.

## 4. Database Service

Use `modules/database/database-service.js` for database operations.

Available functions:

| Function | Purpose |
|---|---|
| `getData(path)` | Reads data from a database path |
| `addData(path, data)` | Adds a record with an automatically generated key |
| `setData(path, data)` | Creates or replaces data at a path |
| `updateData(path, data)` | Updates selected fields |
| `deleteData(path)` | Deletes data at a path |
| `listenToData(path, callback)` | Listens for realtime database changes |

### Example Usage

Import the database functions into your JavaScript module:

```javascript
import {
    getData,
    addData,
    updateData,
    deleteData,
    listenToData
} from "../database/database-service.js";
```

The relative import path may need adjustment depending on the location of the JavaScript file.

Example: Read data:

```javascript
const vehicles = await getData("vehicles");
console.log(vehicles);
```

Example: Add data:

```javascript
const newId = await addData("vehicles", {
    plateNumber: "ABC-1234",
    vehicleType: "Bus",
    status: "active"
});
```

Example: Listen for realtime changes:

```javascript
const unsubscribe = listenToData("vehicles", (data) => {
    console.log("Updated vehicles:", data);
});
```

Call `unsubscribe()` when the listener is no longer needed.

## 5. Proposed Database Structure

The current proposed database schema is documented in `DATABASE_SCHEMA.md`.

Main database nodes:

- `staff`
- `vehicles`
- `queue`
- `incoming`
- `logs`
- `announcements`
- `terminals`
- `settings`

Please coordinate with Member 2 before changing database structures or field names.

## 6. Important Security Notes

- Do not create a separate Firebase project for the shared application without team coordination.
- Do not replace or modify `firebase-config.js` without coordinating with Member 2.
- Do not store user passwords in Realtime Database.
- Use Firebase Authentication UIDs to identify staff accounts.
- Do not assume that a hidden button or a JavaScript role check provides database security.
- Database access must be controlled by Firebase Security Rules.

### Current Security Rules Status

The current rules protect the `staff` node.

- Admin can read and write staff records.
- A staff member can read their own staff record.
- Other database nodes do not yet have their final access rules.

**Important:** Frontend modules must not assume that `vehicles`, `queue`, `incoming`, `logs`, `announcements`, `terminals`, or `settings` are already accessible. Their permissions must be designed and tested before integration.

## 7. Integration Coordination

Before integrating a frontend module with Firebase, agree on:

1. The database node to be used.
2. The exact field names and data types.
3. Which user roles can read the data.
4. Which user roles can create, update, or delete records.
5. Whether realtime updates are required.
6. Whether the operation needs validation or duplicate-prevention logic.

Do not independently rename database nodes or fields.

## 8. Testing Status

Completed tests:

- Firebase connection test
- Email/Password authentication
- Admin, Operator, and Driver login
- Role-based dashboard access
- Unauthorized dashboard access checks
- Logout functionality
- Database read test using Admin authentication
- Database create, update, and delete tests
- Realtime listener test

Database CRUD and realtime tests used a temporary test node that has since been removed.

These tests do not mean that every production database node and permission has been implemented.

## 9. Contact and Coordination

Member 2 is responsible for coordinating backend and Firebase integration.

Please communicate any requested database changes, new fields, or permission requirements before implementing them.
