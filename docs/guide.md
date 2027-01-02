# The details

What Araw does, how to connect it to your own accounts, and what each file is for. The short version is in the [README](../README.md).

## What it does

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
- **Opens without a connection.** After one visit the page and your journal work offline, and it can be installed as an app from the browser's menu.
- **A tour that uses the real page.** Press **Show me around**: the sun moves, the to-dos get planned and the box types by itself. Afterwards everything is as you left it.
- **Search, with Ctrl+K.** Finds any event, email, to-do or project. Type "6pm" and it tells you what your day looks like then, and moves the sun there.
- **A timer you can see.** Press **Focus**, pick a to-do, and the sun crosses the whole sky in exactly the time it takes. When it sets, time is up. **Fast forward** shows it in seconds.
- **An ending.** Once the sun is down, everything you did becomes a star, joined into one constellation. What's left over gets a time tomorrow, if you want.
- **Play the day.** Runs from morning to night in under 30 seconds. In your own day it is in the search.
- **A page for every day.** Press any date and the whole day opens as one wide sky, from dawn to night, with its weather, its events on the shore, and a star for everything you finished at the time you ticked it. Under it is room to write. Days you wrote about get a turned-down corner in the calendar.
- **Mood and habits.** How a day was is one of five sorts of weather, and up to five small habits get a star when you tick them.
- **Look back.** A week or a month is drawn as one sky, coloured by how each day was, and told in a few sentences: what you wrote, what you finished, your habits, and where the time went.
- **One photo a day.** Choose, paste or drop a picture. It is made small in the browser, loses the place and camera written in it, and is encrypted on the server.
- **An optional lock.** With a passphrase only you know, your journal is encrypted in the browser before it is saved. Nobody can reset it.
- **Any day again.** The search finds every page by its words, and everything you finished or went to. Typing “Dec 24”, “last Friday” or “a year ago” opens that day. Each page shows what you wrote on the same date before.
- **Everything in one file.** Your days, workouts, to-dos and events download as a page that any browser can open. Araw can put it all back from the same file, and keeps what is there already.
- **A gym of its own.** Log sets, reps and weights, with your last numbers filled in and a rest timer. A 3D body wears this week's training as colour and grows with it, and follows your weight, waist and height. A weekly recap says which muscles were left out and starts a workout with them.
- **The gym is part of the day.** A to-do such as "Gym Saturday 7am" takes as long as your workouts usually do, is announced on the Gym page, and ticks itself off once you log a workout that day, together with a habit for it. A day page says what you trained and what you weighed, a look back counts your workouts, and the search finds any exercise at the last time you did it.
- **A 3D sea and sky.** Waves, sun, moon, cloud and rain are drawn live on the graphics chip. The sun you drag is the light on the water, and the cloud hangs over the hours it will rain.

In the sample, changes are saved in your browser and go nowhere else.

## My day

Press **Your own day**, then **Open my day**. No account is needed for:

- **The real clock.** The sun keeps up with the time. Drag it to look at another hour, and it goes back once you let go. Looking changes nothing: plans and new to-dos always use the real time.
- **Live weather.** Sunrise, sunset and rain come from [Open-Meteo](https://open-meteo.com/), which needs no key. It starts with the city your time zone is named after, and you can pick another. If you're signed in, your other devices use it too.
- **Your own tasks.** Unfinished ones carry over to the next day.

### Projects

Projects come from GitHub, so they show up on every device you sign in on. Each repository you own is a boat, up to the 50 you pushed to last. Forks are left out.

- **Steps come from the project's `PROGRESS.md`.** A line like `- [x] Sign-in works` is a step that is done, and `- [ ] Dark mode` is one to go. Araw reads the branch you worked on last, and looks for `docs/PROGRESS.md` or `TODO.md` when there is no `PROGRESS.md`.
- **Some headings mean something.** Open boxes under *Questions for you*, or a plain list there, raise the red flag. Steps under *Later*, *Ideas* or *To improve* are listed but don't count against the project until they are done. The first paragraph under *Doing* or *Where we are* says where it stands.
- **No such file?** Type the steps in Araw. They are saved with your to-dos, and nothing is ever written to GitHub.
- **Only you can see them.** The server asks GitHub with a key that can look and nothing else, and doesn't keep the answer. The last list stays in your browser so it opens offline, and signing out removes it.

If you use the Claude desktop app, `npm start` also reads its list of sessions on your own computer. Those boats show when Claude is working or waiting for an answer, and a project that is in both places is one boat. That list is read, never changed, and nothing from it is sent anywhere.

### Gym

**Gym**, at the top, is a page of its own: **Body**, **Workout** and **History**. It starts empty, and every number on it comes from what you log.

- **Bring your workouts along.** A backup file from the Gym body tracker app goes in with **Backup**, then **Restore backup**. Nothing here is deleted by it.
- **It works in a gym without a signal.** Every tick is saved in the browser at once. It goes online once there is a connection.
- **Two devices never lose a set.** If both changed the same workout, the two are put together, and when it isn't clear what was meant, a set stays.
- **A workout that is going on stays on its device** until you press **Finish**.
- **What can be read on the server:** workouts, weights and measurements are encrypted there the way the journal is. Someone with only the database sees on which days there is something. The passphrase of the journal's lock doesn't cover the gym, so you can log a set without it.
- **The 3D body** is about 3 MB and is only downloaded on the Gym page. Once it was on the screen, it works offline too.

### Google Calendar and Gmail (preview)

Connecting Google fills the calendar with your main Google Calendar, and changes you make here are saved there. **To answer** lists emails where a person wrote last in the past week and you haven't replied, without newsletters, automatic senders and sign-in codes. The other tabs show what Gmail sorted into each one.

- It asks for two permissions: to see and change events on calendars you own, and to see email headers. It can't open an email's text, or send, move or delete email.
- Adding never waits for Google. If you're signed out, or Google doesn't answer, the event is kept in the browser and sent once you're back.
- Events with guests, and ones Google made from an email, can only be changed in Google Calendar. Editing one day of a repeating event changes that day only.
- Mail and events go straight from Google to your browser, with or without the server below. With the server, the names, times and places of each day's events are saved with the record of that day.
- Without the server, a sign-in lasts an hour, is kept for that tab only, and **Disconnect Google** cancels it.

### Staying signed in, on every device (preview)

With its small server, Araw keeps you signed in and shows the same to-dos on your phone and laptop.

- **What it saves:** to-dos, steps you add to projects, which emails you've answered, the city for the weather, and events on their way to Google. It works offline and catches up later.
- **Two devices at once:** your day is saved as small items, so changes to different things are both kept. If both changed the same thing, the newest change wins, even when one clock is wrong or one of them was offline. A day that ends is never taken for a deletion.
- **The key to Google** is encrypted with AES-256-GCM before it is stored. The browser only gets passes that last an hour.
- **Who can get in:** one Google account, the owner's. Your sign-in is a cookie that scripts can't read, and other sites can't use it.
- **Every day so far.** One record for each day: the to-dos you finished, your plan, what was on the calendar and the weather. The daily clean-up that removes finished to-dos never touches these records. If two devices have a different record of the same day, the two are put together.
- **What can be read on the server:** the records are encrypted with AES-256-GCM before they reach the database, each one tied to its own day. Someone with only the database sees which days have a page and nothing else. Someone with both the database and the server's key could read them.
- **With the lock on**, not even the server can read what you write. Each page and photo is encrypted in the browser with AES-256-GCM and a random key. Your passphrase opens that key through PBKDF2 with 600,000 rounds, so guessing is slow. The passphrase is never sent, and the key only leaves the browser in encrypted form. Still readable for the server: which days have a page or a photo, what was done and on the calendar that day, and the names of your habits. Older pages also stay readable in the browser where you set the lock, until it has sent the locked ones. The settings say so for as long as that takes. A lock like this protects what is stored. It can't protect against someone who changes Araw's own code.
- **What it doesn't save:** your emails, and anything from your calendar besides the name, time and place of the events on days that have begun. If you turn an email into a to-do, its sender or subject becomes the to-do's title.
- **Sign out** clears your day from that browser. **Delete what is saved online** removes everything, signs out every device and gives the key back to Google.

To use it on your own copy, create a web client ID in the [Google Auth Platform](https://console.cloud.google.com/auth/clients), list your address under *Authorized JavaScript origins*, turn on the Google Calendar API and Gmail API, and put the ID in [`public/js/config.js`](../public/js/config.js). The ID is public by design and is not a secret.

## Put your own copy online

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

## The files

Plain HTML, CSS and JavaScript modules, with no framework and no build step. Only what is in `public/` can be seen online.

The Gym page is the exception. It began as an app of its own, in React and three.js, and moved in whole. Its source is in `gym/`, and the built files are kept in `public/gym-app/`, so running, testing and deploying Araw still needs no build. After changing something in `gym/`:

1. Once: `npm --prefix gym install`
2. `npm run test:gym`
3. `npm run gym`, which checks the types and builds it

`npm test` fails when the built files don't belong to the source.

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
| `public/js/find.js`, `public/js/things.js` | What it searches, what fits best, and which names mean a workout |
| `public/js/reading.js` | Shows what quick add understood while you type |
| `public/js/links.js` | What belongs together: which workout finishes which to-do, and which habit is the same thing |
| `public/js/first.js` | Lets a first visit read the first words before the rest has loaded |
| `public/js/hold.js` | How tall the briefing has to be, so nothing under it moves |
| `public/js/dom.js` | Makes and redraws parts of the page, without losing the keyboard's place |
| `public/js/time.js` | Writes out times and lengths |
| `public/js/sky.js` | Sky colours, and where the sun and moon sit |
| `public/js/mine.js` | Puts your own day together |
| `public/js/weather.js` | Live weather, and where the rain cloud goes |
| `public/js/google.js` | Google sign-in, reading and saving events, and the inbox |
| `public/js/scene.js` | The 3D scene: a WebGL2 shader, with no 3D library |
| `public/js/main.js` | Draws the rest of the page and handles input |
| `public/js/data.js` | The sample week |
| `public/js/store.js` | Saves changes in the browser, and says so when it can't |
| `public/js/shelf.js` | The browser's bigger storage, where your own day is kept |
| `public/js/journal.js` | Every day so far, and how two devices' versions of a page are put together |
| `public/js/record.js` | What is remembered of a day, and filling in the days before |
| `public/js/diary.js` | Writes down each day while it goes on |
| `public/js/gym.js` | What the gym saves, how two devices' versions of a workout are put together, and what the rest of Araw shows of it |
| `public/js/gympage.js`, `public/gym.html` | The Gym page: opens your own gym or the sample's, and hands it to what is built from `gym/` |
| `public/js/gymsample.js` | Mika's workouts, for the sample |
| `gym/src/` | What you see of the gym: the 3D body, the logger, the history and the sums behind them |
| `public/js/backup.js`, `public/js/copies.js` | Everything as one file you can read, and the buttons to download it and put it back |
| `public/js/habits.js` | How a day was, as its weather, and up to five small daily habits |
| `public/js/safe.js` | The optional lock on your journal: everything is encrypted with a key that only your passphrase opens |
| `public/js/lock.js` | What you see of it: the passphrase form and its part of the settings |
| `public/js/photos.js` | The photo of a day: made small, kept here, and sent online |
| `public/js/lookback.js` | A week or a month as one sky, told in a few sentences |
| `public/js/recall.js` | Finding a day again: by date, by its words, and on the same date later |
| `public/js/daypage.js`, `public/journal.css` | The page of one day: its sky, what happened, and room to write |
| `public/js/memories.js` | Mika's journal, for the sample |
| `public/js/toast.js` | The message at the bottom, with its Undo |
| `public/js/sync.js` | Works out what changed here, and merges it with your other devices |
| `public/js/account.js` | Talks to the server, when there is one |
| `public/js/offline.js`, `public/sw.js` | Keep a copy of the page, so it opens without a connection |
| `public/about.html` | The page about how Araw works. The tests check its claims |
| `server/worker.js` | The server: sign-in, saving, and a daily clean-up |
| `server/google.js` | The part of Google sign-in that needs a secret |
| `server/github.js` | Asks GitHub for your projects |
| `server/pages.js` | The journal and the gym online, encrypted and never cleaned up |
| `server/photos.js` | Its photos online, encrypted too, with a limit so they never fill the free database |
| `server/vault.js` | Encrypts the key to Google, your journal and your gym |
| `migrations/` | The database's tables |
| `scripts/serve.js` | The local server |
| `scripts/projects.js` | Reads your projects from the Claude desktop app, and joins them with GitHub's |

The scene pauses when it's off screen, draws fewer pixels on slow devices, and holds still if you've asked for reduced motion. Browsers without WebGL2 get a flat version of the sky.

The tests check the briefing at every minute of the day, that planned tasks never overlap anything or miss a deadline, that white text stays readable on every sky colour, that events survive the trip to Google's format and back, that a flag goes up only for a question you haven't answered, that newer projects always float closer, that steps and questions are read right from a `PROGRESS.md`, that only the owner can sign in, and that devices never lose each other's changes. For the last one, several pretend devices save to the real server code, go offline, sleep for weeks and wake up on another day.
