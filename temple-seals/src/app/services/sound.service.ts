import { Injectable, signal } from '@angular/core';

export type SoundEffectId =
    // Watcher
    | 'mirrorClick'
    | 'mirrorLoop'
    | 'rubbleClear'
    | 'receptorLit'
    | 'arrayOverload'
    // Warden
    | 'ringTurnCW'
    | 'ringTurnCCW'
    | 'governorJam'
    | 'pinBump'
    // Sentinel
    | 'stoneSlide'
    | 'blockSelect'
    | 'blockRotate'
    | 'shuntEngage'
    | 'shuntRelease'
    | 'conduitsUp'
    | 'conduitsDown'
    | 'conduitsShift'
    | 'outputOnline'
    | 'outputOffline'
    // War-room defenses
    | 'gateDrop'
    | 'passSeal'
    | 'emergencySeal'
    | 'cataclysmAlarm'
    // General UI
    | 'phaseChange'
    | 'turnAdvance'
    | 'tabSwitch'
    | 'toastInfo'
    | 'toastSuccess'
    | 'toastWarn'
    | 'toastError';

interface SoundDef {
    src: string;
    /** Playback speed; lets one placeholder file stand in for several distinct effects. */
    rate?: number;
}

/**
 * PLACEHOLDERS: most entries reuse the few sample files in /public/sounds, pitched with `rate`
 * so they are at least distinguishable. Replace `src` (and drop `rate`) as real effects arrive.
 */
const SOUND_MANIFEST: Record<SoundEffectId, SoundDef> = {
    // Watcher
    mirrorClick: { src: '/sounds/Click_19.wav' },
    mirrorLoop: { src: '/sounds/ScrollingLoop_02.wav' },
    rubbleClear: { src: '/sounds/Click_08.wav', rate: 0.7 }, // final: rubble-clear.wav

    receptorLit: { src: '/sounds/Enchantment_16.wav', rate: 1.6 },
    arrayOverload: { src: '/sounds/Enchantment_16.wav', rate: 0.4 }, // final: array-overload-zap.wav

    // Warden
    ringTurnCW: { src: '/sounds/Click_02.wav' },
    ringTurnCCW: { src: '/sounds/click_02_reverse.wav' },
    governorJam: { src: '/sounds/Enchantment_16.wav' },
    pinBump: { src: '/sounds/Click_08.wav', rate: 0.5 },

    // Sentinel
    stoneSlide: { src: '/sounds/Click_08.wav', rate: 0.6 }, // final: stone-slide.wav
    blockSelect: { src: '/sounds/Click_08.wav', rate: 1.2 },
    blockRotate: { src: '/sounds/Click_02.wav', rate: 0.8 },
    shuntEngage: { src: '/sounds/Click_19.wav', rate: 0.8 }, // final: shunt-engage.wav
    shuntRelease: { src: '/sounds/Click_19.wav', rate: 0.6 },
    conduitsUp: { src: '/sounds/Click_20.wav', rate: 1.5 },
    conduitsDown: { src: '/sounds/Click_20.wav', rate: 0.7 },
    conduitsShift: { src: '/sounds/Click_20.wav', rate: 1.0 },
    outputOnline: { src: '/sounds/Enchantment_16.wav', rate: 1.3 },
    outputOffline: { src: '/sounds/Enchantment_16.wav', rate: 0.8 },

    // War-room defenses
    gateDrop: { src: '/sounds/Enchantment_16.wav', rate: 0.6 }, // final: gate-drop.wav
    passSeal: { src: '/sounds/Enchantment_16.wav', rate: 0.7 },
    emergencySeal: { src: '/sounds/Enchantment_16.wav', rate: 0.55 }, // final: emergency-seal-slam.wav
    cataclysmAlarm: { src: '/sounds/Enchantment_16.wav', rate: 0.5 }, // final: cataclysm-alarm.wav

    // General UI
    phaseChange: { src: '/sounds/Click_20.wav', rate: 1.2 },
    turnAdvance: { src: '/sounds/Enchantment_16.wav', rate: 1.0 },
    tabSwitch: { src: '/sounds/Click_08.wav', rate: 1.4 },
    toastInfo: { src: '/sounds/Click_20.wav', rate: 1.1 },
    toastSuccess: { src: '/sounds/Click_20.wav', rate: 1.3 },
    toastWarn: { src: '/sounds/Click_20.wav', rate: 0.9 },
    toastError: { src: '/sounds/Click_02.wav', rate: 0.6 },
};

@Injectable({
    providedIn: 'root',
})
export class SoundService {
    private readonly cache = new Map<SoundEffectId, HTMLAudioElement>();
    private readonly activeLoops = new Map<SoundEffectId, HTMLAudioElement>();

    readonly muted = signal<boolean>(false);
    readonly volume = signal<number>(0.6);

    constructor() {
        void this.preloadAll();
    }

    private async preloadAll(): Promise<void> {
        const entries = Object.entries(SOUND_MANIFEST).map(
            ([id, def]) => [id as SoundEffectId, def.src] as const,
        );

        await Promise.allSettled(
            entries.map(async ([id, path]) => {
                if (!path) return;

                try {
                    const response = await fetch(path, { method: 'HEAD' });
                    const contentType = response.headers.get('content-type') ?? '';

                    // Reject 404s AND Angular's SPA index.html fallback (which returns 200 text/html)
                    //if (!response.ok || !contentType.startsWith('audio/')) {
                    if (!response.ok || contentType.includes('text/html')) {

                        console.warn(
                            `[SoundService] Skipping missing or non-audio asset for '${id}': ${path}`,
                        );
                        return;
                    }

                    const audio = new Audio();
                    audio.preload = 'metadata';
                    audio.onerror = () => {
                        console.warn(`[SoundService] Failed to decode audio for '${id}': ${path}`);
                        this.cache.delete(id);
                    };
                    audio.src = path;
                    this.cache.set(id, audio);
                }
                catch {
                    console.warn(`[SoundService] Network check failed for '${id}': ${path}`);
                }
            }),
        );
    }

    play(id: SoundEffectId, volumeScale = 1): void {
        if (this.muted()) return;

        const template = this.cache.get(id);
        if (!template) return; // Silently no-ops if asset isn't loaded yet

        const instance = template.cloneNode(true) as HTMLAudioElement;
        instance.volume = Math.max(0, Math.min(1, this.volume() * volumeScale));
        const rate = SOUND_MANIFEST[id].rate;
        if (rate) {
            instance.preservesPitch = false; // pitch shifts with speed so rate-tweaked reuse sounds distinct
            instance.playbackRate = rate;
        }
        instance.play().catch(() => {});
    }

    startLoop(id: SoundEffectId, volumeScale = 1): void {
        if (this.muted() || this.activeLoops.has(id)) return;
        const template = this.cache.get(id);
        if (!template) return;

        const loopAudio = template.cloneNode(true) as HTMLAudioElement;
        loopAudio.loop = true;
        loopAudio.volume = Math.max(0, Math.min(1, this.volume() * volumeScale));
        loopAudio.play().catch(() => {});
        this.activeLoops.set(id, loopAudio);
    }

    resumeLoop(id: SoundEffectId, volumeScale = 1): void {
        if (this.muted()) return;

        const existing = this.activeLoops.get(id);
        if (existing) {
            if (existing.paused) {
                existing.volume = Math.max(0, Math.min(1, this.volume() * volumeScale));
                existing.play().catch(() => {});
            }
            return;
        }

        this.startLoop(id, volumeScale);
    }

    pauseLoop(id: SoundEffectId): void {
        const existing = this.activeLoops.get(id);
        if (existing && !existing.paused) {
            existing.pause();
        }
    }

    stopLoop(id: SoundEffectId): void {
        const loopAudio = this.activeLoops.get(id);
        if (!loopAudio) return;

        loopAudio.pause();
        loopAudio.currentTime = 0;
        this.activeLoops.delete(id);
    }

    stopAllLoops(): void {
        for (const id of this.activeLoops.keys()) {
            this.stopLoop(id);
        }
    }

    toggleMute(): void {
        this.muted.update((isMuted) => {
            const next = !isMuted;
            if (next) this.stopAllLoops();
            return next;
        });
    }

    setVolume(newVolume: number): void {
        this.volume.set(Math.max(0, Math.min(1, newVolume)));
    }
}
