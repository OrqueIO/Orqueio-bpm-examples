# External task worker with NestJS

A NestJS application that works with OrqueIO through the REST API:

- it deploys a BPMN process when it starts,
- it starts process instances and reads their state,
- it runs an **external task worker** that completes the service task of the process.

The engine stays in Java. The worker only talks to it over HTTP, so no Java is needed in this project.

## The process

`processes/order-check.bpmn`: an order is received, the external task `check-order` decides whether it
is approved (amount of 1000 or less), and the process ends as approved or needs a manual review.

## Requirements

- Node.js 22.12 or later (the client is an ES module that the project loads with `require`, which older versions cannot do)
- A running OrqueIO engine (2.2.0, the version used by this repository) with the REST API and Basic authentication, see below.
  By default the application expects `http://localhost:8080/engine-rest` and the user `demo` with the password `demo`.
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

The `spring-boot-starter/example-invoice` example of this repository already has it. It listens on port 18080 with the user `demo` and the password `demo`, so start this application with `ORQUEIO_URL=http://localhost:18080/engine-rest`.

## Run

```bash
npm install
npm run build
npm run start:prod
```

Settings, all optional:

| Variable | Default |
|---|---|
| `ORQUEIO_URL` | `http://localhost:8080/engine-rest` |
| `ORQUEIO_USER` | `demo` |
| `ORQUEIO_PASSWORD` | `demo` |
| `PORT` | `3000` |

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
| `src/orqueio/order-check.worker.ts` | The worker: subscribe to a topic, read variables, complete or fail the task |
| `src/orqueio/orqueio-api.service.ts` | REST calls: deploy, start a process, read the history |
| `src/orders/orders.controller.ts` | The HTTP endpoints of the example |

## Good to know

- The worker uses the Camunda external task client for JavaScript (`camunda-external-task-client-js` 3.1.0).
  Its last release is from April 2024. It works with OrqueIO 2.2.0.
- Authentication is set with the `interceptors` option. The `use` option is for plugins such as the logger.
- Variables sent to the engine are typed. A whole JavaScript number is stored as an `Integer` unless you
  send `{ "value": 250, "type": "Double" }`.
- Long polling: `asyncResponseTimeout` keeps the request open at the engine, which avoids polling in a tight loop.
