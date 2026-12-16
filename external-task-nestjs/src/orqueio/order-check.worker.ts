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
import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { orqueioConfig } from './orqueio.config';

// The client is plain JavaScript: it is loaded with require (Node.js 22 can load it as a CommonJS module).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Client, BasicAuthInterceptor, Variables, logger } = require('camunda-external-task-client-js');

/**
 * External task worker. It subscribes to the topic "check-order",
 * which is the topic of the service task in processes/order-check.bpmn.
 */
@Injectable()
export class OrderCheckWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger(OrderCheckWorker.name);
  private client: any;

  onApplicationBootstrap() {
    this.client = new Client({
      baseUrl: orqueioConfig.baseUrl,
      use: logger, // a plugin: it prints what the client does
      interceptors: new BasicAuthInterceptor({
        username: orqueioConfig.username,
        password: orqueioConfig.password,
      }),
      asyncResponseTimeout: 10_000, // long polling: the engine holds the request up to 10 seconds
      maxTasks: 5,
      lockDuration: 30_000,
    });

    this.client.subscribe(orqueioConfig.topic, async ({ task, taskService }: any) => {
      const amount = Number(task.variables.get('amount'));
      this.log.log(`Task ${task.id}: checking an order of ${amount}`);

      if (Number.isNaN(amount) || amount < 0) {
        // A failure frees the task. The engine hands it out again while retries are left.
        await taskService.handleFailure(task, {
          errorMessage: `Invalid amount: ${task.variables.get('amount')}`,
          retries: 0,
        });
        return;
      }

      const approved = amount <= 1000;
      const processVariables = new Variables();
      processVariables.set('approved', approved);
      processVariables.set('decision', approved ? 'Approved automatically' : 'Needs a manual review');
      await taskService.complete(task, processVariables);
    });
    this.log.log(`Worker subscribed to topic "${orqueioConfig.topic}" on ${orqueioConfig.baseUrl}`);
  }

  onApplicationShutdown() {
    this.client?.stop();
  }
}
