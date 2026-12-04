import { Controller, Get } from '@nestjs/common';
import { Public } from 'nextidp/nestjs';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  /** Open: the Docker health check calls it. */
  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
