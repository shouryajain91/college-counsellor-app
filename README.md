# College Counsellor (Android app, first version)

A student app for choosing colleges in India, with an admin screen. Built with React + TypeScript and wrapped for Android with Capacitor.

## What's in it
- **College finder:** search and filter 193 colleges, with Safe / Good / Reach chances from last year's closing ranks (premium after the trial).
- **Exams:** 49 exams with application, exam and result dates.
- **Scholarship finder:** 37 central, state and college schemes, checked against the student's marks, income, category and state (premium after the trial; browsing is free).
- **Alerts:** follow exams and colleges; the Android app sets phone reminders at 9 AM the day before and on the day. Admin announcements land in an inbox.
- **Counsellor chat:** type "JEE Main rank 25000, OBC, from Rajasthan, CSE under 15 lakh" and get reach, good and safe colleges. Works offline, no AI service needed.
- **Profile** used across every feature.
- **Freemium:** 7-day trial with everything; then 5 searches and 3 chats a day and 3 follows free. Premium ₹199/month or ₹999/year. All of these are editable in Admin.
- **Open to everyone for now (since 27 Dec 2026):** while `premium_open` in the database's `app_flags` table is true, every premium feature is open to every student and nothing is on sale (`src/lib/openAccess.ts`). Set it to false to bring the plan above back; phones follow the next time the app opens, with no new build.
- **Admin:** only in a staff copy of the app (`STAFF_BUILD=1 npm run build`). The app students download has no admin screen; staff use the CC Admin app.

## Not live yet (by design for this version)
- **Payments are test mode.** "Start Premium" turns premium on without charging. Real payments need Google Play Billing before launch.
- **Data is a bundled sample** pulled from the college-finder database on 2026-12-11 (`data/raw`, built into `src/data/dataset.json` by `npm run data`). Live data needs read access to the reference tables or a small API.
- **Announcements reach only the phone they are sent from.** Sending to every student needs a server with push notifications (Firebase Cloud Messaging).

## Run it
Needs Node 22+ for the web app and **Node 24+** for the Capacitor CLI.

```bash
npm install
npm run dev          # try it in a browser at http://localhost:5173
npm test             # 22 tests: predictor, scholarships, chat, freemium, every screen renders
npm run build        # builds dist/
```

## Build the Android app
Needs Android Studio (with the Android SDK) and Node 24+.

```bash
npm run android:sync # builds the web app and copies it into android/
npx cap open android # opens the project in Android Studio
```
Then press Run to install it on a phone or emulator, or use Build > Generate Signed App Bundle for the Play Store.

## Where things are
- `src/lib/predict.ts` chances from cutoffs. Ranks: Safe at or under 80% of the closing rank, Good up to 100%, Reach up to 115%. Percentile, mark and score routes use point margins.
- `src/lib/scholarships.ts` eligibility rules; a missing detail gives "Possibly", never a fail.
- `src/lib/chat.ts` the offline chat parser and replies.
- `src/lib/plan.ts` trial, free limits and premium.
- `src/lib/notify.ts` timelines and Android reminders.
- `src/screens/` one file per screen. `src/App.tsx` tabs, navigation and the Android back button.
