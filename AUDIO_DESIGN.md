# Audio and feedback
Local licensed SFX for tap, harvest, feeding, collect, delivery, purchase, level-up; optional gentle music. Separate volume controls and mute, unlock on user gesture, pause hidden, limit concurrent sounds on bulk events. No remote streaming. Feedback never substitutes for text/status and never blocks game mutation.

The original meadow score (20.48 s) and open-air ambience (12 s) loop from two bundled mono WAV files. The Python standard-library score and renderer are in [tools/farm_audio.py](tools/farm_audio.py). Action cues and species timbres use Web Audio synthesis. All three are released under [CC0 1.0](public/audio/LICENSE.txt).

The default levels are 45% master, 38% music, 80% effects and 30% ambience. The action mixer prioritizes gameplay cues over button clicks and caps active synthesized voices at ten. Playback starts after a trusted interaction in landscape, suspends when the game is hidden or rotated to portrait, and resumes with the previous mixer settings. The service worker precaches both loops.
