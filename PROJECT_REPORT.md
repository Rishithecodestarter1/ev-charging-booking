# Project Report: EV Charging Slot Booking System

## 1. Introduction

The EV Charging Slot Booking System is a web application for electric vehicle owners and charging station administrators. The application solves a common EV charging problem: users often need to know where nearby charging bunks are located and whether a slot is available before they travel to the station.

The system provides two role-based modules:

- EV Admin: Manages charging bunk details, location data, bunk images, and recharge slots.
- User: Searches nearby bunks, views bunk details, books slots, and cancels eligible bookings.

## 2. Problem Statement

EV owners need a simple way to find nearby charging stations and reserve charging time. Charging station operators need a simple administrative interface to publish bunk details and manage available recharge capacity.

The project must support:

- Email/password authentication.
- Admin and user role separation.
- Firestore-backed data storage.
- Storage-backed bunk image upload.
- Google Maps-based location discovery.
- Booking and cancellation workflows.
- Action logging for traceability.

## 3. System Architecture

```mermaid
flowchart LR
  User["EV User Browser"] --> Auth["Firebase Authentication"]
  Admin["EV Admin Browser"] --> Auth
  User --> Frontend["HTML/CSS/JavaScript Modules"]
  Admin --> Frontend
  Frontend --> Firestore["Cloud Firestore"]
  Frontend --> Storage["Firebase Storage"]
  Frontend --> Maps["Google Maps JavaScript API"]
  Frontend --> Logs["Console + Firestore Logs"]
```

The application is a static frontend hosted through Firebase Hosting. Firebase handles authentication, database storage, and image storage. Google Maps handles map display, user location, and bunk markers.

## 4. Module Architecture

```mermaid
flowchart TD
  App["js/app.js"] --> Auth["js/auth.js"]
  App --> Admin["js/admin.js"]
  App --> User["js/user.js"]
  Admin --> Firebase["js/firebase-config.js"]
  User --> Firebase
  Auth --> Firebase
  Admin --> Logging["js/logging.js"]
  User --> Logging
  Auth --> Logging
  User --> Map["js/map.js"]
  Admin --> Utils["js/utils.js"]
  User --> Utils
  Auth --> Utils
```

### Module Descriptions

`js/firebase-config.js`

Initializes Firebase App, Authentication, Firestore, and Storage. It also exposes collection names and a helper to detect placeholder Firebase config.

`js/auth.js`

Implements:

- `register(email, password, name, role)`
- `login(email, password)`
- `logout()`
- `checkAuthState()`
- `getCurrentUser()`
- `getCurrentUserProfile()`
- `requireRole(role)`

It validates form input, writes user profiles to Firestore, and redirects users based on their role.

`js/admin.js`

Implements admin-only functionality:

- Dashboard welcome message.
- Bunk list table.
- Add/edit bunk form.
- Firebase Storage image upload.
- Soft delete for bunk records.
- Bunk dropdown for slot management.
- Slot add/edit/delete workflows.
- Admin-only access protection.

`js/user.js`

Implements user-only functionality:

- Bunk loading and search.
- Bunk detail rendering.
- Available slot display.
- Transactional slot booking.
- Booking history.
- Cancellation with one-hour rule.

`js/map.js`

Implements:

- `initMap()`
- `addBunkMarker(bunk)`
- `searchBunks(query)`
- `getUserLocation()`
- marker rendering and bunk focusing.

If the Google Maps key is not configured, it shows a clear fallback message instead of breaking the page.

`js/logging.js`

Implements a shared logging layer. Every major action logs to the console. If Firebase is configured and the user is signed in, logs are also written to the `logs` collection.

`js/utils.js`

Contains shared validation, formatting, DOM helpers, safe rendering, date/time helpers, Google Maps URL generation, and booking cancellation rules.

## 5. Firebase Data Models

### users

| Field | Type | Description |
| --- | --- | --- |
| uid | string | Firebase Auth user ID |
| email | string | User email |
| role | string | `admin` or `user` |
| name | string | Full name |
| createdAt | timestamp | Registration timestamp |

### bunks

| Field | Type | Description |
| --- | --- | --- |
| bunkId | auto ID | Firestore document ID |
| bunkName | string | Charging bunk name |
| address | string | Full address |
| mobile | string | Contact number |
| latitude | number | Map latitude |
| longitude | number | Map longitude |
| imageUrl | string | Firebase Storage image URL |
| createdBy | string | Admin UID |
| createdAt | timestamp | Created timestamp |
| deleted | boolean | Soft delete flag |

### slots

| Field | Type | Description |
| --- | --- | --- |
| slotId | auto ID | Firestore document ID |
| bunkId | reference | Reference to `bunks/{id}` |
| date | string | Slot date in `YYYY-MM-DD` format |
| startTime | string | Slot start time |
| endTime | string | Slot end time |
| capacity | number | Remaining available vacancy |
| bookedCount | number | Number of confirmed bookings |
| status | string | `available`, `full`, or `cancelled` |
| createdAt | timestamp | Created timestamp |

Vacancy display is calculated as:

```text
Available = capacity
Total = capacity + bookedCount
```

### bookings

| Field | Type | Description |
| --- | --- | --- |
| bookingId | auto ID | Firestore document ID |
| userId | reference | Reference to `users/{uid}` |
| slotId | reference | Reference to `slots/{id}` |
| bunkId | reference | Reference to `bunks/{id}` |
| bookingDate | timestamp | Booking timestamp |
| status | string | `confirmed` or `cancelled` |
| vehicleNumber | string | Optional vehicle number |

## 6. Authentication and Authorization

The system uses Firebase Authentication with email/password sign-in.

Registration flow:

1. Validate name, email, password, and role.
2. Create Firebase Auth user.
3. Save user profile to Firestore.
4. Redirect to `admin.html` or `user.html`.

Login flow:

1. Validate email and password.
2. Sign in through Firebase Auth.
3. Fetch role from Firestore.
4. Redirect based on role.

Role protection:

- `admin.html` requires role `admin`.
- `user.html` requires role `user`.
- Unauthorized users are redirected.
- Firestore rules restrict admin writes to bunk and slot management.

## 7. Booking Flow

```mermaid
sequenceDiagram
  participant U as User
  participant App as Web App
  participant DB as Firestore

  U->>App: Click Book Now
  App->>DB: Start transaction
  DB-->>App: Read latest slot
  App->>App: Check status and capacity
  App->>DB: Decrease capacity by 1
  App->>DB: Increase bookedCount by 1
  App->>DB: Create booking
  DB-->>App: Commit success
  App-->>U: Show confirmation
```

The booking operation uses a Firestore transaction so two users cannot overbook the same slot at the same time.

## 8. Cancellation Flow

```mermaid
sequenceDiagram
  participant U as User
  participant App as Web App
  participant DB as Firestore

  U->>App: Click Cancel
  App->>App: Check slot starts more than 1 hour later
  App->>DB: Start transaction
  DB-->>App: Read booking and slot
  App->>DB: Set booking status to cancelled
  App->>DB: Increase capacity by 1
  App->>DB: Decrease bookedCount by 1
  DB-->>App: Commit success
  App-->>U: Show cancellation success
```

## 9. Logging Strategy

The logging module records key events:

- App initialization.
- Registration attempts and success.
- Login attempts and success.
- Logout.
- Unauthorized access.
- Admin adds, edits, and deletes bunks.
- Admin adds, edits, and deletes slots.
- User searches bunks.
- User views bunk details.
- User books slots.
- User cancels bookings.
- Error cases.

Console logs use RGB styling:

```js
console.log(`%c[LOG] ${timestamp} - ${action}`, "color: rgb(0, 150, 255); font-weight: 700", details);
```

Optional Firestore audit logs are written to the `logs` collection when Firebase is configured and the user is authenticated.

## 10. Deployment Justification

Deployment platform: Firebase Hosting.

Firebase Hosting was selected because:

- The app already uses Firebase Authentication, Firestore, and Storage.
- Hosting is fast and secure.
- SSL is automatic.
- Static files are served efficiently.
- The deployment workflow is simple for students.
- Rules and hosting can be deployed from the same Firebase CLI.

Deployment command:

```bash
firebase deploy --only firestore:rules,storage,hosting
```

## 11. Optimization Techniques

Code-level:

- ES modules split responsibilities by feature.
- Shared utility functions reduce duplicate validation and formatting code.
- Firestore transactions prevent race conditions during booking and cancellation.
- Map code is loaded only on the user page.
- Google Maps fallback avoids runtime failure when the API key is missing.
- Safe HTML escaping reduces DOM injection risk.
- UI messages avoid blocking browser alerts for validation errors.

Architecture-level:

- Firebase Hosting removes custom server maintenance.
- Firestore document references connect bookings, slots, bunks, and users.
- Storage is scoped to admin bunk image paths.
- Soft delete keeps historical bunk references stable for old bookings.
- Role checks exist in both frontend code and Firebase rules.

## 12. Test Cases

### Authentication

| Test case | Steps | Expected result |
| --- | --- | --- |
| Register new admin | Fill name, email, password, select EV Admin, submit | User profile is created with role `admin` and redirects to `admin.html` |
| Register new user | Fill name, email, password, select User, submit | User profile is created with role `user` and redirects to `user.html` |
| Register with invalid email | Enter malformed email and submit | Error banner says to enter a valid email |
| Register with short password | Enter password shorter than 6 characters | Error banner says password must be at least 6 characters |
| Register without name | Leave name blank | Error banner says name is required |
| Login with invalid credentials | Enter wrong email or password | Error banner shows invalid credential message |
| Login with valid admin credentials | Sign in as admin | Redirects to `admin.html` |
| Login with valid user credentials | Sign in as user | Redirects to `user.html` |
| Logout | Click Logout | Firebase signs out and redirects to `index.html` |

### Admin Module

| Test case | Steps | Expected result |
| --- | --- | --- |
| Add bunk with valid data | Fill all bunk fields and upload image | Image uploads to Storage and bunk is saved in Firestore |
| Add bunk with missing name | Submit empty bunk name | Error banner appears |
| Add bunk with invalid mobile | Enter invalid mobile text | Error banner appears |
| Add bunk with invalid latitude | Enter latitude outside -90 to 90 | Error banner appears |
| Add bunk with invalid longitude | Enter longitude outside -180 to 180 | Error banner appears |
| View bunks table | Open Manage Bunks | Active bunks appear in table format |
| Edit bunk details | Click Edit, change data, save | Firestore document updates and table refreshes |
| Delete bunk | Click Delete and confirm | Bunk is soft deleted and removed from active list |
| Cancel bunk delete | Click Delete and cancel confirmation | Bunk remains visible |
| Add slot to a bunk | Select bunk, enter date/time/capacity | Slot document is created |
| Add slot without bunk | Submit slot form without selecting bunk | Error banner appears |
| Add slot in past | Select past date | Error banner appears |
| Edit slot capacity | Click Edit, change capacity, save | Slot document updates |
| Delete slot | Click Delete and confirm | Slot document is removed |
| User opens admin page | Login as user and navigate to `admin.html` | Redirected away as unauthorized |

### User Module

| Test case | Steps | Expected result |
| --- | --- | --- |
| Load user dashboard | Login as user | Welcome message and bunk list appear |
| Search bunks by name | Type bunk name into search bar | Matching bunks remain visible |
| Search bunks by address | Type address text | Matching bunks remain visible |
| View bunk details | Click a bunk list item or marker | Bunk image, address, mobile, map link, and slots appear |
| Book available slot | Click Book Now on an available slot | Booking is created and capacity decreases by 1 |
| Book full slot | Try to book a slot with capacity 0 | Error banner says slot is full or unavailable |
| View my bookings | Open My Bookings | User bookings appear in table |
| Cancel booking before limit | Cancel a booking more than 1 hour away | Booking status becomes cancelled and capacity is restored |
| Cancel booking within 1 hour | Try to cancel late | Error banner blocks cancellation |
| Refresh bookings | Click Refresh | Booking table reloads |

### Google Maps

| Test case | Steps | Expected result |
| --- | --- | --- |
| Map loads with API key | Configure key and open user page | Map initializes |
| Location permission allowed | Allow browser location | Map centers on user location |
| Location permission denied | Deny location | Map centers on default Bengaluru location |
| Bunk markers render | Load bunk data | One marker appears per bunk |
| Marker click | Click a bunk marker | Info window opens and detail panel renders |
| Missing API key | Leave placeholder key | Fallback message appears without breaking search |

### Logging

| Test case | Steps | Expected result |
| --- | --- | --- |
| Registration log | Register account | Console shows `USER_REGISTER` |
| Login log | Login account | Console shows `USER_LOGIN` |
| Admin add bunk log | Add a bunk | Console shows `ADMIN_ADD_BUNK` |
| Admin add slot log | Add a slot | Console shows `ADMIN_ADD_SLOT` |
| User booking log | Book a slot | Console shows `USER_BOOK_SLOT` |
| User cancellation log | Cancel booking | Console shows `USER_CANCEL_BOOKING` |
| Firestore log save | Use configured Firebase and authenticated user | Log entry is added to `logs` collection |

## 13. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| Admin self-registration is insecure for production | Use Firebase custom claims or invite codes in production |
| Concurrent bookings could overbook slots | Firestore transactions are used |
| Google Maps API key could be abused | Restrict key by domain and enabled APIs |
| Image uploads could be too large | Storage rules restrict uploads to images under 5 MB |
| Deleted bunks could break old bookings | Bunks are soft deleted instead of hard deleted |

## 14. Future Scope

- Add payment integration.
- Add Google Sign-In.
- Add admin approval workflow.
- Add custom Firebase claims for stronger authorization.
- Add station ratings and reviews.
- Add real distance sorting using Google Distance Matrix API.
- Add push notifications for booking reminders.
- Add QR code check-in at charging stations.
- Add progressive web app support for offline dashboard access.

## 15. Conclusion

The EV Charging Slot Booking System provides a complete role-based platform for managing and booking EV recharge slots. It uses Firebase services for authentication, data, storage, security rules, and deployment. The modular frontend structure makes the application easy to maintain, extend, test, and deploy.
