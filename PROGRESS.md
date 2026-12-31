# Progress

The live site is what is on `main`.

## Doing

Twelve rounds of improvements are finished on the `improvements` branch: search, a tour, a focus timer, an evening look back and a new README. Next is putting them live. [ROADMAP.md](ROADMAP.md) has the scores.

- [x] Make a GitHub key that can only read, and paste it in
- [x] Put it live and check it there with the real projects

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

## To improve

- The weather city is kept per device, not synced.
- Reading Gmail's tabs takes one request per email. A page of 30 is fine, but it could be fewer.
- Projects are read from GitHub every three minutes, so a push doesn't show at once. GitHub takes about 3 seconds to answer.

## Questions for you

- [ ] Put the `improvements` branch live.
- [ ] Sign in on a real phone. Left out for now.
- [ ] Try it in Safari and Firefox, and install it on a real phone. Only Chrome's engine was tested here.

Choices made along the way, easy to change:

- "By 5pm" and "due 5pm" are deadlines on the list. "At 5pm" goes on the calendar.
- "Next Friday" is the one in next week, and weeks start on Monday.
- Without am or pm on another day, 8 to 11 is morning and 12 to 7 is afternoon or evening.
- Finished tasks are deleted from the server a month after they were ticked, and your own events 90 days after they end.
- Pressing beside the event window closes it only if nothing was typed.
