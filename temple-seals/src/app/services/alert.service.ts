import { Injectable, inject } from '@angular/core';
import { MessageService } from '@openng/optimus-ui/api';
import { SoundEffectId, SoundService } from './sound.service';

type AlertSeverity = 'success' | 'info' | 'warn' | 'error';

/**
 * Thin wrapper around the Optimus UI MessageService so the rest of the app raises toasts
 * through standardized, named factory functions instead of hand-building message objects.
 * Rendered by the single <p-toast /> in app.html.
 */
@Injectable({ providedIn: 'root' })
export class AlertService {
    private readonly messages = inject(MessageService);
    private readonly sound = inject(SoundService);

    // --- Generic factories ---

    info(summary: string, detail?: string, life = 3000): void {
        this.show('info', summary, detail, life);
    }

    success(summary: string, detail?: string, life = 3000): void {
        this.show('success', summary, detail, life);
    }

    warn(summary: string, detail?: string, life = 4000): void {
        this.show('warn', summary, detail, life);
    }

    error(summary: string, detail?: string, life = 5000): void {
        this.show('error', summary, detail, life);
    }

    clear(): void {
        this.messages.clear();
    }

    // --- Standardized app messages ---

    /** Server rejected an action (reason text comes from the server). */
    actionDenied(reason: string): void {
        this.warn('Action Denied', reason);
    }

    outOfActions(): void {
        this.warn('Out of Actions', 'Wait for the DM to advance the round.');
    }

    turnAdvanced(turn: number): void {
        this.show('info', `Turn ${turn}`, 'Your actions have been reset.', 3000, 'turnAdvance');
    }

    connectionLost(): void {
        this.error('Disconnected', 'Attempting to reconnect…');
    }

    connectionRestored(): void {
        this.success('Connected', 'Back in sync with the temple.');
    }

    private show(
        severity: AlertSeverity,
        summary: string,
        detail?: string,
        life?: number,
        sound?: SoundEffectId,
    ): void {
        const defaults: Record<AlertSeverity, SoundEffectId> = {
            info: 'toastInfo',
            success: 'toastSuccess',
            warn: 'toastWarn',
            error: 'toastError',
        };
        this.sound.play(sound ?? defaults[severity], 0.7);
        this.messages.add({ severity, summary, detail, life });
    }
}
