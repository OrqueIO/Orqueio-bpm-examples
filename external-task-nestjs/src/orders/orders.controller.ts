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
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { OrqueioApiService } from '../orqueio/orqueio-api.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly api: OrqueioApiService) {}

  /** Starts the process "order-check". The worker picks up the external task. */
  @Post()
  async start(@Body() body: { amount: number }) {
    // The type is explicit: without it, a whole number is stored as Integer.
    const instance = await this.api.startProcess('order-check', {
      amount: { value: body.amount, type: 'Double' },
    });
    return { processInstanceId: instance.id };
  }

  /** Reads the state and the variables of a process instance. */
  @Get(':id')
  async status(@Param('id') id: string) {
    const [instance, variables] = await Promise.all([
      this.api.historicInstance(id),
      this.api.historicVariables(id),
    ]);
    return {
      processInstanceId: instance.id,
      state: instance.state,
      variables: Object.fromEntries(variables.map((v) => [v.name, v.value])),
    };
  }
}
