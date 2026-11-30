import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';

/** Setup shared by the real server and the end-to-end tests. */
export function configureApp(app: NestExpressApplication): void {
  app.useStaticAssets(join(import.meta.dirname, '..', 'public'));
}
