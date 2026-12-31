# Araw

**[Open the live demo](https://araw.lagunillajaystyn.workers.dev)**. It opens on a sample day, with no sign-in.

Your calendar, inbox, tasks and projects in one place, with a short briefing that tells you what to do now.

![The Today section at 7:40 am: a briefing in the sky, the sun over the sea, a rain cloud over the hours it will rain, and the day's events along the shore](docs/today.jpg)

*Araw* is Tagalog for both "sun" and "day". The top of the page is the sky at that hour, and the sun is the clock. Drag it and everything else follows: the briefing is rewritten, emails arrive, planned tasks get missed, and night falls.

The page opens on a sample day, and one button switches it to yours. Mika, a student in Manila, has two classes, a café shift, a thesis deadline and rain at four. All of it is made up.

There are four sections, shown one at a time: **Today**, **Calendar**, **Inbox** and **Projects**. A yellow number on Inbox or Projects means something there needs you.

| Calendar | Projects |
|---|---|
| ![A week where every day is a column of sky, from dawn to night](docs/calendar.jpg) | ![Projects as striped sailboats, one with a red flag](docs/projects.jpg) |

<img src="docs/phone.jpg" width="260" alt="Araw on a phone in the morning"> <img src="docs/evening.jpg" width="260" alt="Araw on a phone at night, under a moon and stars">

## What works

- **Briefing.** Worked out from the calendar, inbox, tasks and weather for the minute you're looking at. It knows that a 6 pm deadline really means "before your 4:30 shift". Underlined words take you to the thing they mention.
- **A calendar painted as sky.** Every day is a column that starts at dawn and ends at night, with sunset at that day's real time and rain at the hours it's forecast. A line above it sums up the week: the fullest day, the one with the most room, and when to expect rain.
- **Add, move, edit and delete.** Click an empty spot or drag across the hours to add an event. Drag an event to move it, or its bottom edge to change its length. Every change has an undo, also with Ctrl+Z. There is a month view, and phones get a day picker with a list.
- **Drag a task or an email onto the calendar** to give it a time. From the inbox, hold it over **Calendar** at the top and that section opens.
- **Plan my tasks.** Fits open tasks into the free time between events, the ones due soonest first, with ten minutes kept clear around each event. Tasks you miss are offered a new time, and the whole plan can go on the calendar.
- **Quick add.** Type it the way you would say it. "Essay due Friday 5pm" goes on the list with its deadline. "Call Lola Friday 7pm" goes on the list and on the calendar. It also knows "noon", "tues", "in 2 hours", "in 2 days", "tomorrow morning", "next Monday", "by the 5th", "2pm-4" and "1h30", and "gym 6am" typed at night means tomorrow. Overlaps are pointed out.
- **Edit a to-do** in place. Its event on the calendar is renamed with it.
- **Inbox tabs.** Emails that need an answer come first, then Primary, Updates, Promotions and Social. Make a task from an email, and ticking it off marks the email as answered.
- **Projects as boats.** Each project is a vinta, a sailboat from the southern Philippines with a striped sail. The closer the boat, the more recently you worked on it. The sail goes up as the steps get done, and a red flag means the project has a question for you.
- **A tracker for every project.** Click a boat to see how many steps are done, what comes next, the questions that are open and the latest change. Add steps of your own, tick them off, or give any step a time on the calendar.
- **Opens without a connection.** After one visit the page works offline, and it can be installed as an app from the browser's menu.
- **A tour that uses the real page.** Press **Show me around**: the sun moves, the to-dos get planned and the box types by itself. Afterwards everything is as you left it.
- **Search, with Ctrl+K.** Finds any event, email, to-do or project. Type "6pm" and it tells you what your day looks like then, and moves the sun there.
- **A timer you can see.** Press **Focus**, pick a to-do, and the sun crosses the whole sky in exactly the time it takes. When it sets, time is up. **Fast forward** shows it in seconds.
- **An ending.** Once the sun is down, everything you did becomes a star, joined into one constellation. What's left over gets a time tomorrow, if you want.
- **Play the day.** Runs from morning to night in under 30 seconds.
- **A 3D sea and sky.** Waves, sun, moon, cloud and rain are drawn live on the graphics chip. The sun you drag is the light on the water, and the cloud hangs over the hours it will rain.

In the sample, changes are saved in your browser and go nowhere else.

## My day

Press **Your own day**, then **Open my day**. No account is needed for:

- **The real clock.** The sun keeps up with the time. Drag it away to look ahead, then press **Back to now**.
- **Live weather.** Sunrise, sunset and rain come from [Open-Meteo](https://open-meteo.com/), which needs no key. It starts with the city your time zone is named after, and you can pick another.
- **Your own tasks.** Unfinished ones carry over to the next day.

### Projects

Projects come from GitHub, so they show up on every device you sign in on. Each repository you own is a boat, up to the 50 you pushed to last. Forks are left out.

- **Steps come from the project's `PROGRESS.md`.** A line like `- [x] Sign-in works` is a step that is done, and `- [ ] Dark mode` is one to go. Araw reads the branch you worked on last, and looks for `docs/PROGRESS.md` or `TODO.md` when there is no `PROGRESS.md`.
- **Some headings mean something.** Open boxes under *Questions for you*, or a plain list there, raise the red flag. Steps under *Later*, *Ideas* or *To improve* are listed but don't count against the project until they are done. The first paragraph under *Doing* or *Where we are* says where it stands.
- **No such file?** Type the steps in Araw. They are saved with your to-dos, and nothing is ever written to GitHub.
- **Only you can see them.** The server asks GitHub with a key that can look and nothing else, and doesn't keep the answer. The last list stays in your browser so it opens offline, and signing out removes it.

If you use the Claude desktop app, `npm start` also reads its list of sessions on your own computer. Those boats show when Claude is working or waiting for an answer, and a project that is in both places is one boat. That list is read, never changed, and nothing from it is sent anywhere.

### Google Calendar and Gmail (preview)

Connecting Google fills the calendar with your main Google Calendar, and changes you make here are saved there. **To answer** lists emails where a person wrote last in the past week and you haven't replied, without newsletters, automatic senders and sign-in codes. The other tabs show what Gmail sorted into each one.

- It asks for two permissions: to see and change events on calendars you own, and to see email headers. It can't open an email's text, or send, move or delete email.
- Adding never waits for Google. If you're signed out, or Google doesn't answer, the event is kept in the browser and sent once you're back.
- Events with guests, and ones Google made from an email, can only be changed in Google Calendar. Editing one day of a repeating event changes that day only.
- Mail and events go straight from Google to your browser, with or without the server below.
- Without the server, a sign-in lasts an hour, is kept for that tab only, and **Disconnect Google** cancels it.

### Staying signed in, on every device (preview)

With its small server, Araw keeps you signed in and shows the same to-dos on your phone and laptop.

- **What it saves:** to-dos, steps you add to projects, which emails you've answered, and events on their way to Google. It works offline and catches up later.
- **Two devices at once:** your day is saved as small items, so changes to different things are both kept. If both changed the same thing, the newest change wins, even when one clock is wrong or one of them was offline. A day that ends is never taken for a deletion.
- **The key to Google** is encrypted with AES-256-GCM before it is stored. The browser only gets passes that last an hour.
- **Who can get in:** one Google account, the owner's. Your sign-in is a cookie that scripts can't read, and other sites can't use it.
- **What it doesn't save:** your emails and your calendar. If you turn an email into a to-do, its sender or subject becomes the to-do's title.
- **Sign out** clears your day from that browser. **Delete what is saved online** removes everything, signs out every device and gives the key back to Google.

To use it on your own copy, create a web client ID in the [Google Auth Platform](https://console.cloud.google.com/auth/clients), list your address under *Authorized JavaScript origins*, turn on the Google Calendar API and Gmail API, and put the ID in [`public/js/config.js`](public/js/config.js). The ID is public by design and is not a secret.

## Run it

You need Node 22.13 or later. There is nothing to install.

```bash
npm start   # http://localhost:4173, without the server
npm test
```

### With the server

The server runs on [Cloudflare Workers](https://workers.cloudflare.com/) with a D1 database, and fits in the free plan.

1. Make the database with `npx wrangler d1 create araw`, and put the `database_id` it prints in `wrangler.jsonc`.
2. Set it up with `npx wrangler d1 migrations apply araw --remote`.
3. Run `node scripts/secrets.js` and answer its two questions. It keeps three secrets in `.dev.vars`, which git ignores.
   - `GOOGLE_CLIENT_SECRET`, from the same Google client as the ID in `public/js/config.js`
   - `OWNER_EMAIL`, the only Google account that may sign in
   - `VAULT_KEY`, which it makes for you
4. Put it online with `npx wrangler deploy --secrets-file .dev.vars`. Later, `npx wrangler deploy` is enough.
5. In the Google client, add `https://YOUR-ADDRESS/api/google/callback` under *Authorized redirect URIs*.
6. For your projects, [make a GitHub key](https://github.com/settings/personal-access-tokens/new?name=Araw&description=Read+my+projects&expires_in=366&contents=read) that can only read. Choose *All repositories*, run `node scripts/secrets.js github` to paste it in, and repeat step 4 with the secrets file. Araw tells you when the key has run out.

## How it's put together

Plain HTML, CSS and JavaScript modules, with no framework and no build step. Only what is in `public/` can be seen online.

| File | What it does |
|---|---|
| `public/js/briefing.js` | Writes the headline and sentences for any minute |
| `public/js/calendar.js` | Week, month and phone views, and all the dragging |
| `public/js/editor.js` | The form for adding and changing an event |
| `public/js/events.js` | What's on a day, what overlaps, and your changes on top |
| `public/js/projects.js` | The Projects section: boats, list and tracker |
| `public/js/progress.js` | Reads steps and questions from a `PROGRESS.md` |
| `public/js/boats.js` | The 3D boats, their sails, and where each one floats |
| `public/js/waves.js` | The wave shape that the sea and the boats share |
| `public/js/dates.js` | Days, weeks and months |
| `public/js/planner.js` | Finds free time and fits tasks into it |
| `public/js/parse.js` | Reads what you type into quick add |
| `public/js/focus.js` | The focus timer, where the sun is the clock |
| `public/js/evening.js` | The look back at the end of the day |
| `public/js/tour.js` | The tour, where the page shows itself |
| `public/js/finder.js` | The search window |
| `public/js/find.js`, `public/js/things.js` | What it searches, and what fits best |
| `public/js/reading.js` | Shows what quick add understood while you type |
| `public/js/sky.js` | Sky colours, and where the sun and moon sit |
| `public/js/mine.js` | Puts your own day together |
| `public/js/weather.js` | Live weather, and where the rain cloud goes |
| `public/js/google.js` | Google sign-in, reading and saving events, and the inbox |
| `public/js/scene.js` | The 3D scene: a WebGL2 shader, with no 3D library |
| `public/js/main.js` | Draws the rest of the page and handles input |
| `public/js/data.js` | The sample week |
| `public/js/store.js` | Saves changes in the browser |
| `public/js/toast.js` | The message at the bottom, with its Undo |
| `public/js/sync.js` | Works out what changed here, and merges it with your other devices |
| `public/js/account.js` | Talks to the server, when there is one |
| `public/js/offline.js`, `public/sw.js` | Keep a copy of the page, so it opens without a connection |
| `public/about.html` | The page about how Araw works. The tests check its claims |
| `server/worker.js` | The server: sign-in, saving, and a daily clean-up |
| `server/google.js` | The part of Google sign-in that needs a secret |
| `server/github.js` | Asks GitHub for your projects |
| `server/vault.js` | Encrypts the key to Google |
| `migrations/` | The database's tables |
| `scripts/serve.js` | The local server |
| `scripts/projects.js` | Reads your projects from the Claude desktop app, and joins them with GitHub's |

The scene pauses when it's off screen, draws fewer pixels on slow devices, and holds still if you've asked for reduced motion. Browsers without WebGL2 get a flat version of the sky.

The tests check the briefing at every minute of the day, that planned tasks never overlap anything or miss a deadline, that white text stays readable on every sky colour, that events survive the trip to Google's format and back, that a flag goes up only for a question you haven't answered, that newer projects always float closer, that steps and questions are read right from a `PROGRESS.md`, that only the owner can sign in, and that devices never lose each other's changes. For the last one, several pretend devices save to the real server code, go offline, sleep for weeks and wake up on another day.

The wave surface is adapted from [GradientWaves](https://reactbits.dev) by React Bits, copyright (c) 2026 David Haz, under MIT + Commons Clause (in `public/licenses/`).

Weather data by [Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Fonts: [Gabarito](https://github.com/naipefoundry/gabarito) and [Figtree](https://github.com/erikdkennedy/figtree), both under the SIL Open Font License (in `public/fonts/`).
