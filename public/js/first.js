// Runs before anything is drawn. The page already holds the sample day's first words, so on a first
// visit they can be read while the rest is still loading, in the dark before the sunrise.
// Anyone who has been here before waits for their own day.
try {
  if (!localStorage.length && /^#?(today)?$/.test(location.hash)) {
    document.body.classList.add('first');
    document.body.toggleAttribute('data-night', !matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
} catch { /* storage is refused, and the words come with the rest */ }
