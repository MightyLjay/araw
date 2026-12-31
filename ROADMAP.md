# Roadmap

## What this project is for

Araw answers one question: *what should I do now?* It puts your calendar, inbox, tasks and projects on one page, and writes a short briefing for the minute you are looking at. The sky is the clock, and the sun is how you move through the day.

It is also a portfolio piece. Someone who has never seen it should understand it in ten seconds, remember it the next day, and find the code in one click.

An idea fits if it helps answer that question, or if it helps a visitor understand the answer. Everything else stays out.

## Scores

Out of 10, given as strictly as a stranger would. A 9 means I would show it to anyone without explaining anything first.

| Round | Features | Design | Reliability | Speed | Mobile | First impression |
|---|---|---|---|---|---|---|
| 1 | 7 | 8 | 8 | 8 | 8 | 7 |
| 2 | 7 | 8 | 8 | 8 | 8 | 8 |
| 3 | 7.5 | 8 | 8 | 8 | 8 | 8 |
| 4 | 7.5 | 8.5 | 8 | 8 | 8.5 | 8 |
| 5 | 8 | 8.5 | 8 | 8 | 8.5 | 8 |
| 6 | 8 | 8.5 | 8 | 8 | 8.5 | 9 |
| 7 | 8.5 | 8.5 | 8 | 8 | 8.5 | 9 |
| 8 | 8.5 | 8.5 | 8.5 | 8 | 9 | 9 |
| 9 | 9 | 8.5 | 8.5 | 8 | 9 | 9 |
| 10 | 9 | 9 | 8.5 | 8 | 9 | 9 |
| 11 | 9 | 9 | 8.5 | 8 | 9 | 9 |
| 12 | 9 | 9 | 8.5 | 9 | 9 | 9 |

Reliability stays at 8.5. There are 150 tests, but they have never run on GitHub, and Araw was never opened in Safari, in Firefox or on a real phone. All of that is under "Needs my OK".

Why, in round 1:

- **Features, 7.** Calendar, inbox, tasks, projects, planning and sync all work. There is no command menu, no look back at the end of the day and no way to focus on one task, and the planners below have those.
- **Design, 8.** The sky, the painted week and the boats look like nothing else. The inbox on a wide screen is half empty, and the row for planned tasks starts out empty.
- **Reliability, 8.** 112 tests, works offline, two devices tested. The tests only run by hand, and Safari and Firefox were never tried.
- **Speed, 8.** 174 KB in all. The briefing shows after 0.7 s on a laptop, and after 2.2 to 3.0 s on a slow phone over slow 4G. Good is under 2.5 s.
- **Mobile, 8.** Every screen has its own phone layout. It was never tried on a real phone.
- **First impression, 7.** The first screen is striking, but it doesn't say what Araw is or who Mika is, and there is no way from the page to the code.

## Compared with

What each product's own website says, read on 31 December 2026.

| Product | What it does best | What Araw can learn |
|---|---|---|
| [Sunsama](https://www.sunsama.com/) | A calm morning plan and an evening shutdown | The day should have an ending |
| [Structured](https://structured.app/) | One visual timeline of the day | Araw has this, as the shore |
| [Notion Calendar](https://www.notion.com/product/calendar) | A command menu and shortcuts | Do anything from the keyboard |
| [Akiflow](https://akiflow.com/) | One inbox for everything, focus mode | Stay with one task at a time |
| [Amie](https://amie.so/) | Tasks and calendar in one view | Araw has this |

None of the five pages offers a demo you can use without signing up. Araw opens on one. That is its biggest advantage, so the demo should explain itself.

## To do, best first

Ranked by how much it would impress a visitor for the work it takes.

- [ ] **Share a day.** A picture of the evening's constellation to save or send.
- [ ] **A weekly look back**, with one constellation for each day.
- [ ] **Fewer files on the first visit.** The parts for Calendar, Projects and Focus could load when they are opened.

Rounds 4, 8 and 12 added nothing new. They fixed, tidied and polished.

## Needs my OK

- Putting any of this online: pushing to GitHub and deploying. The tests start running on GitHub, and the badge in the README turns green, with the first push.
- Trying it on a real phone, which needs you.
- Your name and a link to your portfolio on the page. The page links to the code only.
- Downloading the free test versions of Firefox and Safari's engine, to try Araw in them.

## Done

1. Read the whole project, used it as a first-time visitor on a laptop and a phone, measured it on a slow connection, read five competitors' websites, and wrote this roadmap.
2. **Said what Araw is, and linked to the code.** A short note in the sky for new visitors, and a page about how it works. Its examples come from the app, and the tests fail if one of its claims stops being true. First impression goes from 7 to 8.
3. **Quick add shows what it understood while you type.** The name, the day, the time and what it overlaps, with a dashed block on the shore and in the calendar where it would land.
4. **Polish.** The empty row for planned tasks is gone until there is a plan. A long headline stops before the note beside it. The window behind the second button now leads with your own day, and is half as long. On a phone, the Undo message moves to the top while you type, so it isn't behind the keys.
5. **Search, with Ctrl+K.** Finds any event, email, to-do, project or button, adds what you type, and "6pm" shows what your day looks like then. The top bar fits every width from 320 pixels up.
6. **A short tour.** Five stops where the page shows itself: the sun moves, the briefing changes, the to-dos get planned, the box types by itself and the boats sail in. It leaves everything as it was. First impression goes to 9: a stranger now learns what this is without reading a word of the README.
7. **An ending for the day.** After sunset, everything done becomes a star in one constellation. Each to-do that is left gets a time tomorrow, around what is already on the calendar. "Play the day" now ends there too.
8. **Polish only.** On phones the details moved under the timeline, so the headline, the sun and the day's events fit on the first screen, even in Safari on the smallest iPhone. Earlier rounds measured the whole phone and forgot the browser's own bars. Fixed: the look back button pushed the timeline down all day (it is now the last sentence of the evening briefing), and the tour could leave the sky scrolled inside its own box.
9. **Focus on one task.** The page empties until only the sky is left, and the sun crosses it in the time the task takes. You can pause, add ten minutes, or tick the task off, and a reload keeps your place. Visitors can fast forward to see a whole sunset in seconds.
10. **An email beside the list.** On a wide screen the chosen email is a letter next to the inbox, and answering it brings up the next one. Every sample email now has words in it, and they agree with the sample calendar. For real mail the letter says what Araw can't see. Design goes to 9: no screen is half empty any more.
11. **A README that moves.** A 15 second recording at the top, six things to try, and how the hard parts work. The long version moved to `docs/guide.md`, and a test checks that every link and file in both exists. The tests are set up to run on GitHub for every push. New pictures, and a new card for shared links.
12. **Polish only.** The new features had made the first visit slower than the live site, so the sample day's first words are now in the page itself. On a slow phone over slow 4G they show after 1.5 s instead of 2.3 s. The page also no longer flashes from day to night before its sunrise, and the horizon doesn't jump. Speed goes to 9.
