/** Questions about the lighthouse manual, and the page that answers each one. */
export const tuned: [question: string, page: number][] = [
  ["light won't turn", 14], ['the lamp has stopped spinning', 14], ['E07', 15], ['error E11', 21], ['E04', 17], ['it turns too slowly', 15],
  ['how often should I wash the lens', 12], ['can I use window cleaner on the glass', 12], ['change the light bulb', 18], ['power is running out', 21],
  ['how do I start the engine', 22], ['frost on the glass', 29], ['frozen windows', 29], ['foghorn makes no sound', 27], ['how often does the foghorn blow', 26],
  ['there is a leak upstairs', 31], ['the floor is wet', 31], ['a seagull laid eggs', 33], ['emergency contact', 34], ['who do I call in an emergency', 34],
  ['bad weather is coming', 36], ['strong wind', 36], ['what colour is the tower', 38], ['thunder hit the station', 39], ['strange sound from the motor', 41],
  ['how many stairs', 3], ['safety gear for climbing', 3], ['when does the light switch on', 9], ['what do I write in the logbook', 6], ['panels are dirty', 24],
];

/** Never used for tuning, to see whether the scoring holds up on questions it wasn't built around. */
export const heldOut: [question: string, page: number][] = [
  ['the beam is stuck and not moving', 14], ['what does E07 mean', 15], ['the horn is broken', 27], ['how cold does the bulb need to be before I touch it', 18],
  ['should I wear gloves', 18], ['snow on the sensor', 9], ['windows are iced over', 29], ['the battery is empty', 21], ["the petrol engine won't start", 22],
  ['clean the solar cells', 24], ['which radio channel for the coastguard', 34], ["sailors can't see in the mist", 26], ['part number for the gear', 41],
  ['weird grinding sound', 41], ['when should I repaint', 38], ['how many coats of paint', 38], ['hurricane tonight', 36], ['what to do with the flag in a gale', 36],
  ['rain came in through the roof', 31], ['there is a nest on the stairs', 33], ['blown fuse after a thunderstorm', 39], ['how long do we keep the records', 6],
  ['is there an elevator', 3], ['low pressure in the compressor', 27], ['the belt looks worn', 15], ['how long does it take to melt the ice', 29],
  ['polish the prisms', 12], ['what time is the light turned on', 9], ['spare bulb did not swing into place', 17], ['40-118', 41],
];

/** Nothing in the manual answers these. */
export const uncovered = {
  tuned: ['how do I make coffee', 'who won the world cup', 'where can I park my car', 'what is the wifi password', 'best pizza in town', 'how do I reset my email', 'when is the next train', 'write me a poem', 'what is the salary', 'how do I cook pasta'],
  heldOut: ['how do I bake bread', 'what is the capital of France', 'book a hotel room', 'fix my laptop screen', 'who painted the Mona Lisa', 'train a neural network', 'movie tonight', 'how do I tie a tie', 'football results', 'where is the toilet'],
};
