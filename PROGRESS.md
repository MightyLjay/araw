# Progress

The live site is what is on `main`.

## Doing

Everything connected, live since January 2, 2027:

- [x] A workout ticks off the to-do it was for, and a habit for it. The Gym page says when the next one is planned
- [x] A to-do and a habit of the same name are ticked together. An event made from a to-do can be marked as done
- [x] A to-do with a time has no made-up length, and its time opens the event
- [x] On your own day the sun goes back to the real time by itself, and looking at another hour never changes a plan
- [x] A to-do from another device shows its time at once
- [x] It also works on a slow connection, when the journal or the gym arrives late
- [x] Put it live, with “Play the day” only in the sample, and check it there

Less text, live since January 1, 2027:

- [x] Your own gym starts empty instead of with made-up workouts, and a number only shows once it is logged
- [x] Shorter words on every screen. What the server keeps is listed on the page about how Araw works
- [x] Put it live, and check it there

The Gym page, live since January 1, 2027:

- [x] Settle the plan: the React app moves in whole as a page of its own, `/gym`, and its built files are kept in the repository
- [x] The Gym page opens inside Araw, only when asked for, with Araw's fonts, colours and buttons
- [x] A made-up gym for the sample, with no sign-in
- [x] Workouts, weigh-ins, measurements, routines, own exercises and the profile are saved to the account, encrypted, and shared between devices
- [x] A line on the day page and one on Today. Look backs count workouts. Search and “Download everything” know the gym
- [x] It works without a connection, and the 3D files are only downloaded by people who open Gym
- [x] Every feature of the gym tried on desktop and phone size, from the list below
- [x] A code review of saving and syncing, and data from the live version opened in this one and back again
- [x] Put it live, with the `gym` table in the live database, and check it there

What the gym tracker could do, each one tried here: the 3D body, both bodies and three skins, turning, tapping a muscle, muscle colours, growth, logging sets, routines, own exercises, the rest timer, the numbers of last time, personal bests, editing and deleting past workouts, the check-in with weight, height, waist and body fat, BMI, trends, the weekly recap with “Start a workout with these”, and the backup file. Left out: the Phases tab, which was that project's own roadmap, and the widget.

The journal, live since December 31, 2026:

- [x] Make a GitHub key that can only read, and paste it in
- [x] Put it live and check it there with the real projects
- [x] Twelve rounds of improvements on the `improvements` branch: search, a tour, a focus timer, an evening look back and a new README. [ROADMAP.md](ROADMAP.md) has the scores
- [x] Safe saving: say so when a save fails and keep what was typed, and move to the browser's bigger storage with nothing lost
- [x] Remember every day: one record per day of what was done, planned, on the calendar, and the weather
- [x] Encrypt the journal on the server before any of it is saved
- [x] Day pages: tap any date for its sky, its weather, what was done as stars, and a box to write in
- [x] Download everything as one readable file, and restore from it
- [x] Search every day, and "On this day"
- [x] Mood, and up to five small daily habits
- [x] Look back at a week and a month
- [x] One photo a day, made smaller before it is saved
- [x] An optional lock with a passphrase only you know
- [x] A made-up journal in the sample, README and guide, every test, a full code review, and old data opened in the new version
- [x] Put the improvements and the journal live, with the two new tables in the live database, and check it there signed in and signed out

## Done

- [x] Small phones, tablets and the jump while the page loads
- [x] Typed to-dos: "Gym 6am" at night, short day names, noon, "in 2 days", "by 5pm", ranges, years
- [x] Weather for where the visitor is, not always Manila
- [x] Edit a to-do, and examples when the list is empty
- [x] Install it on a phone, open it offline, a preview card when the link is shared, a page for wrong addresses
- [x] What a full code review found in the browser: 20 bugs, such as Google events leaving the month on screen, and events over 24 hours cut short when moved
- [x] What a full code review found in the server: 13 bugs, such as a second device deleting a task the next morning, and a sign-out that could clear the only copy of a day
- [x] Every test again: 72 automatic tests, two devices on Cloudflare's local engine, six screen sizes, accessibility by day and night
- [x] The real Google account on the laptop, on the live site: sign-in, calendar, all five inbox tabs, saving online, and still signed in after a reload
- [x] Two signed-in browsers with the real account, on the live site: a to-do added in one showed up in the other, and its tick came back without a reload
- [x] Put live on 30 December 2026 and checked there: every file, the new features, opening offline, and the real account
- [x] An event added in Araw was saved in the real Google Calendar, came back after a reload, and was deleted again
- [x] Read projects, steps, open questions and the latest change from GitHub
- [x] A tracker for each project: progress bar, next steps, your own steps, and a time on the calendar for any of them
- [x] Sails that go up as steps get done
- [x] Projects on this computer and on GitHub join into one boat
- [x] Tested with a pretend GitHub on Cloudflare's local engine: two devices, signing out, no key, an old key, GitHub down, and no connection
- [x] What a code review found in the journal's pages: 14 bugs, in changing photos, in Undo and in restoring while you type
- [x] What a code review found in saving and the lock: 13 bugs. Five could lose words or photos when two devices wrote at once or the lock changed
- [x] Thousands of made-up orders in which two or three devices write, lock, open, go offline and save. They found more bugs that no review had, such as two devices correcting the same page forever, all fixed. 20 of those orders are now part of the tests
- [x] The journal opens without a connection after one visit, also if you never opened it before. Found while checking the live site
- [x] The city for the weather is saved with your account, so you pick it once for every device
- [x] Every test again for the journal: 278 automatic tests, two devices on Cloudflare's local engine, desktop and phone size, accessibility, ten years of locked pages, and data from the live version opened in this one

## To improve

- [ ] A habit that a workout ticked, and that you untick on one device, is ticked again when you open Araw on another one that day
- With two Araw tabs side by side, a change made in the same few milliseconds as the other tab's sync could be lost. It never happened in the tests.
- Two sets with the same weight and reps look the same to Araw. If one phone changes such a set while the other removes one and adds another, one of the equal sets can go. All other cases were tried in a few thousand random orders without losing a set.
- A page you delete on one device comes back if another device locks or unlocks that same page before the two have synced. Nothing is lost by it, and deleting it again works.
- A photo you replaced before it was ever sent can leave an empty frame on the page, if another device wrote on that page too. The frame can be removed.
- Reading Gmail's tabs takes one request per email. A page of 30 is fine, but it could be fewer.
- Projects are read from GitHub every three minutes, so a push doesn't show at once. GitHub takes about 3 seconds to answer.

## Questions for you

- [ ] May the Gym page go live?
- [ ] Is it fine that the lock on your journal doesn't cover the gym? Logging a set then never needs the passphrase. Workouts are still encrypted on the server, but the server could read them. The other choice is that the gym asks for the passphrase too.
- [ ] Do you miss the gym widget? It was left out this time. A widget needs a small address of its own on the server that shows a few numbers without a sign-in, so it needs a secret link.
- [ ] Is it fine that the record of a day keeps that day's Google events, encrypted? See the first choice below.
- [ ] You said "keep track of everything". Money comes next, as a small step of its own. Is there anything else?
- [ ] Sign in on a real phone. Left out for now.
- [ ] Try it in Safari and Firefox, and install it on a real phone. Only Chrome's engine was tested here.

Choices made for the gym, easy to change:

- The gym stays a React app and is a page of its own, instead of being written again. The other pages stay small, and `npm test` and the deploy need no build. A test fails when the built files are older than their source.
- The page is allowed one thing the front page isn't: to read pictures inside the 3D file (`blob:` in its security rules). The front page's rules didn't change.
- A workout that is going on stays on its device until you press Finish. Signing out waits for it.
- When two devices change the same workout and it isn't clear what was meant, a set stays. So a set you delete on one device comes back if the other changed the same exercise in the meantime.
- A backup from the gym app wins over what is here for the same workout or day, as it did there. A file from Araw only adds. Neither deletes anything.
- Today shows one line about the gym: what you did today, or else your last workout.
- The gym's data is kept apart from the rest in the browser and on the server, so an older Araw still opens everything else.

Choices made for the journal, easy to change:

- The record of a day also keeps the names, times and places of that day's Google events, encrypted. Before this, nothing from your calendar was saved. The other choice is to leave events out, and then a day only shows them while Google still has them.
- A day that is over is filled in from Google once, the next time you open Araw. Changing the calendar afterwards doesn't change the record.
- Pressing a date in the month opens the page of that day. It used to open its week. “2 more” still does.
- If two devices change the same page at the same time, your own words stay in the box and the other version is shown under it, to add or delete.
- Mood is five sorts of weather, from stormy to sunny. The other choices are faces, or a number from 1 to 10.
- A habit is ticked or not, once a day. There are no streaks to lose. A new habit can also be ticked for the week before you made it.
- A look back is told in plain sentences from what is kept, with nothing sent to an AI service. It opens from Calendar and from the search.
- A photo is kept at no more than 1280 pixels and 160 KB, so the free database has room for about five years of a photo every day, and longer if they are smaller. After that, new photos stay on the device that added them and Araw says so. The full-size photo stays wherever you took it from.
- The place and camera written inside a photo are taken out.
- The lock is off until you set it. It covers what you write, the mood, ticked habits and photos. It doesn't cover to-dos, events, what was on the calendar or the names of your habits, so the rest of Araw works without the passphrase.
- A forgotten passphrase can't be reset by anyone. Araw says so before you set it, and suggests downloading everything first. After that, all that is left is deleting the locked pages.
- An open journal locks itself after 10 minutes away, or when the page is closed. The other choice is to stay open on a device you trust.
- “On this day” shows the same date in earlier years, and a month before. Today shows the one from a year ago too.
- Restoring from a file only adds. It never deletes or replaces anything, so a to-do you deleted since the download comes back.
- Days are kept forever. The other choice is to delete them after some years.
- The first three things to track are writing, mood and habits.
- It stays one app, and the real journal is only behind your sign-in. The other choice is a separate app.
- There is no daily reminder.
- Buttons and labels are in English. You can write in any language.

Choices made along the way, easy to change:

- "By 5pm" and "due 5pm" are deadlines on the list. "At 5pm" goes on the calendar.
- "Next Friday" is the one in next week, and weeks start on Monday.
- Without am or pm on another day, 8 to 11 is morning and 12 to 7 is afternoon or evening.
- Finished tasks are deleted from the server a month after they were ticked, and your own events 90 days after they end.
- Pressing beside the event window closes it only if nothing was typed.
