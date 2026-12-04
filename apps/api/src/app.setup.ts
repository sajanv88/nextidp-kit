import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';

export function configureApp(app: INestApplication): INestApplication {
  // MCP and its metadata live at the root: the metadata path is derived from the audience.
  app.setGlobalPrefix('api', {
    exclude: ['mcp', '.well-known/oauth-protected-resource/{*path}'],
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  return app;
}
