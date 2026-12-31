# Araw

[![Tests](https://github.com/MightyLjay/araw/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/MightyLjay/araw/actions/workflows/test.yml)

**[Open the live demo](https://araw.lagunillajaystyn.workers.dev)**. It opens on a sample day, with no sign-in.

Araw tells you what to do now, from your calendar, inbox, to-dos and projects, and keeps a page of every day. The top of the page is the sky at that hour, and the sun is the clock.

![The sun is dragged from morning to night, and the briefing is rewritten at every hour. Then the day is looked back at as a constellation, and the projects sail in as striped boats](docs/araw.webp)

*Araw* is Tagalog for both "sun" and "day". The sample day belongs to Mika, a made-up student in Manila with two classes, a café shift, a thesis deadline and rain at four. One button switches it to your own day.

## Try these first

1. **Drag the sun.** The briefing is rewritten, emails arrive, and night falls.
2. **Press Show me around.** The page gives the tour itself.
3. **Press Focus, Start, then Fast forward.** The sun crosses the whole sky in the time a task takes.
4. **Type "Dentist Friday 2pm"** in the to-do box, and see where it would go before you add it.
5. **Press Ctrl+K and type "6pm".** Search finds anything, and any time of day.
6. **Open Calendar, then Month, and press a date.** Every day keeps a page: its sky, a star for each thing done, a photo, and what was written.
7. **Open Projects.** Every project is a boat. The closer it is, the more recently it was worked on.
8. **Open Gym.** The body wears this week's training as colour. Tap a muscle, or press **Workout** and log a set.

| | |
|---|---|
| ![A week where every day is a column of sky, from dawn to night](docs/calendar.jpg) | ![Projects as striped sailboats, one with a red flag](docs/projects.jpg) |
| ![One day's page: its sky from dawn to night with a star for each thing done, how it felt, and a photo](docs/day.jpg) | ![A month as one sky, coloured by how each day was, and told in a few sentences](docs/month.jpg) |
| ![The focus timer: only the sky is left, and the sun shows 31 minutes to go](docs/focus.jpg) | ![The end of the day: each thing done is a star in one constellation](docs/look-back.jpg) |
| ![The Gym page: a 3D body whose trained muscles glow from yellow to red](docs/gym.jpg) | ![Logging a workout, with the numbers of last time filled in and a rest timer](docs/workout.jpg) |

<img src="docs/phone.jpg" width="260" alt="Araw on a phone in the morning"> <img src="docs/evening.jpg" width="260" alt="Araw on a phone at night, under a moon and stars">

## How the hard parts work

It is plain HTML, CSS and JavaScript, with no framework, no packages and no build step. The Gym page is the exception: it began as an app of its own in React and three.js, and moved in whole ([`gym/`](gym/src)). It loads only when it is opened.

- **The sea is one shader** ([`scene.js`](public/js/scene.js)), a small program that runs on the graphics chip. For every pixel it follows a ray until it meets a wave. The boats use the same wave formula ([`waves.js`](public/js/waves.js)), so they rise and tilt with the swell under them. Slow devices draw fewer pixels.
- **The briefing is rules, not an AI model** ([`briefing.js`](public/js/briefing.js)). That makes it instant and the same every time. It knows that a 6 pm deadline really means "before your 4:30 shift". The tests read it at every minute of the day.
- **Nothing jumps while you drag the sun** ([`hold.js`](public/js/hold.js)). The page works out the tallest briefing of the day and keeps that much room, measuring each sentence only once.
- **Quick add reads plain words** ([`parse.js`](public/js/parse.js)), such as "in 2 hours", "tomorrow morning" or "shift 10-6am", which has to end the next day.
- **Two devices never lose each other's changes** ([`sync.js`](public/js/sync.js)). A day is saved as many small items, so changes to different things are both kept. In the tests, several pretend devices save to the real server code, go offline, sleep for weeks and wake up on another day.
- **The journal never overwrites words** ([`journal.js`](public/js/journal.js)). If two devices write on the same page while one of them is offline, both versions are kept until you choose.
- **An optional lock that the server can't open** ([`safe.js`](public/js/safe.js)). Pages and photos are encrypted in the browser with a key that only your passphrase opens. Two devices can still change the same locked page, and even one that doesn't have the passphrase keeps both versions.
- **A photo takes 160 KB at most** ([`photos.js`](public/js/photos.js)). It is made smaller in the browser, which also takes out where it was taken, so years of photos fit in a free database.
- **Two phones never lose a set** ([`gym.js`](public/js/gym.js)). A workout is put together set by set from what each device changed. The tests add, change and delete sets on two devices in random orders, with lost connections in between.
- **The key to Google is encrypted** before it is stored ([`vault.js`](server/vault.js)), and the browser only gets passes that last an hour. The server is one Cloudflare Worker with a database, on the free plan.

## Run it

You need Node 22.13 or later. There is nothing to install.

```bash
npm start   # http://localhost:4173
npm test
```

[The details](docs/guide.md) cover everything it does, connecting Google and GitHub, putting your own copy online, and what each file is for. [The roadmap](ROADMAP.md) says what comes next and why.

## Credits

The wave surface is adapted from [GradientWaves](https://reactbits.dev) by React Bits, copyright (c) 2026 David Haz, under MIT + Commons Clause (in `public/licenses/`).

Weather data by [Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The 3D bodies on the Gym page are made from [MakeHuman](https://www.makehumancommunity.org/), under CC0 1.0. React, three.js and React Three Fiber are under the MIT License (in `public/licenses/`).

Fonts: [Gabarito](https://github.com/naipefoundry/gabarito) and [Figtree](https://github.com/erikdkennedy/figtree), both under the SIL Open Font License (in `public/fonts/`).
