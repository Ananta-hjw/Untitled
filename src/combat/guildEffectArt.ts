import type Phaser from 'phaser';

const urls = import.meta.glob<string>('../assets/guild/effects/*.webp', { eager: true, query: '?url', import: 'default' });

export function guildEffect(name: string): string { return `guild-effect-${name}`; }

export function preloadGuildEffects(scene: Phaser.Scene, names: readonly string[]): void {
  for (const name of names) {
    const key = guildEffect(name);
    if (!scene.textures.exists(key)) scene.load.image(key, urls[`../assets/guild/effects/${name}.webp`]!);
  }
}

export const GUILD_ART_EFFECTS = ['herbal-burst', 'drum-wave', 'gather', 'follow-cut'] as const;
