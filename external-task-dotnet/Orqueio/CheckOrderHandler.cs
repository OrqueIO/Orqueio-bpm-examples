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
using Camunda.Worker;
using Camunda.Worker.Variables;

namespace OrqueioExternalTask.Orqueio;

/// <summary>
/// External task worker. It handles the topic "check-order",
/// which is the topic of the service task in processes/order-check.bpmn.
/// </summary>
[HandlerTopics("check-order", LockDuration = 30_000)]
public class CheckOrderHandler(ILogger<CheckOrderHandler> logger) : IExternalTaskHandler
{
    public Task<IExecutionResult> HandleAsync(ExternalTask externalTask, CancellationToken cancellationToken)
    {
        // Variables arrive typed. A number sent without a type is stored by the engine as Integer or Double.
        // A missing variable is handled as an invalid amount (for example a process started from Cockpit without it).
        externalTask.Variables.TryGetValue("amount", out var variable);
        var amount = variable switch
        {
            DoubleVariable d => d.Value,
            IntegerVariable i => i.Value,
            _ => double.NaN,
        };
        logger.LogInformation("Task {TaskId}: checking an order of {Amount}", externalTask.Id, amount);

        if (double.IsNaN(amount) || amount < 0)
        {
            // A failure frees the task. The engine hands it out again while retries are left.
            return Task.FromResult<IExecutionResult>(
                new FailureResult($"Invalid amount: {amount}", "The amount must be a number of 0 or more") { Retries = 0 });
        }

        var approved = amount <= 1000;
        return Task.FromResult<IExecutionResult>(new CompleteResult
        {
            Variables = new Dictionary<string, VariableBase>
            {
                ["approved"] = new BooleanVariable(approved),
                ["decision"] = new StringVariable(approved ? "Approved automatically" : "Needs a manual review"),
            },
        });
    }
}
