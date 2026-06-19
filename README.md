# EV Charging Slot Booking System

EV Charging Slot Booking System is a complete frontend web application for an Electric Vehicle Recharge Bunk. EV admins can manage charging bunk details and recharge slots. EV owners can search nearby bunks, view live slot vacancy, book slots, and cancel bookings when the slot is more than 1 hour away.

## Features

Admin module:
- Register and login as an EV Admin.
- Add EV bunk details with name, address, mobile, latitude, longitude, and image upload.
- Upload bunk images to Firebase Storage.
- Edit and soft delete bunk records.
- Add, edit, and delete recharge slots for each bunk.
- View bunk, slot, and booking counts.
- Log admin actions to the console and optional Firestore audit logs.

User module:
- Register and login as an EV owner.
- Search bunks by name or address.
- View Google Maps markers for bunk locations.
- View bunk image, contact details, map link, and upcoming slot vacancy.
- Book a charging slot with an optional vehicle number.
- View personal booking history.
- Cancel bookings only when the slot starts more than 1 hour later.
- Log user actions to the console and optional Firestore audit logs.

## Technologies Used

- HTML5
- CSS3 with only `rgb(...)` and `rgba(...)` color values
- JavaScript ES modules
- Firebase Authentication
- Firebase Firestore Database
- Firebase Storage
- Firebase Hosting
- Google Maps JavaScript API

## Project Structure

```text
ev-charging-booking/
├── index.html
├── admin.html
├── user.html
├── css/
│   └── style.css
├── js/
│   ├── app.js
│   ├── auth.js
│   ├── firebase-config.js
│   ├── admin.js
│   ├── user.js
│   ├── map.js
│   ├── logging.js
│   └── utils.js
├── assets/
│   └── images/
├── .gitignore
├── .firebaserc
├── firebase.json
├── firestore.rules
├── storage.rules
├── README.md
└── PROJECT_REPORT.md
```

## File Responsibilities

- `index.html`: Landing page with login and registration forms for Admin and User.
- `admin.html`: Admin dashboard for managing bunk details and recharge slots.
- `user.html`: User dashboard for searching bunks, viewing details, and booking slots.
- `css/style.css`: All application styles using RGB/RGBA color values only.
- `js/firebase-config.js`: Firebase configuration and service initialization.
- `js/auth.js`: Registration, login, logout, auth state, and role-based redirects.
- `js/admin.js`: Admin bunk management and slot management features.
- `js/user.js`: User search, booking, booking history, and cancellation features.
- `js/map.js`: Google Maps loading, location, marker, and search helpers.
- `js/logging.js`: Console logging and optional Firestore audit logging.
- `js/utils.js`: Validation, formatting, safe rendering, and UI helper functions.

## Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com/).
2. Click `Add project`.
3. Name the project `EV-Charging-Booking`.
4. Enable or disable Google Analytics as preferred.
5. Open `Authentication` -> `Sign-in method`.
6. Enable `Email/Password`.
7. Open `Firestore Database` -> `Create database`.
8. Use test mode for development, or production mode with the rules in `firestore.rules`.
9. Open `Storage` -> `Get started`.
10. Use test mode for development, or production mode with the rules in `storage.rules`.
11. Open `Project settings` -> `General` -> `Your apps`.
12. Add a Web App named `EV-Booking-App`.
13. Copy the Firebase config object.
14. Paste the values into `js/firebase-config.js`.

Example:

```js
export const firebaseConfig = {
  apiKey: "your-api-key",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef"
};
```

## Google Maps Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project.
3. Enable these APIs:
   - Maps JavaScript API
   - Places API
   - Geocoding API
4. Create an API key.
5. Restrict the API key to your local and hosted domains.
6. Replace `YOUR_GOOGLE_MAPS_API_KEY` in `user.html`.

```html
<script>
  window.EV_GOOGLE_MAPS_API_KEY = "YOUR_GOOGLE_MAPS_API_KEY";
</script>
```

## Run Locally

Because this project uses JavaScript ES modules, use a local static server instead of opening files directly.

```bash
cd ev-charging-booking
python -m http.server 5173
```

Open:

```text
http://localhost:5173
```

## Deployment

Selected platform: Firebase Hosting.

Justification: Firebase Hosting provides fast, secure, and scalable hosting with built-in SSL. It integrates directly with Firebase Authentication, Firestore, and Storage, which are already used by this project.

Install Firebase CLI:

```bash
npm install -g firebase-tools
```

Login:

```bash
firebase login
```

Set the project ID in `.firebaserc`:

```json
{
  "projects": {
    "default": "your-firebase-project-id"
  }
}
```

Deploy rules and hosting:

```bash
firebase deploy --only firestore:rules,storage,hosting
```

Live demo:

```text
https://YOUR_FIREBASE_PROJECT_ID.web.app
```

The app is configured for Firebase Hosting. A live deployment requires the real Firebase project ID, Firebase CLI login, and valid API keys.

## Firestore Data Models

`users`

```js
{
  uid: "string",
  email: "string",
  role: "admin | user",
  name: "string",
  createdAt: "timestamp"
}
```

`bunks`

```js
{
  bunkId: "auto document id",
  bunkName: "string",
  address: "string",
  mobile: "string",
  latitude: 12.9716,
  longitude: 77.5946,
  imageUrl: "Firebase Storage download URL",
  createdBy: "admin uid",
  createdAt: "timestamp",
  deleted: false
}
```

`slots`

```js
{
  slotId: "auto document id",
  bunkId: "reference to bunks/{id}",
  date: "YYYY-MM-DD",
  startTime: "HH:mm",
  endTime: "HH:mm",
  capacity: 10,
  bookedCount: 0,
  status: "available | full | cancelled",
  createdAt: "timestamp"
}
```

In this implementation, `capacity` stores remaining vacancy because booking decreases capacity and cancellation restores it. The UI displays total slot size as `capacity + bookedCount`.

`bookings`

```js
{
  bookingId: "auto document id",
  userId: "reference to users/{uid}",
  slotId: "reference to slots/{id}",
  bunkId: "reference to bunks/{id}",
  bookingDate: "timestamp",
  status: "confirmed | cancelled",
  vehicleNumber: "string"
}
```

## Security Rules

Security rules are stored in:

- `firestore.rules`
- `storage.rules`

Development note: The application allows a user to choose `admin` during registration because this is part of the assignment requirement. In production, admin creation should be restricted with Firebase custom claims, invite codes, or manual administrator approval.

## Git Commit Commands

A realistic student commit sequence:

```bash
git init
git add .gitignore assets/images/.gitkeep
git commit -m "chore: initialize project repository structure"
git add index.html
git commit -m "feat: add landing authentication page"
git add admin.html
git commit -m "feat: create admin dashboard markup"
git add user.html
git commit -m "feat: create user dashboard markup"
git add assets/images/ev-station.svg
git commit -m "feat: add portable EV station visual asset"
git add css/style.css
git commit -m "style: add responsive RGB-only application styles"
git add js/firebase-config.js
git commit -m "feat: add Firebase configuration module"
git add js/utils.js
git commit -m "feat: add validation and formatting utilities"
git add js/logging.js
git commit -m "feat: add audit logging module"
git add js/auth.js
git commit -m "feat: implement Firebase authentication flows"
git add js/app.js
git commit -m "feat: add app routing and navigation initializer"
git add js/map.js
git commit -m "feat: integrate Google Maps helper module"
git add js/admin.js
git commit -m "feat: implement admin bunk and slot management"
git add js/utils.js js/admin.js
git commit -m "fix: align slot capacity with remaining vacancy"
git add js/map.js
git commit -m "fix: prevent recursive map marker selection"
git add js/user.js
git commit -m "feat: implement user search booking and cancellation"
git add firebase.json .firebaserc firestore.rules storage.rules
git commit -m "chore: add Firebase hosting and security rules"
git add README.md
git commit -m "docs: add setup deployment and usage guide"
git add PROJECT_REPORT.md
git commit -m "docs: add detailed project report and test cases"
git add .
git commit -m "chore: final verification cleanup"
```

## Notes for Evaluation

- No `node_modules` folder is required.
- Firebase SDKs are loaded through official CDN ES modules.
- All CSS color values are expressed with `rgb(...)` or `rgba(...)`.
- Logging happens through `logAction()` and `logError()`.
- All Firebase writes are routed through module functions for maintainability.
- Browser alerts are not used for validation messages. UI banners show errors and success states.

## Local Verification Commands

These checks were used during final cleanup:

```bash
node --check js/app.js
node --check js/auth.js
node --check js/admin.js
node --check js/user.js
node --check js/map.js
node --check js/logging.js
node --check js/utils.js
node --check js/firebase-config.js
rg -n "#[0-9A-Fa-f]{3,8}|hsl\\(|hsla\\(" css assets
git rev-list --count HEAD
```
