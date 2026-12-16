# Audio and feedback
Local licensed SFX for tap, harvest, feeding, collect, delivery, purchase, level-up; optional gentle music. Separate volume controls and mute, unlock on user gesture, pause hidden, limit concurrent sounds on bulk events. No remote streaming. Feedback never substitutes for text/status and never blocks game mutation.

The original meadow score (20.48 s) and open-air ambience (12 s) loop from two bundled mono WAV files. The Python standard-library score and renderer are in [tools/farm_audio.py](tools/farm_audio.py). Action cues and species timbres use Web Audio synthesis. All three are released under [CC0 1.0](public/audio/LICENSE.txt).

The default levels are 45% master, 38% music, 80% effects and 30% ambience. The action mixer prioritizes gameplay cues over button clicks and caps active synthesized voices at ten. Playback starts after a trusted interaction in landscape, suspends when the game is hidden or rotated to portrait, and resumes with the previous mixer settings. The service worker precaches music, ambience and weather cues.

## Weather ambience

The existing Meadow Air and Cove Rain loops cover calm conditions and steady rain. Six original 12-second mono MP3 loops cover light wind, drizzle, heavy rain, storms, quiet snowfall and winter wind. Per-loop trims match the existing rain bed while keeping wind, drizzle and snow quieter. The original thunder cue plays intermittently during thunderstorms. The loop generator is [tools/farm_weather_audio.py](tools/farm_weather_audio.py), and the sounds are [CC0 1.0](public/audio/LICENSE.txt).

The mixer crossfades weather ambience over 1.65 seconds and disposes of retired audio sources. When hidden, audio suspends and drops any retiring loop. On return the controller resolves the currently valid weather before resuming. Mixer gains, mute and music preferences stay in effect. New farms start with weather ambience enabled. Existing explicit preferences carry over.
