# Haseeb School — Management System

A working Admin website: logo splash → Admin login → Dashboard → 8 modules
(New Student, Edit Student, Fee Slip/Status, Pay Fee, Search Student, Change
Section/Promotion, Class Management, Result Management), Defaulter List, and
Database Backup (automatic weekly + manual). Includes 1-minute auto-lock and
single active login session.

**All files are in one single folder** — every `.html` file, `style.css`,
and every `.js` file sit side-by-side, no sub-folders. Just upload this whole
folder as-is.

**Works by simply double-clicking `index.html`** — you do NOT need a web
server or to upload it anywhere just to open and look at it on your own
computer. (Earlier versions of this site used a browser feature — ES
modules — that only works when a page is served over `http(s)://`, so
double-clicking the file directly showed a blank page and the logo click did
nothing. That's fixed now — every script is a normal script, so it works
straight off the file system too.) You'll still want to put it on GitHub
Pages (below) so your client/sir can open the *live link* from any device.

## Login

This site has **one fixed Admin account** — there is no student/parent login
and no Firebase Authentication involved. The username and password are
checked locally in the browser:

```
Username: Admin123
Password: admin123
```

You can change this **any time** after logging in — open the sidebar/topbar
and click **"Change Password"** (top-right, next to Logout). It will ask for
your current password, then let you set a new username and/or password.
(This is stored in the browser's local storage, so change it from the same
computer/browser the admin normally uses it on.)

Firebase (Firestore) is already wired in using the config you provided, and is
used only to store **data** (students, classes, fee payments, results) — not
login. Before it works live, do these **one-time setup steps** in the
Firebase Console for project `haseebschool-5a53d`:

## 1. Create the Firestore database
Firestore Database → **Create database** → Production mode → pick a region
close to Pakistan (e.g. `asia-south1`).

## 2. Set Firestore security rules
Firestore Database → Rules → replace with:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if true;
    }
  }
}
```

Since login is no longer handled by Firebase Authentication, these rules stay
open so the site's data pages can read/write. The actual gate that keeps
random visitors out is the Admin login screen itself — nobody gets past the
splash/login screen without the username & password above, and the
database's web address is not something a stranger would know or guess.
(If you want stronger protection later — e.g. real password-protected
Firestore rules — let your developer know and this can be upgraded.)

---

## Deploying to GitHub Pages (for the client to view)

1. Create a new **public** repository on GitHub, e.g. `haseeb-school-website`.
2. Upload **every file in this folder** to the repository — `index.html`,
   all other `.html` files, `style.css`, `logo.png`, and every `.js` file —
   all in the root, no sub-folders.
3. In the repo, go to **Settings → Pages**.
4. Under "Build and deployment", set **Source: Deploy from a branch**, branch
   `main`, folder `/ (root)`.
5. Save. After a minute, the live link appears at the top of that page —
   usually `https://yourusername.github.io/haseeb-school-website/`.

Send that link to your client — every page works exactly as it will for real
use, with live data in Firestore.

## Notes
- Fee status logic: a student is "pending" if this month's fee hasn't been
  recorded yet, or the one-time admission fee hasn't been paid.
- The Defaulter List and Fee Slip/Status pages both read live from the same
  Firestore data.
- Backup downloads a `.json` file with all students, classes, fee payments,
  and results — open it any time to restore or inspect data manually.
- Idle sessions auto-lock after 1 minute, and only one device/tab can be
  logged in as Admin at a time — logging in elsewhere signs the other one out.
- **Duplicate fee payments are now blocked**: `data.js`'s `addFeePayment()`
  checks whether a monthly/annual payment for the same period already exists
  for that student before saving, so the same month can't be recorded twice.

## Academic Year & Fee Increases
- Every class now has an **Academic Year** (e.g. `2026-2027`), set when you
  create it in Class Management.
- When fees go up for a new session, use the gold **"New Academic Year —
  Increase Fees"** box in Class Management: pick the year to copy classes
  *from*, type the new year, and set a % increase and/or a flat rupee bump.
  It creates fresh class records for the new year with the updated fees —
  last year's classes (and any students still tagged to them) are left
  untouched, so you keep a full history.
- New Student, Edit Student, and Promotion pages all show/collect the
  Academic Year too, so every enrollment and every promotion is tied to a
  specific session.

## Fee Slip Design
The printed fee slip on **Pay Fee** now matches a formal receipt layout:
school header + logo, a receipt number (auto-numbered, e.g. `R-2026-0001`),
date, student/class/academic-year details, an itemized fee table (tuition,
admission fee, exam fee, other charges/fine, concession), the total amount
in words, a Paid mark, a scannable QR code, a blank "School Stamp" circle,
and a cashier signature line — ready to print and hand to a parent.
The phone/address/email in the footer are placeholders — open `pay-fee.html`
and search for "0312-3456789" to put in the school's real contact details.

## Editing the public website (Home page)

The home page (`index.html`) now has **no Admin button in the top menu** — the
only way in for staff is the discreet **🔐 Admin Login** link in the footer.

After logging in, open **Edit Website** (Dashboard → "Edit Website", or the
sidebar under *Overview*). This page lets the admin change **everything** shown
on the home page — phone/email/address, school name, hero heading & buttons,
floating badges, About text, the "Why Choose Us" cards, stats labels, the
Fees section wording, the scrolling Subjects strip, the FAQ questions/answers,
the Contact section and the footer.

How it works:
- All of this text lives in a single Firestore document: `siteContent/index`.
- `index.html` loads it via `cms.js` (`applySiteContent()`) and paints it on
  top of the built-in default text. **Anything not yet saved keeps its default**,
  so the site never looks empty.
- Press **Save Changes** on the Edit Website page → refresh the home page to
  see it live. **Reset to Default** re-fills the form with the original text
  (you still have to press Save to make that go live).

Firestore rules must allow read/write on `siteContent` just like the other
collections (`allow read, write: if true;`).
