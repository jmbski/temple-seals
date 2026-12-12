import { Component, computed, inject, signal } from '@angular/core';
import { SealId } from '@app/models';
import {
    WardenComponent,
    WatcherComponent,
    SentinelComponent,
    WarRoomComponent,
    UserToolbar,
} from '@app/components';
import { PuzzleTelemetryService, TempleSyncService, SoundService } from '@app/services';

import { Button } from '@openng/optimus-ui/button';
import { TagModule } from '@openng/optimus-ui/tag';
import { ToastModule } from '@openng/optimus-ui/toast';

@Component({
    selector: 'app-root',
    standalone: true,
    imports: [Button, TagModule, ToastModule, WatcherComponent, WardenComponent, SentinelComponent, WarRoomComponent, UserToolbar],
    templateUrl: './app.html',
    styleUrl: './app.css',
})
export class App {
    readonly sync = inject(TempleSyncService);
    readonly sound = inject(SoundService);
    readonly telemetry = inject(PuzzleTelemetryService);
    activeTab = signal<SealId>('sentinel');

    selectTab(tab: SealId): void {
        if (tab === this.activeTab()) return;
        this.sound.play('tabSwitch', 0.5);
        this.activeTab.set(tab);
    }
}
