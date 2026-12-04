import { Module } from '@nestjs/common';
import { IdpModule } from 'nextidp/nestjs';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { idpOptions } from './auth/auth.config.js';
import { ResourceMetadataController } from './auth/resource-metadata.controller.js';
import { McpModule } from './mcp/mcp.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';

@Module({
  // IdpModule guards every route: a request without a valid token is refused unless the route
  // is @Public(). The issuer and audience come from IDP_ISSUER and IDP_AUDIENCE.
  imports: [IdpModule.forRoot(idpOptions), OrdersModule, McpModule],
  controllers: [AppController, ResourceMetadataController],
  providers: [AppService],
})
export class AppModule {}
