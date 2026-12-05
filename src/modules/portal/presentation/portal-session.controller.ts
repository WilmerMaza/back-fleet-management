/**
 * Login público del portal: placa + documento.
 */
import { Body, Controller, Post, Req } from '@nestjs/common';
import {
  AuthRateLimiter,
  clientIpFromRequest,
} from '../../../shared/authorization/auth-rate-limiter.js';
import { CreatePortalSessionUseCase } from '../application/create-portal-session.use-case.js';
import { SelectPortalSessionUseCase } from '../application/select-portal-session.use-case.js';
import {
  CreatePortalSessionDto,
  SelectPortalSessionDto,
} from './dto/portal-session.dto.js';

@Controller('portal/session')
export class PortalSessionController {
  constructor(
    private readonly createSession: CreatePortalSessionUseCase,
    private readonly selectSession: SelectPortalSessionUseCase,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  @Post()
  async create(
    @Body() body: CreatePortalSessionDto,
    @Req() req: { ip?: string; headers?: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } },
  ) {
    this.rateLimiter.enforcePortalIp(clientIpFromRequest(req));
    return this.createSession.execute(body);
  }

  @Post('select')
  async select(
    @Body() body: SelectPortalSessionDto,
    @Req() req: { ip?: string; headers?: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } },
  ) {
    this.rateLimiter.enforcePortalIp(clientIpFromRequest(req));
    return this.selectSession.execute(body);
  }
}
