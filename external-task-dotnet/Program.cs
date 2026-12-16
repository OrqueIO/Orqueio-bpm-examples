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
using Camunda.Worker.Client;
using OrqueioExternalTask.Orqueio;

var builder = WebApplication.CreateBuilder(args);

var options = builder.Configuration.GetSection("Orqueio").Get<OrqueioOptions>() ?? new OrqueioOptions();

// REST client for the endpoints of this example (deploy, start, read).
builder.Services.AddHttpClient<OrqueioApi>(client => OrqueioApi.Configure(client, options));

// External task client and worker. Camunda.Worker polls the engine with long polling.
builder.Services.AddExternalTaskClient(client => OrqueioApi.Configure(client, options));
builder.Services.AddCamundaWorker("order-check-worker", 5).AddHandler<CheckOrderHandler>();

var app = builder.Build();

// Deploy the process when the application starts.
await app.Services.GetRequiredService<OrqueioApi>()
    .DeployAsync(Path.Combine(AppContext.BaseDirectory, "processes", "order-check.bpmn"));

// Starts the process "order-check". The worker picks up the external task.
// A negative amount is accepted on purpose: the worker rejects it and the engine creates an incident,
// which shows the failure path. A missing or non numeric amount is a bad request.
app.MapPost("/orders", async (OrderRequest request, OrqueioApi api) =>
    request.Amount is { } amount && double.IsFinite(amount)
        ? Results.Ok(new { processInstanceId = await api.StartProcessAsync("order-check", amount) })
        : Results.BadRequest(new { error = "\"amount\" must be a number" }));

// Reads the state and the variables of a process instance.
app.MapGet("/orders/{id}", async (string id, OrqueioApi api) =>
{
    try
    {
        return Results.Ok(await api.GetStateAsync(id));
    }
    catch (HttpRequestException e) when (e.StatusCode == System.Net.HttpStatusCode.NotFound)
    {
        // The engine answers 404 for an unknown process instance.
        return Results.NotFound(new { error = $"Process instance {id} not found" });
    }
});

app.Run();

record OrderRequest(double? Amount);
