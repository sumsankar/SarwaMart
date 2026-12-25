import pkg from '../../package.json';

export const APP_VERSION: string = (pkg as any).version || '2.1.0';
export const APP_BUILD_NUMBER: number = Number((pkg as any).buildNumber || 1);
export const APP_VERSION_LABEL = `v${APP_VERSION} (Build ${APP_BUILD_NUMBER})`;
