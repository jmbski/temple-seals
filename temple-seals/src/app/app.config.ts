import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import Aura from '@openng/optimus-ui-themes/aura';
import { MessageService } from '@openng/optimus-ui/api';
import { provideOptimus } from '@openng/optimus-ui/config';

export const appConfig: ApplicationConfig = {
    providers: [
        provideBrowserGlobalErrorListeners(),
        MessageService,

        provideOptimus({
            theme: {
                preset: Aura,
                options: {
                    darkModeSelector: '.dark-app',
                    cssLayer: {
                        name: 'optimus',
                        order: 'theme, base, optimus, utilities',
                    },
                },
            },
        }),
    ],
};
