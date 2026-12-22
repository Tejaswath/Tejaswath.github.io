import type { Passage } from '../lib/search';

/** The manual for Lilla Glimt, a lighthouse that doesn't exist. Every word is made up. */
export const manual: Passage[] = (
  [
    [3, 'Before you climb', 'The tower has 112 steps and no lift. Wear the harness above the gallery door, and tell someone ashore when you go up.'],
    [6, 'Daily log', 'Write down the weather, the visibility and the battery voltage at 08:00 and 20:00. Keep each logbook for ten years.'],
    [9, 'Lighting up', 'The lamp comes on at sunset and goes out at sunrise. A sensor decides when, so keep its window free of snow.'],
    [12, 'Cleaning the prisms', 'Wipe the lens every second week with a soft cloth and rainwater. Window spray leaves a film that scatters the beam.'],
    [14, 'The optic does not rotate', 'If the motor hums but nothing moves, the bearing is dry. Cut the power, grease both ports and push the optic round once by hand.'],
    [15, 'E07: rotation too slow', 'One turn takes more than 12 seconds. Check the drive belt for wear, then the supply, which must be at least 23 volts.'],
    [17, 'E04: bulb changer stuck', 'The spare did not swing into place. Open the cage, free the arm and test the changer twice before you leave.'],
    [18, 'Replacing the bulb', 'Let the old one cool for twenty minutes. Wear cotton gloves, because fingerprints make the new bulb crack when it heats up.'],
    [21, 'E11: low battery', 'Charge has stayed under 22 volts for an hour. Start the generator, then look for a covered or broken solar panel.'],
    [22, 'Starting the generator', 'Open the fuel tap, prime the pump five times and hold the starter for no more than ten seconds.'],
    [24, 'Solar panels', 'Brush off salt and droppings once a month. One dirty panel can cut charging by a third.'],
    [26, 'Fog signal', 'The horn sounds one blast every thirty seconds when visibility drops below two nautical miles.'],
    [27, 'The horn is silent', 'Check the compressor first. If the pressure is under four bar, drain the tank and tighten the hose clamps.'],
    [29, 'Ice on the lantern windows', 'Never chip it off. Turn on the heating wires and wait. It takes about forty minutes.'],
    [31, 'Water in the lantern room', 'Most leaks start at the seals round the vent. Dry the floor before you switch anything back on.'],
    [33, 'Nesting birds', 'Nests and eggs are protected between April and July. Leave them alone, block the walkway and note it in the log.'],
    [34, 'Calling for help', 'Call the coastguard on radio channel 16. Give the station name, your position and what is wrong.'],
    [36, 'Storm warning', 'Close the shutters, tie down the boat and take in the flag when the wind passes 20 metres per second.'],
    [38, 'Painting the tower', 'Repaint the red band every fourth summer. Sand off loose paint, use two coats and leave a day between them.'],
    [39, 'After a lightning strike', 'Test the earth cable and every fuse before you reset the controller.'],
    [41, 'Grinding noise from the motor', 'A gear is worn. Stop the motor and order part 40-118. Do not run it overnight.'],
  ] as const
).map(([page, title, text]) => ({ page, title, text }));
