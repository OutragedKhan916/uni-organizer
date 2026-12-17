# uni-organizer

A student dashboard for to-dos, homework, courses, grades and GPA, with Google Calendar support and account sync. It is a static React app that you can host free on GitHub Pages.

## Features

- To-dos and homework with due dates, course tags, search, filters and CSV export
- Courses with instructor, room, class times and notes
- Import a PDF or Word syllabus: it is read in your browser, and you check the details before saving
- Weighted grades per course with current, best-possible and worst-case results
- GPA page with semester and overall gauges, best and worst cases, and a grading scheme per course
- Week and month calendar showing task due dates and your Google Calendar events in their own colours
- Dated tasks, class times and office hours are kept on Google Calendar, with separate calendars for classes and office hours and a colour per subject: adding, editing and deleting in the app updates it
- Light and dark mode, usable on phones

## Your data

You must sign in to use uni-organizer. Your courses, grades, tasks and settings are saved **only in your account** (in Supabase), never on the device, so you can open them on any phone or computer. Each person's data is private to their own account. Use **Settings → Your data → Export backup** if you want your own file copy.

If an earlier version saved data in your browser, uni-organizer offers to import it into your account the first time you sign in.

## Run it locally

Needs Node.js 22 or newer, and the Supabase settings from "Accounts and cloud sync" below in a `.env` file (the app does not run without them).

```bash
npm install
npm run dev
```

Then open http://localhost:3000. `npm test` runs the tests, `npm run typecheck` checks types and `npm run build` creates the site in `dist/`.

## Publish on GitHub Pages

1. In the repository on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to the `main` branch. The included workflow tests, builds and deploys the site.
3. The site appears at `https://<your-username>.github.io/<repository-name>/`.

## Accounts and cloud sync (required)

uni-organizer stores everything in a free [Supabase](https://supabase.com) project and does not run without one.

1. Create a Supabase project.
2. Open **SQL Editor**, paste the contents of [supabase/schema.sql](supabase/schema.sql) and run it. This creates one private row per user, protected by row level security.
3. Open **Authentication → URL Configuration**. Set **Site URL** to your site (`https://<your-username>.github.io/<repository-name>/`) and add that address plus `http://localhost:3000/` under **Redirect URLs**.
4. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.
5. For local use, copy `.env.example` to `.env` and fill in `SUPABASE_URL` and `SUPABASE_ANON_KEY`, then restart `npm run dev`. For your published site, add both as repository variables under **Settings → Secrets and variables → Actions → Variables**.

The anon key is public by design; row level security keeps each person's data private. Never use the `service_role` key in this project.

People sign in with Google, with an email and password, or with an emailed sign-in link.

For Google sign-in, create an OAuth client ID of type **Web application** in Google Cloud Console, add the callback address shown in Supabase under **Authentication → Sign In / Providers → Google** to its **Authorized redirect URIs**, then turn that provider on and paste in the client ID and secret. The secret goes only in Supabase, never in this project.

 New accounts confirm their email first. Supabase's built-in email sender is limited to a few emails an hour, so set up your own SMTP under **Authentication → Emails** before sharing the site widely.

How saving works: changes save to your account a moment after you make them, and other devices pick them up when you return to the tab. Nothing is kept on the device, so if you go offline the app warns you that changes are not saved yet; keep the tab open until they save. If two devices edit at the same moment, the later one is refreshed with the saved copy.

## Connect Google Calendar (optional)

Without this, each saved task with a due date still has a link that opens a prefilled Google Calendar event.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project.
2. Enable the **Google Calendar API**.
3. Set up the OAuth consent screen and add your email as a test user.
4. Create an **OAuth client ID** of type **Web application**.
5. Under **Authorized JavaScript origins**, add `https://<your-username>.github.io` (and `http://localhost:3000` for local use).
6. Paste the client ID in the app under **Settings → Google Calendar**. To build it into your site instead, add a repository variable named `GOOGLE_CLIENT_ID` under **Settings → Secrets and variables → Actions**.

The client ID is public by design. Do not put a client secret anywhere in this project's files.

The app asks for permission to view and edit calendar events, and to list your calendars so it can show each in its colour. The connection survives reloads for about an hour, then Google asks for another click, unless you set up **Stay connected** below. Signing out removes it from the device. While connected, whatever you add, change or delete in the app is sent to your main calendar: dated tasks (with a reminder the day before) class times and office hours. Class times and office hours go on two calendars of their own, **Class schedule** and **Office hours**, so you can show or hide each, in a colour you pick per course. Classes repeat between the first and last day of classes, which you give when adding a semester or under **Settings → Semester dates**; office hours use those dates too, or run for 16 weeks without them. Changes made while disconnected wait until you connect again. Changes made in Google Calendar show after you press refresh; they do not change your tasks.

### Stay connected (optional)

A small Supabase function can keep the calendar connected, so you only connect once. It uses the same Supabase project and OAuth client.

1. In Google Cloud Console, open **Google Auth Platform → Audience** and click **Publish app**. In testing mode Google ends the connection every 7 days.
2. In Supabase, open **SQL Editor** and run [supabase/google-tokens.sql](supabase/google-tokens.sql).
3. Under **Edge Functions → Secrets**, add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The secret goes only here.
4. Under **Edge Functions → Deploy a new function → Via editor**, name it `google-token`, paste [supabase/functions/google-token/index.ts](supabase/functions/google-token/index.ts) and deploy. If calls are rejected with 401, turn off **Verify JWT** for it; the function checks the sign-in itself.
5. Reload the app. **Settings → Google Calendar** says "Connect once and it stays connected". Then connect.

## Tech stack

React, TypeScript, Node.js build scripts (with esbuild), React Router, Supabase (accounts and sync), Google Identity Services and the Google Calendar API. Design tokens and components are described in [DESIGN.md](DESIGN.md).
