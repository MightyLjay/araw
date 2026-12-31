# Progress

The live site is what is on `main`.

## Doing

Araw is a journal too now: it remembers every day, and any date opens as a page to write on. All of it is live since December 31, 2026.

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

- With two Araw tabs side by side, a change made in the same few milliseconds as the other tab's sync could be lost. It never happened in the tests.
- A page you delete on one device comes back if another device locks or unlocks that same page before the two have synced. Nothing is lost by it, and deleting it again works.
- A photo you replaced before it was ever sent can leave an empty frame on the page, if another device wrote on that page too. The frame can be removed.
- Reading Gmail's tabs takes one request per email. A page of 30 is fine, but it could be fewer.
- Projects are read from GitHub every three minutes, so a push doesn't show at once. GitHub takes about 3 seconds to answer.

## Questions for you

- [ ] You said "keep track of everything". Money, health and fitness are left out for now. Do you want any of them?
- [ ] Sign in on a real phone. Left out for now.
- [ ] Try it in Safari and Firefox, and install it on a real phone. Only Chrome's engine was tested here.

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
