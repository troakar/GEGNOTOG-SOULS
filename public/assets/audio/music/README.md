# Music Folder

Place licensed background music tracks (`.mp3` or `.ogg`) here, then reference them in `src/config/audio.ts` under `AUDIO_CONFIG.music`:

```ts
music: {
  title: assetPath('assets/audio/music/title.mp3'),
  battle: assetPath('assets/audio/music/battle.mp3'),
  phase2: assetPath('assets/audio/music/phase2.mp3'),
}
```

Playback and volume are controlled automatically via `AudioManager` and the **Music Volume** slider in the in-game settings panel.
