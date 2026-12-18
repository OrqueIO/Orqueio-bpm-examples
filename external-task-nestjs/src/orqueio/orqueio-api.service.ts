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
import { Injectable } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { orqueioConfig } from './orqueio.config';

/** Variable as the OrqueIO REST API expects it. */
export interface RestVariable {
  value: unknown;
  type: string;
}

/** Error for a response of the engine that is not a success. It keeps the HTTP status. */
export class OrqueioError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Thin wrapper around the OrqueIO REST API (Basic authentication).
 * It uses the fetch built into Node.js, so there is no extra dependency.
 */
@Injectable()
export class OrqueioApiService {
  private readonly authorization =
    'Basic ' +
    Buffer.from(`${orqueioConfig.username}:${orqueioConfig.password}`).toString('base64');

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${orqueioConfig.baseUrl}${path}`, {
      ...init,
      headers: { Authorization: this.authorization, ...(init.headers ?? {}) },
    });
    if (!response.ok) {
      throw new OrqueioError(
        `OrqueIO ${init.method ?? 'GET'} ${path} failed: ${response.status} ${await response.text()}`,
        response.status,
      );
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  engineVersion(): Promise<{ version: string }> {
    return this.call('/version');
  }

  /** Deploys a BPMN file. Nothing happens if the file did not change. */
  async deploy(fileName: string): Promise<void> {
    const content = await readFile(join(process.cwd(), 'processes', fileName));
    const form = new FormData();
    form.append('deployment-name', fileName);
    form.append('deploy-changed-only', 'true');
    form.append('data', new Blob([content]), fileName);
    await this.call('/deployment/create', { method: 'POST', body: form });
  }

  startProcess(
    processKey: string,
    variables: Record<string, RestVariable>,
  ): Promise<{ id: string; definitionId: string }> {
    return this.call(`/process-definition/key/${encodeURIComponent(processKey)}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables }),
    });
  }

  historicInstance(id: string): Promise<{ id: string; state: string }> {
    // The id comes from the URL of a request: it is encoded so that it stays one path segment.
    return this.call(`/history/process-instance/${encodeURIComponent(id)}`);
  }

  historicVariables(id: string): Promise<{ name: string; type: string; value: unknown }[]> {
    return this.call(`/history/variable-instance?processInstanceId=${encodeURIComponent(id)}`);
  }
}
