# External task worker with .NET 10

An ASP.NET Core application (.NET 10) that works with OrqueIO through the REST API:

- it deploys a BPMN process when it starts,
- it starts process instances and reads their state,
- it runs an **external task worker** that completes the service task of the process.

The engine stays in Java. The worker only talks to it over HTTP, so no Java is needed in this project.
There is no official .NET client for OrqueIO. This example uses the community library
[Camunda.Worker](https://www.nuget.org/packages/Camunda.Worker) for the worker, and plain `HttpClient` for the other REST calls.

## The process

`processes/order-check.bpmn`: an order is received, the external task `check-order` decides whether it
is approved (amount of 1000 or less), and the process ends as approved or needs a manual review.
It is the same process as in the NestJS example.

## Requirements

- .NET 10 SDK
- A running OrqueIO engine (2.2.0, the version used by this repository) with the REST API and Basic authentication, see below.
  By default the application expects `http://localhost:8080/engine-rest/` and the user `demo` with the password `demo`.
  Start the engine first: the application stops at startup if it cannot reach it.

### The OrqueIO engine

The worker talks to the engine through its REST API. The OrqueIO example you run must have the REST starter as a dependency, otherwise the REST API is not available:

```xml
<dependency>
    <groupId>io.orqueio.bpm.springboot</groupId>
    <artifactId>orqueio-bpm-spring-boot-starter-rest</artifactId>
    <version>${version.orqueio}</version>
</dependency>
```

The `spring-boot-starter/example-invoice` example of this repository already has it. It listens on port 18080 with the user `demo` and the password `demo`, so start this application with `Orqueio__BaseUrl=http://localhost:18080/engine-rest/`.

## Run

```bash
dotnet run --urls http://localhost:3000
```

Settings, in `appsettings.json` or as environment variables (the double underscore replaces the colon):

| Setting | Environment variable | Default |
|---|---|---|
| `Orqueio:BaseUrl` | `Orqueio__BaseUrl` | `http://localhost:8080/engine-rest/` |
| `Orqueio:User` | `Orqueio__User` | `demo` |
| `Orqueio:Password` | `Orqueio__Password` | `demo` |

`--urls` sets the port used in the examples below. Without it, ASP.NET Core chooses a port (see the line "Now listening on" at startup).

## Try it

```bash
# an order that is approved automatically
curl -X POST localhost:3000/orders -H 'Content-Type: application/json' -d '{"amount":250}'

# an order that needs a manual review
curl -X POST localhost:3000/orders -H 'Content-Type: application/json' -d '{"amount":5000}'

# state and variables of an instance (use the id returned above)
curl localhost:3000/orders/<processInstanceId>
```

An invalid amount (for example `-5`) makes the worker report a failure. The task then has no retries left,
and the engine creates an incident that you can see in Cockpit.

## Where to look

| File | What it shows |
|---|---|
| `Orqueio/CheckOrderHandler.cs` | The worker: a handler for a topic, typed variables, complete or fail the task |
| `Orqueio/OrqueioApi.cs` | REST calls: deploy, start a process, read the history |
| `Program.cs` | Registration of the worker and the HTTP endpoints |

## Good to know

- Camunda.Worker is a community library (MIT license), not maintained by OrqueIO. The latest version on NuGet,
  0.16.0 (February 2025), targets .NET 8 and .NET 9. It runs on .NET 10 and works with OrqueIO 2.2.0.
- Variables arrive typed (`DoubleVariable`, `IntegerVariable`, `StringVariable`, `BooleanVariable`).
  A whole number sent without a type is stored by the engine as an `Integer`, so the example sends the amount as `Double`
  and the handler accepts both.
- Authentication: the same Basic header is set on the client of the worker and on the client of the REST calls.
