import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';

/** What main.ts and the e2e tests both apply to the app, so the tests see the real routes. */
export function configureApp(app: INestApplication): INestApplication {
  // The MCP endpoint and its RFC 9728 metadata stay at the root: the metadata's path is fixed
  // by the audience (<origin>/mcp -> <origin>/.well-known/oauth-protected-resource/mcp).
  app.setGlobalPrefix('api', {
    exclude: ['mcp', '.well-known/oauth-protected-resource/{*path}'],
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  return app;
}
