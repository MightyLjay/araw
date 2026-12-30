# Progress

What this round of checking and improving covers. The live site stays on `main`; this work is on the `deep-check` branch.

## Doing

Nothing. Everything planned for this round is done and checked.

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

## To improve

- The weather city is kept per device, not synced.
- Reading Gmail's tabs takes one request per email. A page of 30 is fine, but it could be fewer.
- Projects only show on the computer they are on.
- The desktop inbox has room for the email you picked, beside the list.

## Questions for you

- [ ] Put this branch live? It changes the live site, so it waits for you. Chosen for now: everything is on `deep-check` and the live site is unchanged.
- [ ] Sign in on a real phone. Left out for now.
- [ ] Add one event to the real Google Calendar from Araw, then delete it. Not tried yet, because it changes your calendar.
- [ ] Try it in Safari and Firefox, and install it on a real phone. Only Chrome's engine was tested here.

Choices made along the way, easy to change:

- "By 5pm" and "due 5pm" are deadlines on the list. "At 5pm" goes on the calendar.
- "Next Friday" is the one in next week, and weeks start on Monday.
- Without am or pm on another day, 8 to 11 is morning and 12 to 7 is afternoon or evening.
- Finished tasks are deleted from the server a month after they were ticked, and your own events 90 days after they end.
- Pressing beside the event window closes it only if nothing was typed.
