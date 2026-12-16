import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideClientHydration, withEventReplay, withHttpTransferCacheOptions } from '@angular/platform-browser';

import { routes } from './app.routes';
import { jwtDeviceInterceptor } from './core/interceptors/jwt-device.interceptor';
import { errorRevokeInterceptor } from './core/interceptors/error-revoke.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition }) => {
          const swallowAbort = () => {};
          transition.ready.catch(swallowAbort);
          transition.updateCallbackDone.catch(swallowAbort);
          transition.finished.catch(swallowAbort);
        }
      }),
      withInMemoryScrolling({
        scrollPositionRestoration: 'disabled',
        anchorScrolling: 'enabled'
      })
    ),
    provideClientHydration(
      withEventReplay(),
      withHttpTransferCacheOptions({ includePostRequests: false })
    ),
    provideHttpClient(
      withFetch(),
      withInterceptors([jwtDeviceInterceptor, errorRevokeInterceptor])
    )
  ]
};
