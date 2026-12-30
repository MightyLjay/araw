# Improvements

Small rounds of checking and fixing, on the `improvements` branch. One line for each: what changed, and how it was tested.

## Done

1. A project step you gave a time now shows that time instead of **Schedule**, so it can't be booked twice by accident, and long steps get a short title on the calendar. Tested by booking a step and reloading at three screen sizes, plus a unit test for the link between a step and its event.

## Ideas for you to decide

- **Know when the GitHub key runs out.** The current one ends on 29 January 2027. Araw could start telling you a week before.
- **Tick off a step from the project's file in Araw.** Now you tick it in the file and push. Doing it from Araw needs a key that may also write to your repositories.
