# Voice Lines Folder

Place custom character voice lines (`.mp3` or `.ogg`) here, then reference them in `src/config/audio.ts` under `AUDIO_CONFIG.voices`:

```ts
voices: {
  roma: {
    attack: [assetPath('assets/audio/voice/roma_attack_1.mp3')],
    hurt: [assetPath('assets/audio/voice/roma_hurt.mp3')],
    victory: [assetPath('assets/audio/voice/roma_win.mp3')],
  },
}
```

Call `audio.playVoice(heroId, 'attack')` from gameplay events whenever you're ready to enable voice acting.
