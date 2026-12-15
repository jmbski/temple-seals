import { KeyValuePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { SoundService, TempleSyncService } from '@app/services';
import { Button } from '@openng/optimus-ui/button';
import { SliderModule } from '@openng/optimus-ui/slider';
import { FormsModule } from '@angular/forms';
import { Popover, PopoverModule } from '@openng/optimus-ui/popover';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';

@Component({
    imports: [
        Button,
        FormsModule,
        InputNumberModule,
        KeyValuePipe,
        PopoverModule,
        SliderModule,
    ],
    selector: 'app-user-toolbar',
    styleUrl: './user-toolbar.css',
    templateUrl: './user-toolbar.html',
})
export class UserToolbar {
    protected readonly sync = inject(TempleSyncService);
    protected readonly sound = inject(SoundService);

    /** Working copy for the "Actions Per Turn" popover, so edits don't mutate shared state. */
    protected aptDraft = this.sync.state().actionsPerTurn;

    protected openAptPopover(popover: Popover, event: Event): void {
        this.aptDraft = this.sync.state().actionsPerTurn;
        popover.toggle(event);
    }

    protected submitApt(popover: Popover): void {
        if (this.sync.isDm()) {
            this.sync.dmSetActionLimit(this.aptDraft);
        }
        popover.hide();
    }

    protected printState() {
        console.log(this.sync.state());
    }
}
