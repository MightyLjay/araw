# Improvements

Small rounds of checking and fixing, on the `improvements` branch. One line for each: what changed, and how it was tested.

## Done

1. A project step you gave a time now shows that time instead of **Schedule**, so it can't be booked twice by accident, and long steps get a short title on the calendar. Tested by booking a step and reloading at three screen sizes, plus a unit test for the link between a step and its event.
2. On a phone's month view, today's number was nearly invisible on its yellow sun whenever today fell outside the month shown, like 31 December in January. Tested by measuring the contrast by day and night, plus a unit test on the style rule.
3. The week summary said "0.5 hours booked", and "0 hours" for a ten-minute event. It now says the minutes. A deadline next year, like "Birthday Dec 20" typed on New Year's Eve, now shows its year. Tested with unit tests and by typing eight to-dos on a pretend New Year's Eve.
4. `PROGRESS.md` files are read the way people write them: steps that go on for a second line, lists that say "None right now", numbered headings, files where every section has one `#`, and finished ideas, which now count. Tested with a unit test for each, and with the seven real files on this computer.
5. The server now passes `PROGRESS.md` files on, and the browser finds the steps in them. That took the server 10 to 20 ms, over the 10 ms of Cloudflare's free plan, and now takes about 3 ms. Tested with the real projects, a pretend GitHub and Cloudflare's local engine.
6. A project with very many branches could show an old branch as its latest. The main branch is now always asked for. Tested with a pretend project of 101 branches, and with the real GitHub.
7. On your own computer, the flag, the questions and the steps now come from the same file: the one here or the one on GitHub, whichever is newer. If GitHub can't be read, the last answer is kept, your own steps stay, and the page says why. Tested with unit tests for seven mixes of old and new, and in the page with a key that runs out.
8. Signing out in one tab, or deleting what is saved online from another device, now puts your projects away in every open tab right away. It took up to three minutes, and a hidden part of the page still held a project's name. Tested with a unit test, and with two tabs and a phone on Cloudflare's local engine.
9. With a keyboard, ticking a step or pressing "Show 5 more" lost your place. Now the keyboard goes on at the next step, and it no longer opens the phone's keys by itself. Tested with only the keyboard at desktop and phone size, and with a unit test.
10. On a phone or in a narrow window, about 25 buttons and to-dos reached with the keyboard were hidden behind the bar at the bottom. The page now scrolls them above it. Tested by pressing Tab through all four sections at four sizes, and with a unit test.
11. Undo was almost out of reach with a keyboard: it left after six seconds and sits at the end of the page. The message now waits while you are on it, Ctrl+Z works while it shows, and the keyboard goes back to where you were. Tested with unit tests, at desktop and phone size, and with 30 seconds of random clicking.
12. With text set to 200% in the browser, a phone cut off the "Sample day" button and the word "Projects". The top bar now takes a second line, only for larger text. Tested at 200% on a phone and a desktop, and the bar is unchanged at 16 widths with normal text.
13. In Windows' high-contrast mode, the main buttons, calendar events and the choice between Week and Month had no visible edge. They do now. Tested in a browser with that mode on, and with a unit test.
14. The to-do box now understands "in 2 hours", "tomorrow morning", "this afternoon" and "at 7 in the morning". "Call at 7 tomorrow morning" landed at 7 pm, and "shift 10-6am" landed on yesterday. Tested with unit tests, 400,000 random phrases, and by typing them on the page.
15. Flipping quickly between sections could freeze the sea, so the boats stayed on the Today page. The live site has this too. Tested by making it happen on purpose, before and after the fix, and with a unit test.
16. If what the browser saved was partly broken, the whole page stopped opening. It now opens with the parts that are fine, and a broken copy can't delete what is saved online. Tested with eight kinds of broken data in every saved item, and with a unit test.
17. Read all of today's changes again and fixed two slips in them: "Gym Sat morning" lost its day, and Ctrl+Z could trip when the browser fills in a form. Tested with unit tests and random phrases.
18. On narrow phones the timeline moved while dragging the sun, when "Good afternoon" took two lines. It stays still now. Tested by moving the sun through the day at three sizes. This change also made ticking a task slower, which number 22 fixes.
19. Looked at settings, emails, the event form and the tracker again and found nothing to fix. Tested with accessibility scans, the Tab key and random clicking.
20. The README now mentions "in 2 hours", "tomorrow morning" and Ctrl+Z. Tested the server with 117 strange requests, and started a fresh copy the way the README says.
21. Tried touch, six time zones and languages, days when the clocks change, and the real projects, and found nothing to fix.
22. Faster: ticking a task takes 19 ms instead of 34, opening Today 36 instead of 52, and opening Projects 46 instead of 62. Only Today measures the briefing now, each piece of text once, and the tool that writes out dates is reused. Tested with unit tests and three timed comparisons with the version before number 18.
23. Went through every screen again on desktop and phone sizes and found nothing to fix.
24. Tried two devices, signing out, no connection, accessibility scans, touch and 620 random actions, and found nothing to fix. The sign-out test failed once at its first step while other tests ran beside it, then passed three times.

## Ideas for you to decide

- **What comes first in the to-do list.** New to-dos go on top, so you see them arrive. That can put something due tonight below something that isn't urgent. Araw could keep what is due today on top instead.
- **Know when the GitHub key runs out.** The current one ends on 29 January 2027. Araw could start telling you a week before.
- **Tick off a step from the project's file in Araw.** Now you tick it in the file and push. Doing it from Araw needs a key that may also write to your repositories.
