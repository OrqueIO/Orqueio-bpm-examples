/*
 * Copyright Camunda Services GmbH and/or licensed to Camunda Services GmbH
 * under one or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information regarding copyright
 * ownership. Camunda licenses this file to you under the Apache License,
 * Version 2.0; you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { OrqueioApiService } from './orqueio-api.service';
import { OrderCheckWorker } from './order-check.worker';

@Module({
  providers: [OrqueioApiService, OrderCheckWorker],
  exports: [OrqueioApiService],
})
export class OrqueioModule implements OnModuleInit {
  private readonly log = new Logger(OrqueioModule.name);

  constructor(private readonly api: OrqueioApiService) {}

  /** Checks the connection and deploys the process when the application starts. */
  async onModuleInit() {
    await this.api.engineVersion(); // fails fast if the engine is unreachable or the credentials are wrong
    this.log.log('Connected to the OrqueIO REST API');
    await this.api.deploy('order-check.bpmn');
  }
}
