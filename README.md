<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/cadence/logo-on-dark.svg">
    <img src="brand/cadence/logo-on-light.svg" alt="Cadence" width="260">
  </picture>
</p>

# Cadence — Life in sync.

Cadence is a life planner that keeps your calendar, goals, money, food, movement and reading in one place, so that something you do once counts everywhere it matters.

**[Open the live demo](https://cadence-life-demo.netlify.app)**. There is nothing to sign up for, and all the data is fictional.

[![The welcome screen of the Cadence demo, with its six areas](docs/screenshots/welcome.png)](https://cadence-life-demo.netlify.app)

## Overview

Most people plan their life in separate apps: a calendar for hours, a list for tasks, a spreadsheet for money, another app for workouts. None of them knows about the others. You go for a run, and then you tick it off in three places, or in none.

Cadence starts from the day. It shows what is planned, what is flexible and what only needs an answer, and it connects each of those to the goal, the budget or the plan behind it. When you finish a session, the calendar, the checklist and the goal it belongs to all change together.

This repository is the public demo. It is a complete, working application with invented data. You can change anything in it, and your changes stay in your own browser.

## Features

| Area | What you can do in the demo |
| --- | --- |
| **Calendar and scheduling** | Plan by day, week or month. Set up routines, move sessions by dragging them, and get suggested times that fit around work, classes and travel. |
| **Daily Checklist** | Confirm meals, payments, activities and spending from Home. Log water with one tap. Every answer can be undone. |
| **Annual Goals and milestones** | Keep the goals of the year on an illustrated board. Measure them by sessions, time or milestones, such as an amount saved, and link the routines that move them. |
| **Money and budgeting** | Record income and expenses, schedule payments, give each month a budget by category, and put savings aside. |
| **Food planning and tracking** | Plan a week of meals, turn it into one shopping list, follow a cooking plan, and record what you really ate. |
| **Movement and running** | Follow illustrated workouts and a run and walk plan that moves forward only after comfortable sessions. |
| **Reading** | Keep a shelf and a queue, log pages, and see when each book may end at your own pace. |

## Screenshots

These are taken from the [published demo](https://cadence-life-demo.netlify.app).

**Home.** The day at a glance, what is happening now, water and the checklist.

![Home on a computer: the progress of the day, the current activity and today's water](docs/screenshots/desktop-home.png)

**Calendar.** Dates, tasks of the week and scheduled hours are three different things, and each has its own place.

![The week in the calendar: a clash to decide, dates, tasks of the week and the hours of each day](docs/screenshots/desktop-calendar.png)

| Goals | Money |
| --- | --- |
| ![The board of annual goals, with illustrated tiles](docs/screenshots/desktop-goals.png) | ![A month of money, with spending by category and scheduled payments](docs/screenshots/desktop-money.png) |
| **Food** | **Movement** |
| ![A day of meals, planned and eaten](docs/screenshots/desktop-food.png) | ![A workout, the sessions of the week and the running plan](docs/screenshots/desktop-movement.png) |

| Home on a phone | Goals on a phone | Food on a phone |
| --- | --- | --- |
| ![Home on a phone](docs/screenshots/phone-home.png) | ![Goals on a phone](docs/screenshots/phone-goals.png) | ![Food on a phone](docs/screenshots/phone-food.png) |

## Product thinking

**Not everything is an appointment.** A class at 18:30, "visit a studio this week" and "the farmers market is on Saturday" ask for different things. Cadence keeps them apart: scheduled activities take hours, weekly tasks can be done on any day, and date-based reminders belong to a day without taking time from it. The calendar shows all three without filling up with false appointments.

**Goals are reached on ordinary days.** An annual goal is linked to the routines that move it. Progress comes from what you completed, not from a number you remember to update. When a goal cannot be measured, Cadence says so instead of inventing a percentage.

**Structure where it helps, room where it doesn't.** Routines can have a fixed time, a window or no time at all. Suggested times stay suggestions until you accept them. When two things clash, Cadence shows the clash and waits: it never moves, skips or deletes a plan by itself.

**One fact, recorded once.** Paying a bill from the checklist updates Money. Finishing a session on Home reaches its milestone in Goals. Undo takes it back everywhere.

**A planner should not become another job.** The checklist shows only what needs an answer today. What comes later waits, and what is done folds away. There are no streaks and no penalties: a missed session is not added to the next one, and rest days are not failures.

## Technical architecture

- **React 19** and **TypeScript** in strict mode, built with **Vite**. Styles are plain CSS with design tokens. There is no component library, state library or router.
- **Domain logic is separate from the interface.** `src/domain` holds plain functions for scheduling, budgets, goals, meals and reading forecasts.
- **Storage sits behind one interface**, `src/data/Repository.ts`. In this repository its only implementation is `localRepository.ts`, which writes to the visitor's `localStorage`.
- **Dates use the Temporal API** through `temporal-polyfill`. All planning happens in the Europe/Paris time zone.
- **Tests:** unit tests with **Vitest**, and end-to-end tests with **Playwright** at phone and computer sizes.
- **Hosting:** static files on Netlify.

```text
src/
  demo/      the welcome screen and the fictional data
  domain/    the rules of each area, without any interface
  data/      storage, and changes that touch several records
  ui/        screens, grouped by area
tests/
  unit/      the rules
  e2e/       the screens, on the finished build
```

**The demo is isolated.** It uses only synthetic data and visitor-local state. The example is created in the browser on the first visit, around that day's date. Each visitor has their own copy, nobody else can see it, and it starts again after seven days or when the visitor resets it.

## Privacy and security

I also use a private version of Cadence, with its own database and sign-in. The demo cannot reach it, for reasons that can be checked in this repository:

- **The code is not here.** This repository has no database client, no sign-in and no connection to external calendars. It has its own history, which never contained them.
- **There is nothing to configure.** The app needs no keys, tokens or environment variables, so there are none to leak.
- **The browser blocks connections.** The page is published with a Content Security Policy of `connect-src 'none'`. A script on the page that tried to call a server would be stopped.
- **The build checks itself.** `npm run build` fails if that policy is missing, or if the result contains a picture that is not one of the demo's own drawings.
- **The data was written for the demo.** The people, books, amounts and goals are invented. They are not anonymised copies of real records.

## AI-assisted development

I built Cadence with [Claude Code](https://claude.com/claude-code), and I want to be clear about who did what.

**My part** was the product: the problem to solve, the requirements of each area, the rules for how plans, goals and money should behave, the visual direction, and the decisions about what to leave out. I reviewed each version, used it, asked for changes and decided when it was ready.

**Claude Code's part** was most of the implementation: generating the code, debugging it, and writing and running the automated tests, following those requirements and corrections. I did not write every line by hand.

## Running locally

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/jannin-barrios/cadence-life-demo.git
cd cadence-life-demo
npm install
npm run dev
```

Vite prints the local address to open. No environment file is needed.

| Command | What it does |
| --- | --- |
| `npm run build` | Checks the types, builds the site into `dist` and runs the isolation check |
| `npm run preview` | Serves the finished build |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Builds the site and runs the end-to-end tests. It uses the Google Chrome installed on your computer |

## Roadmap

Planned, not built yet:

- Load each area only when it is opened, to make the first visit lighter.
- Review the whole demo with a screen reader and with larger text sizes.

## License

No license has been chosen for this code yet, so it is not open source at the moment. You are welcome to read it and to try the demo.
